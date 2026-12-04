import { feature, merge, mesh } from 'topojson-client'
import type { GeometryCollection, MultiPolygon as TopoMultiPolygon, Polygon as TopoPolygon, Topology } from 'topojson-specification'
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson'
import { MIN_SHARE, boundsOf, inside, outerRings, sampledByDistance, type Bounds, type LonLat } from './countries'
import type { MapStickerRegionPart } from './model'

// First-level regions (województwa, Länder, Baleares…) of each country, one file per country: public/data/regions/<id>.json.
// Built by scripts/build-regions.mjs.
export interface RegionProperties {
  name: string
  name_pl?: string | null
}
export type RegionTopology = Topology<{ regions: GeometryCollection<RegionProperties> }>

export interface RegionShape {
  names: string[]
  rings: LonLat[][]
  // Lines between two chosen regions of one country; empty for an island or a single region.
  innerBorders: LonLat[][]
  // The route lies on an island: its land is not the largest outline of the country.
  island: boolean
}

// Samples spread evenly along the route's length; the picking rules are those of the countries.
const MAX_SAMPLES = 400
// Share of the route's hits one land ring must hold to count as "the land the route is on".
const ON_LAND = 0.95

const cache = new Map<string, Promise<RegionTopology>>()

export function loadRegions(id: string): Promise<RegionTopology> {
  let file = cache.get(id)
  if (!file) {
    file = fetch(`${import.meta.env.BASE_URL}data/regions/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`regions ${id} ${r.status}`)
      return r.json() as Promise<RegionTopology>
    })
    file.catch(() => cache.delete(id))
    cache.set(id, file)
  }
  return file
}

type Geometry = TopoPolygon<RegionProperties> | TopoMultiPolygon<RegionProperties>

interface Candidate {
  country: string
  topo: RegionTopology
  geometry: Geometry
  name: string
  rings: Position[][]
  box: Bounds
  hits: number
}

const isArea = (g: { type: string | null }): g is Geometry => g.type === 'Polygon' || g.type === 'MultiPolygon'

const ringArea = (ring: Position[]): number => {
  let sum = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
  return Math.abs(sum) / 2
}

const hitsIn = (samples: LonLat[], rings: Position[][], box: Bounds) =>
  samples.filter((p) => p[0] >= box.minX && p[0] <= box.maxX && p[1] >= box.minY && p[1] <= box.maxY && rings.some((r) => inside(p, r))).length

const nameOf = (props: RegionProperties | undefined) => props?.name_pl || props?.name || ''

// Shape of the regions a route crosses, in the given countries (ids from countryShape). Null when no region
// file is there or the route hits none of the regions: the caller then falls back to the route's surroundings.
export async function regionShape(countryIds: string[], route: LonLat[], part: MapStickerRegionPart): Promise<RegionShape | null> {
  if (!route.length) return null
  const files = await Promise.all(countryIds.map((id) => loadRegions(id).then((topo) => ({ id, topo }), () => null)))
  return regionShapeIn(files.filter((f): f is CountryRegions => f !== null), route, part)
}

export interface CountryRegions {
  id: string
  topo: RegionTopology
}

// The same, with the countries' region files already loaded.
export function regionShapeIn(files: CountryRegions[], route: LonLat[], part: MapStickerRegionPart): RegionShape | null {
  const samples = sampledByDistance(route, MAX_SAMPLES)
  if (!samples.length) return null

  const candidates: Candidate[] = []
  for (const file of files) {
    if (!file) continue
    for (const geometry of file.topo.objects.regions.geometries) {
      if (!isArea(geometry)) continue
      const rings = outerRings((feature(file.topo, geometry) as Feature<Polygon | MultiPolygon>).geometry)
      const box = boundsOf(rings)
      candidates.push({ country: file.id, topo: file.topo, geometry, name: nameOf(geometry.properties), rings, box, hits: hitsIn(samples, rings, box) })
    }
  }
  const most = Math.max(0, ...candidates.map((c) => c.hits))
  if (most === 0) return null
  // The same rule as for countries: the region with most hits, and every other one with a real share of the route.
  const chosen = candidates.filter((c) => c.hits > 0 && (c.hits === most || c.hits >= samples.length * MIN_SHARE))

  const chosenRings = chosen.flatMap((c) => c.rings.map((ring) => ({ ring, box: boundsOf([ring]), name: c.name, country: c.country })))
  const onRoute = samples.filter((p) => chosenRings.some((r) => inside(p, r.ring)))
  const land = chosenRings.find((r) => hitsIn(onRoute, [r.ring], r.box) >= onRoute.length * ON_LAND)

  // The route is on an island when its land is not the largest outline of its country (Majorca, not Spain).
  const landCountry = land?.country
  const landRing = land?.ring
  const at = landRing && onRoute.find((p) => inside(p, landRing))
  const island = !!at && onIsland(files.find((f) => f.id === landCountry)?.topo, at)

  if (island && land && part === 'island') {
    return { names: [land.name], rings: [land.ring.map(([x, y]) => [x, y] as LonLat)], innerBorders: [], island }
  }

  const byCountry = new Map<string, Candidate[]>()
  for (const c of chosen) byCountry.set(c.country, [...(byCountry.get(c.country) ?? []), c])
  const rings: LonLat[][] = []
  const innerBorders: LonLat[][] = []
  for (const group of byCountry.values()) {
    const topo = group[0].topo
    const picked = new Set<object>(group.map((c) => c.geometry))
    for (const ring of outerRings(merge(topo, group.map((c) => c.geometry)))) rings.push(ring.map(([x, y]) => [x, y] as LonLat))
    if (group.length > 1 && !island) {
      // Only the arcs two chosen regions share: no coast, no border with a region outside the shape.
      const lines = mesh(topo, topo.objects.regions, (a, b) => a !== b && picked.has(a) && picked.has(b))
      for (const line of lines.coordinates) innerBorders.push(line as LonLat[])
    }
  }
  return { names: chosen.map((c) => c.name), rings, innerBorders, island }
}

// The route is on an island when the outline of the country it lies in (its regions merged) is not the largest one:
// Majorca is an outline of its own, Spain's mainland is the largest. Regions inside the mainland are not outlines.
function onIsland(topo: RegionTopology | undefined, at: LonLat): boolean {
  if (!topo) return false
  const outlines = outerRings(merge(topo, topo.objects.regions.geometries.filter(isArea)))
  const areas = outlines.map(ringArea)
  const here = outlines.findIndex((ring) => inside(at, ring))
  return here >= 0 && areas[here] < Math.max(...areas)
}
