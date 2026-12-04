import { topology } from 'topojson-server'
import { feature, merge, mesh } from 'topojson-client'
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { MIN_SHARE, countryShape, inside, outerRings, sampledByDistance, type CountryTopology, type LonLat } from './countries'
import { fetchRegionAt, inBox, keepRegion, keptRegions, ringArea, touchRegions, type FetchRegion, type StoredRegion } from './regionSource'
import type { MapStickerRegionPart } from './model'

export interface RegionShape {
  names: string[]
  rings: LonLat[][]
  // Lines between two chosen regions; empty for an island or a single region.
  innerBorders: LonLat[][]
  // The route lies on an island: its land is not the largest outline of its country (Majorca, not Spain).
  island: boolean
}

// Samples spread evenly along the route's length: shares are shares of kilometres, not of GPS points.
const MAX_SAMPLES = 400
// Share of the route's hits one land ring must hold to count as "the land the route is on".
const ON_LAND = 0.95
// Fetches for one route at most; a route through more regions than this shows the ones found.
const MAX_FETCHES = 4
// After a fetch, samples this close to the asked point are not asked again (km, roughly).
const ASKED_KM = 3

const regionHas = (region: StoredRegion, p: LonLat) => inBox(p, region.box) && region.rings.some((ring) => inside(p, ring))

// Rough distance, enough to keep one fetch from being repeated a few hundred metres further on.
const nearKm = ([x0, y0]: LonLat, [x1, y1]: LonLat) => Math.hypot((x1 - x0) * Math.cos((y0 * Math.PI) / 180), y1 - y0) * 111

// The middle of the longest stretch of samples no kept region covers, so one fetch covers most of the gap.
function nextToAsk(samples: LonLat[], open: boolean[]): number {
  let best = -1
  let bestLength = 0
  for (let i = 0; i < samples.length; ) {
    if (!open[i]) {
      i++
      continue
    }
    let j = i
    while (j < samples.length && open[j]) j++
    if (j - i > bestLength) {
      bestLength = j - i
      best = (i + j - 1) >> 1
    }
    i = j
  }
  return best
}

// Points already asked about in this session. A point a kept region does not cover even after asking
// (a beach just outside the simplified coast, open sea) is not asked again on the next render or sticker.
let asked: LonLat[] = []
const MAX_ASKED = 500

export function forgetAskedPoints(): void {
  asked = []
}

// Fetches the regions the route needs and does not have yet. Only samples on land are asked about,
// so a ferry's open sea costs no request.
async function fetchMissing(samples: LonLat[], land: LonLat[][], fetchRegion: FetchRegion): Promise<void> {
  const landHits = samples.map((p) => land.some((ring) => inside(p, ring)))
  // The country outlines are coarse: a walk along a beach may miss them entirely, and then every sample counts.
  const onLand = landHits.some(Boolean) ? landHits : samples.map(() => true)
  for (let fetches = 0; fetches < MAX_FETCHES; fetches++) {
    const regions = keptRegions()
    const open = samples.map((p, i) => onLand[i] && !regions.some((r) => regionHas(r, p)) && !asked.some((q) => nearKm(p, q) < ASKED_KM))
    const at = nextToAsk(samples, open)
    if (at < 0) return
    asked = [samples[at], ...asked].slice(0, MAX_ASKED)
    let region: StoredRegion | null
    try {
      region = await fetchRegion(samples[at])
    } catch {
      // Offline or Nominatim down: work with what is kept; the sticker falls back where nothing is.
      return
    }
    if (region) keepRegion(region)
  }
}

// One route's fetching at a time: the sticker and its panel ask about the same route together, and the
// second must find the first one's regions kept rather than fetch them again.
let fetching: Promise<void> = Promise.resolve()

// Shape of the regions a route crosses. Fetches what is missing (a second or so the first time), then works
// from the regions kept in this browser. Null when the route is on no known land: the caller falls back.
export async function regionShape(countries: CountryTopology, route: LonLat[], part: MapStickerRegionPart, fetchRegion: FetchRegion = fetchRegionAt): Promise<RegionShape | null> {
  const country = countryShape(countries, route)
  if (!country) return null
  const run = fetching.then(() => fetchMissing(sampledByDistance(route, MAX_SAMPLES), country.rings, fetchRegion))
  fetching = run.catch(() => undefined)
  await run
  const shape = regionShapeIn(keptRegions(), countries, route, part)
  if (shape) touchRegions(shape.codes)
  return shape
}

type RegionTopology = Topology<{ regions: GeometryCollection<{ code: string }> }>

// The same, from regions already at hand.
export function regionShapeIn(regions: StoredRegion[], countries: CountryTopology, route: LonLat[], part: MapStickerRegionPart): (RegionShape & { codes: string[] }) | null {
  const samples = sampledByDistance(route, MAX_SAMPLES)
  if (!samples.length) return null
  const hits = regions.map((region) => samples.filter((p) => regionHas(region, p)).length)
  const most = Math.max(0, ...hits)
  if (most === 0) return null
  // The same rule as for countries: the region with most hits, and every other one with a real share of the route.
  const chosen = regions.filter((_, i) => hits[i] > 0 && (hits[i] === most || hits[i] >= samples.length * MIN_SHARE))
  const codes = chosen.map((r) => r.code)
  const names = chosen.map((r) => r.name)

  const onRoute = samples.filter((p) => chosen.some((r) => regionHas(r, p)))
  const landRing = chosen.flatMap((r) => r.rings).find((ring) => onRoute.filter((p) => inside(p, ring)).length >= onRoute.length * ON_LAND)
  const at = landRing && onRoute.find((p) => inside(p, landRing))
  const island = !!at && onIsland(countries, at)

  if (island && landRing && part === 'island') {
    const owner = chosen.find((r) => r.rings.includes(landRing))!
    return { names: [owner.name], codes: [owner.code], rings: [landRing], innerBorders: [], island }
  }
  if (chosen.length === 1) return { names, codes, rings: chosen[0].rings, innerBorders: [], island }

  // Neighbours were simplified apart with one threshold, so their shared border is (nearly) the same points:
  // a topology finds it, merges the regions into one outline and gives the border between them.
  const collection: FeatureCollection<MultiPolygon, { code: string }> = {
    type: 'FeatureCollection',
    features: chosen.map((r) => ({ type: 'Feature', properties: { code: r.code }, geometry: { type: 'MultiPolygon', coordinates: r.rings.map((ring) => [ring]) } })),
  }
  const topo = topology({ regions: collection }, 1e6) as unknown as RegionTopology
  const rings = outerRings(merge(topo, topo.objects.regions.geometries as Parameters<typeof merge>[1])).map((ring) => ring.map(([x, y]) => [x, y] as LonLat))
  const borders = mesh(topo, topo.objects.regions, (a, b) => a !== b).coordinates.map((line) => line.map(([x, y]) => [x, y] as LonLat))
  return { names, codes, rings, innerBorders: borders, island }
}

// On an island when the outline of the country the point lies in is not that country's largest one.
function onIsland(countries: CountryTopology, at: LonLat): boolean {
  for (const geometry of countries.objects.countries.geometries) {
    if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') continue
    const outlines = outerRings((feature(countries, geometry) as Feature<Polygon | MultiPolygon>).geometry)
    const here = outlines.findIndex((ring) => inside(at, ring))
    if (here < 0) continue
    const areas = outlines.map((ring) => ringArea(ring as LonLat[]))
    return areas[here] < Math.max(...areas)
  }
  return false
}
