import { describe, expect, it, vi } from 'vitest'
import { topology } from 'topojson-server'
import type { FeatureCollection, MultiPolygon } from 'geojson'
import type { CountryTopology, LonLat } from '../countries'
import { sampledByDistance } from '../sampling'
import { regionFromNominatim } from './nominatim'
import { regionShape } from './resolve'
import { regionShapeIn } from './shape'
import { simplifyRing } from './simplify'
import { keptRegions, type StoredRegion } from './store'

const line = (from: LonLat, to: LonLat, n = 50): LonLat[] =>
  Array.from({ length: n }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / (n - 1), from[1] + ((to[1] - from[1]) * i) / (n - 1)] as LonLat)

const square = (x0: number, y0: number, x1: number, y1: number): LonLat[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]

const region = (code: string, rings: LonLat[][], box: StoredRegion['box']): StoredRegion => ({ code, name: code, rings, box })

// One country: a mainland (0..2 × 0..1) and an island off it (20..21).
const collection: FeatureCollection<MultiPolygon, { name: string }> = {
  type: 'FeatureCollection',
  features: [{ type: 'Feature', properties: { name: 'Land' }, geometry: { type: 'MultiPolygon', coordinates: [[square(0, 0, 2, 1)], [square(20, 0, 21, 1)]] } }],
}
const COUNTRIES = topology({ countries: collection }) as unknown as CountryTopology

const A = region('A', [[[0, 0], [1, 0], [1, 0.5], [1, 1], [0, 1], [0, 0]]], [0, 0, 1, 1])
const B = region('B', [[[1, 0], [2, 0], [2, 1], [1, 1], [1, 0.5], [1, 0]]], [1, 0, 2, 1])
const ARCHIPELAGO = region('ARCH', [square(20, 0, 21, 1), square(1, 0, 2, 1)], [1, 0, 21, 1])

describe('regions', () => {
  it('merges the regions a route crosses into one outline with the border between them', () => {
    const shape = regionShapeIn([A, B], COUNTRIES, line([0.3, 0.5], [1.7, 0.5]), 'whole')!
    expect(shape.codes.sort()).toEqual(['A', 'B'])
    expect(shape.rings).toHaveLength(1)
    expect(shape.innerBorders.flat().every(([x]) => Math.abs(x - 1) < 1e-4)).toBe(true)
  })

  it('takes the island alone, or the whole region it belongs to', () => {
    const route = line([20.2, 0.5], [20.8, 0.5])
    expect(regionShapeIn([ARCHIPELAGO], COUNTRIES, route, 'island')!.rings).toEqual([square(20, 0, 21, 1)])
    expect(regionShapeIn([ARCHIPELAGO], COUNTRIES, route, 'whole')!.rings).toHaveLength(2)
  })

  it('fetches a missing region once, then reuses the kept one', async () => {
    const fetchRegion = vi.fn(async () => A)
    const route = line([0.2, 0.5], [0.8, 0.5])
    await regionShape(COUNTRIES, route, 'whole', fetchRegion)
    expect((await regionShape(COUNTRIES, route, 'whole', fetchRegion))!.codes).toEqual(['A'])
    expect(fetchRegion).toHaveBeenCalledTimes(1)
    expect(keptRegions().map((r) => r.code)).toEqual(['A'])
  })

  it('asks again after a failed fetch', async () => {
    const fetchRegion = vi.fn<(at: LonLat) => Promise<StoredRegion | null>>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(B)
    const route = line([1.2, 0.5], [1.8, 0.5])
    expect(await regionShape(COUNTRIES, route, 'whole', fetchRegion)).toBeNull()
    expect((await regionShape(COUNTRIES, route, 'whole', fetchRegion))!.codes).toEqual(['B'])
  })

  it('reads a Nominatim region by its OSM object and refuses a country', () => {
    const geojson = { type: 'Polygon', coordinates: [square(0, 0, 1, 1)] }
    expect(regionFromNominatim({ osm_type: 'relation', osm_id: 224459, name: 'Małopolskie', addresstype: 'state', geojson })!.code).toBe('R224459')
    expect(regionFromNominatim({ name: 'Polska', addresstype: 'country', geojson })).toBeNull()
  })

  it('simplifies a shared border to the same points from either side', () => {
    const border = Array.from({ length: 300 }, (_, i) => [1 + 0.01 * Math.sin(i / 7) + 0.0003 * Math.sin(i * 1.3), i / 299] as LonLat)
    const left = simplifyRing([[0, 0], ...border, [0, 1], [0, 0]])
    const right = simplifyRing([[2, 0], [2, 1], ...[...border].reverse(), [2, 0]])
    const inner = (ring: LonLat[]) => new Set(ring.filter(([x, y]) => x > 0.95 && x < 1.05 && y > 0.05 && y < 0.95).map((p) => p.join()))
    expect(inner(left)).toEqual(inner(right))
  })

  it('samples by length, so a long stop does not outweigh a drive', () => {
    const stop = Array.from({ length: 300 }, () => [19, 50] as LonLat)
    const samples = sampledByDistance([...stop, ...line([19, 50], [20, 50], 11).slice(1)], 400)
    expect(samples.filter(([x]) => x === 19)).toHaveLength(1)
    expect(samples[200][0]).toBeCloseTo(19 + 200 / 399, 2)
  })
})
