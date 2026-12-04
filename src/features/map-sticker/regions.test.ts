import { beforeEach, describe, expect, it, vi } from 'vitest'
import { topology } from 'topojson-server'
import type { FeatureCollection, MultiPolygon } from 'geojson'
import { sampledByDistance, type CountryTopology, type LonLat } from './countries'
import { forgetAskedPoints, regionShape, regionShapeIn } from './regions'
import { forgetKeptRegions, keptRegions, regionFromNominatim, simplifyRing, type StoredRegion } from './regionSource'

const line = (from: LonLat, to: LonLat, n = 50): LonLat[] =>
  Array.from({ length: n }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / (n - 1), from[1] + ((to[1] - from[1]) * i) / (n - 1)] as LonLat)

const square = (x0: number, y0: number, x1: number, y1: number): LonLat[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]

const region = (code: string, ...rings: LonLat[][]): StoredRegion => {
  const all = rings.flat()
  return { code, name: code, rings, box: [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))] }
}

// Countries as world-atlas has them: a mainland country (0..2 × 0..1) with an island off it (20..21),
// so a route at 20.5 is on an island and one at 0.5 is not.
function countries(): CountryTopology {
  const collection: FeatureCollection<MultiPolygon, { name: string }> = {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: { name: 'Land' }, geometry: { type: 'MultiPolygon', coordinates: [[square(0, 0, 2, 1)], [square(20, 0, 21, 1)]] } }],
  }
  return topology({ countries: collection }) as unknown as CountryTopology
}

// Two regions sharing the edge x = 1, both drawn with a point on the shared edge, as Nominatim gives them.
const A = region('A', [[0, 0], [1, 0], [1, 0.5], [1, 1], [0, 1], [0, 0]])
const B = region('B', [[1, 0], [2, 0], [2, 1], [1, 1], [1, 0.5], [1, 0]])
// A region of the mainland's half and the island, like the Balearics with Majorca.
const ARCHIPELAGO = region('ARCH', square(20, 0, 21, 1), square(1, 0, 2, 1))

beforeEach(() => {
  forgetKeptRegions()
  forgetAskedPoints()
})

describe('regionShapeIn', () => {
  it('picks the one region a route stays in', () => {
    const shape = regionShapeIn([A, B], countries(), line([0.2, 0.5], [0.8, 0.5]), 'whole')!
    expect(shape.names).toEqual(['A'])
    expect(shape.rings).toEqual(A.rings)
    expect(shape.innerBorders).toEqual([])
  })

  it('merges two regions a route crosses 57/43 into one outline with the border between them', () => {
    const shape = regionShapeIn([A, B], countries(), line([0.3, 0.5], [1.7, 0.5]), 'whole')!
    expect(shape.names.sort()).toEqual(['A', 'B'])
    expect(shape.rings).toHaveLength(1)
    const border = shape.innerBorders.flat()
    expect(border.length).toBeGreaterThan(0)
    expect(border.every(([x]) => Math.abs(x - 1) < 1e-4)).toBe(true)
  })

  it('drops a region with under 5% of the route', () => {
    const shape = regionShapeIn([A, B], countries(), line([0.1, 0.5], [1.03, 0.5]), 'whole')!
    expect(shape.names).toEqual(['A'])
  })

  it('takes the island alone, or the whole region it belongs to', () => {
    const route = line([20.2, 0.5], [20.8, 0.5])
    const island = regionShapeIn([ARCHIPELAGO], countries(), route, 'island')!
    expect(island.island).toBe(true)
    expect(island.rings).toEqual([square(20, 0, 21, 1)])
    const whole = regionShapeIn([ARCHIPELAGO], countries(), route, 'whole')!
    expect(whole.rings).toHaveLength(2)
  })

  it('is not an island on the largest outline of its country', () => {
    const shape = regionShapeIn([ARCHIPELAGO], countries(), line([1.2, 0.5], [1.8, 0.5]), 'island')!
    expect(shape.island).toBe(false)
    expect(shape.rings).toHaveLength(2)
  })

  it('gives nothing when the route hits no region', () => {
    expect(regionShapeIn([A], countries(), line([5, 5], [6, 5]), 'whole')).toBeNull()
    expect(regionShapeIn([A], countries(), [], 'whole')).toBeNull()
  })
})

describe('regionShape', () => {
  it('fetches a missing region once and then works from the kept one', async () => {
    const fetchRegion = vi.fn(async (p: LonLat) => [A, B].find((r) => p[0] >= r.box[0] && p[0] <= r.box[2]) ?? null)
    const route = line([0.2, 0.5], [0.8, 0.5])
    expect((await regionShape(countries(), route, 'whole', fetchRegion))!.names).toEqual(['A'])
    expect(fetchRegion).toHaveBeenCalledTimes(1)
    expect((await regionShape(countries(), route, 'whole', fetchRegion))!.names).toEqual(['A'])
    expect(fetchRegion).toHaveBeenCalledTimes(1)
    expect(keptRegions().map((r) => r.code)).toEqual(['A'])
  })

  it('fetches only the neighbour a longer route reaches', async () => {
    const fetchRegion = vi.fn(async (p: LonLat) => (p[0] < 1 ? A : B))
    await regionShape(countries(), line([0.2, 0.5], [0.8, 0.5]), 'whole', fetchRegion)
    const shape = (await regionShape(countries(), line([0.3, 0.5], [1.7, 0.5]), 'whole', fetchRegion))!
    expect(shape.names.sort()).toEqual(['A', 'B'])
    expect(fetchRegion).toHaveBeenCalledTimes(2)
    expect(fetchRegion.mock.calls[1][0][0]).toBeGreaterThan(1)
  })

  it('asks nothing about the open sea between two lands', async () => {
    const fetchRegion = vi.fn(async (p: LonLat) => (p[0] < 10 ? B : region('ISL', square(20, 0, 21, 1))))
    await regionShape(countries(), line([1.5, 0.5], [20.5, 0.5], 400), 'whole', fetchRegion)
    expect(fetchRegion.mock.calls.every(([p]) => p[0] <= 2 || p[0] >= 20)).toBe(true)
  })

  it('does not ask again about a point the kept regions still miss', async () => {
    // The region answered leaves the route's end outside (a beach past the simplified coast).
    const fetchRegion = vi.fn(async () => region('A', square(0, 0, 0.7, 1)))
    const route = line([0.2, 0.5], [0.8, 0.5])
    await regionShape(countries(), route, 'whole', fetchRegion)
    const first = fetchRegion.mock.calls.length
    await regionShape(countries(), route, 'island', fetchRegion)
    expect(fetchRegion.mock.calls.length).toBe(first)
  })

  it('falls back to nothing when offline and nothing is kept', async () => {
    const fetchRegion = vi.fn(async () => {
      throw new Error('offline')
    })
    expect(await regionShape(countries(), line([0.2, 0.5], [0.8, 0.5]), 'whole', fetchRegion)).toBeNull()
    expect(fetchRegion).toHaveBeenCalledTimes(1)
  })

  it('does not fetch for a route on no country', async () => {
    const fetchRegion = vi.fn(async () => A)
    expect(await regionShape(countries(), line([50, 50], [51, 50]), 'whole', fetchRegion)).toBeNull()
    expect(fetchRegion).not.toHaveBeenCalled()
  })
})

describe('regionFromNominatim', () => {
  const polygon = (ring: LonLat[]) => ({ type: 'Polygon', coordinates: [ring] })

  it('keeps the region under its ISO code, simplified', () => {
    const ring = [...line([0, 0], [1, 0], 200), ...line([1, 0], [1, 1], 200).slice(1), [0, 1], [0, 0]] as LonLat[]
    const r = regionFromNominatim({ osm_type: 'relation', osm_id: 224459, name: 'Małopolskie', addresstype: 'state', address: { 'ISO3166-2-lvl4': 'PL-12' }, geojson: polygon(ring) })!
    expect(r.code).toBe('PL-12')
    expect(r.name).toBe('Małopolskie')
    expect(r.rings[0].length).toBeLessThan(10)
    expect(r.box).toEqual([0, 0, 1, 1])
  })

  it('names a region without an ISO code by its OSM object', () => {
    expect(regionFromNominatim({ osm_type: 'relation', osm_id: 7, name: 'X', addresstype: 'state', geojson: polygon(square(0, 0, 1, 1)) })!.code).toBe('R7')
  })

  it('drops islets and refuses a country, the open sea and a point', () => {
    const r = regionFromNominatim({ name: 'R', addresstype: 'state', geojson: { type: 'MultiPolygon', coordinates: [[square(0, 0, 1, 1)], [square(5, 5, 5.001, 5.001)]] } })!
    expect(r.rings).toHaveLength(1)
    expect(regionFromNominatim({ name: 'Polska', addresstype: 'country', geojson: polygon(square(0, 0, 1, 1)) })).toBeNull()
    expect(regionFromNominatim({ error: 'Unable to geocode' })).toBeNull()
    expect(regionFromNominatim({ name: 'P', addresstype: 'state', geojson: { type: 'Point', coordinates: [1, 2] } })).toBeNull()
  })
})

describe('simplifyRing', () => {
  it('drops points that change nothing and keeps the ends', () => {
    const ring = [...line([0, 0], [1, 0], 100), ...line([1, 0], [1, 1], 100).slice(1), [0, 1], [0, 0]] as LonLat[]
    const simple = simplifyRing(ring)
    expect(simple[0]).toEqual([0, 0])
    expect(simple[simple.length - 1]).toEqual([0, 0])
    expect(simple).toContainEqual([1, 0])
    expect(simple).toContainEqual([1, 1])
    expect(simple.length).toBeLessThanOrEqual(6)
  })

  it('simplifies a border shared by two neighbours to the same points from either side', () => {
    // A wiggly border between x = 1 regions, walked up by the left region and down by the right one.
    const border = Array.from({ length: 300 }, (_, i) => [1 + 0.01 * Math.sin(i / 7) + 0.0003 * Math.sin(i * 1.3), i / 299] as LonLat)
    const left = simplifyRing([[0, 0], ...border, [0, 1], [0, 0]])
    const right = simplifyRing([[2, 0], [2, 1], ...[...border].reverse(), [2, 0]] as LonLat[])
    const inner = (ring: LonLat[]) => ring.filter(([x, y]) => x > 0.95 && x < 1.05 && y > 0.05 && y < 0.95).map((p) => p.join())
    expect(new Set(inner(left))).toEqual(new Set(inner(right)))
  })
})

describe('sampledByDistance', () => {
  it('spreads samples evenly along the length, so a long stop does not outweigh a drive', () => {
    // 300 points at one spot (a stop), then ten points along a 1° drive east at the same latitude.
    const stop: LonLat[] = Array.from({ length: 300 }, () => [19, 50] as LonLat)
    const drive = line([19, 50], [20, 50], 11).slice(1)
    const samples = sampledByDistance([...stop, ...drive], 400)
    expect(samples).toHaveLength(400)
    expect(samples.filter(([x]) => x === 19)).toHaveLength(1)
    expect(samples[200][0]).toBeCloseTo(19 + 200 / 399, 2)
    expect(samples[399][0]).toBeCloseTo(20, 9)
    expect(samples[399][1]).toBeCloseTo(50, 9)
  })

  it('keeps a fast drive: few points, many kilometres, still samples across it', () => {
    const samples = sampledByDistance([[15, 50], [16, 50]], 400)
    expect(samples[0]).toEqual([15, 50])
    expect(samples[399][0]).toBeCloseTo(16, 9)
    expect(samples[100][0]).toBeCloseTo(15 + 100 / 399, 2)
  })

  it('handles a single point, no length and an empty route', () => {
    expect(sampledByDistance([[1, 2]], 400)).toEqual([[1, 2]])
    expect(sampledByDistance([[1, 2], [1, 2], [1, 2]], 400)).toEqual([[1, 2]])
    expect(sampledByDistance([], 400)).toEqual([])
  })
})
