import { describe, expect, it } from 'vitest'
import { sampledByDistance, type LonLat } from './countries'
import { regionShapeIn, type RegionTopology } from './regions'
import spainRegions from '../../../public/data/regions/724.json?raw'
import polandRegions from '../../../public/data/regions/616.json?raw'

// Hand-made TopoJSON: arcs are lists of points; a polygon is a list of rings, a ring a list of arc indices
// (a negative index walks an arc backwards, as in TopoJSON).
function topology(arcs: LonLat[][], regions: { name: string; polygons: number[][][] }[]): RegionTopology {
  return {
    type: 'Topology',
    arcs,
    objects: {
      regions: {
        type: 'GeometryCollection',
        geometries: regions.map(({ name, polygons }) =>
          polygons.length === 1
            ? { type: 'Polygon', arcs: polygons[0], properties: { name } }
            : { type: 'MultiPolygon', arcs: polygons, properties: { name } },
        ),
      },
    },
  } as unknown as RegionTopology
}

const line = (from: LonLat, to: LonLat, n = 50): LonLat[] =>
  Array.from({ length: n }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / (n - 1), from[1] + ((to[1] - from[1]) * i) / (n - 1)] as LonLat)

// Two squares, A (0..1) and B (1..2), sharing the edge x = 1.
const SHARED: RegionTopology = topology(
  [
    [[0, 0], [1, 0]], // 0: bottom of A
    [[1, 0], [1, 1]], // 1: the shared edge
    [[1, 1], [0, 1], [0, 0]], // 2: top and left of A
    [[1, 0], [2, 0]], // 3: bottom of B
    [[2, 0], [2, 1]], // 4: right of B
    [[2, 1], [1, 1]], // 5: top of B
  ],
  [
    { name: 'A', polygons: [[[0, 1, 2]]] },
    { name: 'B', polygons: [[[3, 4, 5, -2]]] },
  ],
)

// A mainland square (0..10) and an archipelago of two islands (20..21 and 22..23), none touching.
const ISLANDS: RegionTopology = topology(
  [
    [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
    [[20, 0], [21, 0], [21, 1], [20, 1], [20, 0]],
    [[22, 0], [23, 0], [23, 1], [22, 1], [22, 0]],
  ],
  [
    { name: 'Mainland', polygons: [[[0]]] },
    { name: 'Archipelago', polygons: [[[1]], [[2]]] },
  ],
)

const SINGLE: RegionTopology = topology([[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]], [{ name: 'A', polygons: [[[0]]] }])

describe('regionShapeIn', () => {
  it('picks the one region a route stays in', () => {
    const shape = regionShapeIn([{ id: 'x', topo: SINGLE }], line([0.2, 0.5], [0.8, 0.5]), 'whole')
    expect(shape).toMatchObject({ names: ['A'], island: false, innerBorders: [] })
    expect(shape!.rings).toHaveLength(1)
  })

  it('merges two regions a route crosses 57/43 into one outline with the border between them', () => {
    const shape = regionShapeIn([{ id: 'x', topo: SHARED }], line([0.2, 0.5], [1.6, 0.5]), 'whole')!
    expect(shape.names).toEqual(['A', 'B'])
    expect(shape.rings).toHaveLength(1)
    expect(shape.innerBorders).toHaveLength(1)
    expect(shape.innerBorders[0].every(([x]) => Math.abs(x - 1) < 1e-9)).toBe(true)
  })

  it('drops a region with under 5% of the route', () => {
    // 0.02 of 0.92 is about 2% of the length.
    const shape = regionShapeIn([{ id: 'x', topo: SHARED }], line([0.1, 0.5], [1.02, 0.5]), 'whole')!
    expect(shape.names).toEqual(['A'])
    expect(shape.innerBorders).toEqual([])
  })

  it('takes the island alone, or the whole region it belongs to', () => {
    const route = line([20.2, 0.5], [20.8, 0.5])
    const island = regionShapeIn([{ id: 'x', topo: ISLANDS }], route, 'island')!
    expect(island).toMatchObject({ names: ['Archipelago'], island: true, innerBorders: [] })
    expect(island.rings).toHaveLength(1)
    const whole = regionShapeIn([{ id: 'x', topo: ISLANDS }], route, 'whole')!
    expect(whole.island).toBe(true)
    expect(whole.rings).toHaveLength(2)
  })

  it('is not an island on the largest outline of its country', () => {
    const shape = regionShapeIn([{ id: 'x', topo: ISLANDS }], line([2, 2], [8, 8]), 'island')!
    expect(shape).toMatchObject({ names: ['Mainland'], island: false })
    expect(shape.rings).toHaveLength(1)
  })

  it('gives nothing when the route hits no region', () => {
    expect(regionShapeIn([{ id: 'x', topo: SINGLE }], line([50, 50], [51, 51]), 'whole')).toBeNull()
    expect(regionShapeIn([{ id: 'x', topo: SINGLE }], [], 'whole')).toBeNull()
    expect(regionShapeIn([], line([0.2, 0.5], [0.8, 0.5]), 'whole')).toBeNull()
  })
})

describe('regionShapeIn on the real data', () => {
  const file = (id: string, raw: string) => ({ id, topo: JSON.parse(raw) as RegionTopology })

  it('puts Palma on the island of Mallorca, not on the whole Balearics', () => {
    const palma: LonLat[] = [
      [2.62, 39.55],
      [2.65, 39.57],
      [2.7, 39.6],
    ]
    const shape = regionShapeIn([file('724', spainRegions)], palma, 'island')!
    expect(shape.island).toBe(true)
    expect(shape.names).toEqual(['Islas Baleares'])
    expect(shape.rings).toHaveLength(1)
  })

  it('puts Kraków in the Lesser Poland voivodeship, on the mainland', () => {
    const krakow: LonLat[] = [
      [19.9, 50.04],
      [19.94, 50.06],
      [20.0, 50.08],
    ]
    const shape = regionShapeIn([file('616', polandRegions)], krakow, 'island')!
    expect(shape.island).toBe(false)
    expect(shape.names.map((n) => n.toLowerCase())).toEqual(['województwo małopolskie'])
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
