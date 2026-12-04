import { topology } from 'topojson-server'
import type { FeatureCollection, MultiPolygon } from 'geojson'
import type { CountryTopology, LonLat } from '../countries'
import type { StoredRegion } from './store'

export const line = (from: LonLat, to: LonLat, n = 50): LonLat[] =>
  Array.from({ length: n }, (_, i) => [from[0] + ((to[0] - from[0]) * i) / (n - 1), from[1] + ((to[1] - from[1]) * i) / (n - 1)] as LonLat)

export const square = (x0: number, y0: number, x1: number, y1: number): LonLat[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]

export const region = (code: string, ...rings: LonLat[][]): StoredRegion => {
  const all = rings.flat()
  return { code, name: code, rings, box: [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))] }
}

// One country: a mainland (0..2 × 0..1) and an island off it (20..21).
export function countries(): CountryTopology {
  const collection: FeatureCollection<MultiPolygon, { name: string }> = {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: { name: 'Land' }, geometry: { type: 'MultiPolygon', coordinates: [[square(0, 0, 2, 1)], [square(20, 0, 21, 1)]] } }],
  }
  return topology({ countries: collection }) as unknown as CountryTopology
}

// Two mainland regions sharing the edge x = 1, each with a point on it, as Nominatim gives them.
export const A = region('A', [[0, 0], [1, 0], [1, 0.5], [1, 1], [0, 1], [0, 0]])
export const B = region('B', [[1, 0], [2, 0], [2, 1], [1, 1], [1, 0.5], [1, 0]])
// The island and half the mainland, like the Balearics with Majorca.
export const ARCHIPELAGO = region('ARCH', square(20, 0, 21, 1), square(1, 0, 2, 1))
