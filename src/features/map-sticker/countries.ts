import { feature, merge } from 'topojson-client'
import type { GeometryCollection, MultiPolygon as TopoMultiPolygon, Polygon as TopoPolygon, Topology } from 'topojson-specification'
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson'

export type LonLat = [number, number]
export type CountryTopology = Topology<{ countries: GeometryCollection<{ name: string }> }>

export interface CountryShape {
  names: string[]
  // world-atlas ids (ISO 3166-1 numeric, e.g. Spain "724"); the regions of these countries are looked up by id.
  ids: string[]
  rings: LonLat[][]
}

const MAX_SAMPLES = 400
export const MIN_SHARE = 0.05

let countriesFile: Promise<CountryTopology> | null = null

export function loadCountries(): Promise<CountryTopology> {
  countriesFile ??= fetch(`${import.meta.env.BASE_URL}data/countries-50m.json`).then((r) => {
    if (!r.ok) throw new Error(`countries ${r.status}`)
    return r.json() as Promise<CountryTopology>
  })
  countriesFile.catch(() => (countriesFile = null))
  return countriesFile
}

export function inside([x, y]: LonLat, ring: Position[]): boolean {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

export const outerRings = (geometry: Polygon | MultiPolygon): Position[][] => (geometry.type === 'Polygon' ? [geometry.coordinates[0]] : geometry.coordinates.map((p) => p[0]))

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export function boundsOf(rings: Position[][]): Bounds {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const ring of rings) {
    for (const [x, y] of ring) {
      b.minX = Math.min(b.minX, x); b.maxX = Math.max(b.maxX, x)
      b.minY = Math.min(b.minY, y); b.maxY = Math.max(b.maxY, y)
    }
  }
  return b
}

export const overlaps = (a: Bounds, b: Bounds) => a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY

function sampled(route: LonLat[]): LonLat[] {
  const step = Math.max(1, Math.ceil(route.length / MAX_SAMPLES))
  return route.filter((_, i) => i % step === 0)
}

const EARTH_RADIUS_KM = 6371

function haversineKm([lon1, lat1]: LonLat, [lon2, lat2]: LonLat): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(a)))
}

// `count` points spread evenly along the route's length, so a long stop does not outweigh a fast drive.
// A route without length (one point, or only stops) gives its first point.
export function sampledByDistance(route: LonLat[], count: number): LonLat[] {
  if (!route.length) return []
  const along = [0]
  for (let i = 1; i < route.length; i++) along.push(along[i - 1] + haversineKm(route[i - 1], route[i]))
  const total = along[along.length - 1]
  if (route.length === 1 || total === 0 || count < 2) return [route[0]]
  const out: LonLat[] = []
  let seg = 0
  for (let k = 0; k < count; k++) {
    const target = (total * k) / (count - 1)
    while (seg < route.length - 2 && along[seg + 1] < target) seg++
    const span = along[seg + 1] - along[seg]
    const t = span > 0 ? (target - along[seg]) / span : 0
    const [x0, y0] = route[seg]
    const [x1, y1] = route[seg + 1]
    out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t])
  }
  return out
}

export function countryShape(topo: CountryTopology, route: LonLat[]): CountryShape | null {
  const samples = sampled(route)
  if (!samples.length) return null
  const countries = topo.objects.countries.geometries.filter(
    (g): g is TopoPolygon<{ name: string }> | TopoMultiPolygon<{ name: string }> => g.type === 'Polygon' || g.type === 'MultiPolygon',
  )
  const counts = countries.map((geometry) => {
    const rings = outerRings((feature(topo, geometry) as Feature<Polygon | MultiPolygon>).geometry)
    const box = boundsOf(rings)
    return samples.filter((p) => p[0] >= box.minX && p[0] <= box.maxX && p[1] >= box.minY && p[1] <= box.maxY && rings.some((r) => inside(p, r))).length
  })
  const most = Math.max(...counts)
  if (most === 0) return null
  const chosen = countries.filter((_, i) => counts[i] > 0 && (counts[i] === most || counts[i] >= samples.length * MIN_SHARE))
  const all = outerRings(merge(topo, chosen))
  const onRoute = all.filter((ring) => samples.some((p) => inside(p, ring)))
  const routeBox = boundsOf(onRoute)
  const rings = all.filter((ring) => onRoute.includes(ring) || overlaps(boundsOf([ring]), routeBox))
  return {
    names: chosen.map((c) => c.properties?.name ?? ''),
    ids: chosen.map((c) => String(c.id)),
    rings: rings.map((ring) => ring.map(([x, y]) => [x, y] as LonLat)),
  }
}
