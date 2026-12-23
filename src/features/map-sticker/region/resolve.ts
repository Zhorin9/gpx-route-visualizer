import { countryShape, inside, type CountryTopology, type LonLat } from '../countries'
import { sampledByDistance } from '../sampling'
import type { MapStickerRegionPart } from '../../../core/model/mapSticker'
import { fetchRegionAt, type FetchRegion } from './nominatim'
import { SAMPLES, regionHas, regionShapeIn, type RegionShape } from './shape'
import { keepRegion, keptRegions, touchRegions } from './store'

const MAX_FETCHES = 4
const MAX_ASKED = 500
const ASKED_KM = 3

// Points no answer covers (open sea, a beach past the simplified coast) are asked once a session.
let asked: LonLat[] = []
// The sticker and its panel resolve the same route together; the second must reuse the first one's fetch.
let fetching: Promise<void> = Promise.resolve()

const nearKm = ([x0, y0]: LonLat, [x1, y1]: LonLat) => Math.hypot((x1 - x0) * Math.cos((y0 * Math.PI) / 180), y1 - y0) * 111

// The middle of the longest uncovered stretch, so one fetch covers as much of it as it can.
function nextToAsk(open: boolean[]): number {
  let best = -1
  let bestLength = 0
  for (let i = 0; i < open.length; ) {
    if (!open[i]) {
      i++
      continue
    }
    let j = i
    while (j < open.length && open[j]) j++
    if (j - i > bestLength) {
      bestLength = j - i
      best = (i + j - 1) >> 1
    }
    i = j
  }
  return best
}

async function fetchMissing(samples: LonLat[], land: LonLat[][], fetchRegion: FetchRegion): Promise<void> {
  const landHits = samples.map((p) => land.some((ring) => inside(p, ring)))
  // Coarse country outlines can miss a beach walk entirely; then every sample may be asked about.
  const onLand = landHits.some(Boolean) ? landHits : samples.map(() => true)
  for (let fetches = 0; fetches < MAX_FETCHES; fetches++) {
    const regions = keptRegions()
    const open = samples.map((p, i) => onLand[i] && !regions.some((r) => regionHas(r, p)) && !asked.some((q) => nearKm(p, q) < ASKED_KM))
    const at = nextToAsk(open)
    if (at < 0) return
    let region
    try {
      region = await fetchRegion(samples[at])
    } catch {
      return
    }
    if (region) keepRegion(region)
    // Remembered only when the answer leaves the point uncovered, so a failed or evicted fetch is asked again.
    if (!region || !regionHas(region, samples[at])) asked = [samples[at], ...asked].slice(0, MAX_ASKED)
  }
}

// Kept regions first; only what the route still misses is fetched.
export async function regionShape(countries: CountryTopology, route: LonLat[], part: MapStickerRegionPart, fetchRegion: FetchRegion = fetchRegionAt): Promise<RegionShape | null> {
  const country = countryShape(countries, route)
  if (!country) return null
  const run = fetching.then(() => fetchMissing(sampledByDistance(route, SAMPLES), country.rings, fetchRegion))
  fetching = run.catch(() => undefined)
  await run
  const shape = regionShapeIn(keptRegions(), countries, route, part)
  if (shape) touchRegions(shape.codes)
  return shape
}
