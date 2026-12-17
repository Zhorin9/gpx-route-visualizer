import i18n from '../../../i18n'
import { ringArea, type LonLat } from '../countries'
import { simplifyRing } from './simplify'
import type { StoredRegion } from './store'

export interface NominatimReverse {
  error?: string
  osm_type?: string
  osm_id?: number
  name?: string
  addresstype?: string
  address?: Record<string, string>
  geojson?: { type: string; coordinates: unknown }
}

export type FetchRegion = (at: LonLat) => Promise<StoredRegion | null>

const URL_BASE = 'https://nominatim.openstreetmap.org/reverse'
// Nominatim's usage policy allows one request a second.
const SPACING_MS = 1100
// A stalled request would hold up every later region; past this it fails and the sticker falls back.
const TIMEOUT_MS = 20_000
// About 0.2 km²: hundreds of rocks around a coast would only weigh a region down.
const MIN_ISLET_AREA = 2e-5
const PRECISION = 1e5

const round = (v: number) => Math.round(v * PRECISION) / PRECISION

function boxOf(rings: LonLat[][]): StoredRegion['box'] {
  const xs = rings.flat().map((p) => p[0])
  const ys = rings.flat().map((p) => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

// Null for open sea, and for a country without first-level regions (the answer is then the country).
export function regionFromNominatim(answer: NominatimReverse): StoredRegion | null {
  const g = answer.geojson
  if (answer.error || !g || answer.addresstype === 'country') return null
  if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') return null
  const polygons = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as number[][][][]
  const rings = polygons
    .map((polygon) => simplifyRing(polygon[0].map(([x, y]) => [round(x), round(y)] as LonLat)))
    .filter((ring) => ring.length >= 4 && ringArea(ring) >= MIN_ISLET_AREA)
  if (!rings.length) return null
  // The OSM object, not the ISO code: an area below level 4 carries its parent's level-4 code.
  const code = `${(answer.osm_type ?? '?')[0].toUpperCase()}${answer.osm_id ?? ''}`
  return { code, name: answer.name || answer.address?.state || code, rings, box: boxOf(rings) }
}

let lastRequest = 0
let queue: Promise<unknown> = Promise.resolve()

export function spaced<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastRequest + SPACING_MS - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    lastRequest = Date.now()
    return task()
  })
  queue = run.catch(() => undefined)
  return run
}

export const fetchRegionAt: FetchRegion = ([lon, lat]) =>
  spaced(async () => {
    const language = i18n.language?.slice(0, 2) || 'en'
    const response = await fetch(`${URL_BASE}?lat=${lat}&lon=${lon}&zoom=5&format=jsonv2&polygon_geojson=1&addressdetails=1&accept-language=${language}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!response.ok) throw new Error(`nominatim ${response.status}`)
    return regionFromNominatim((await response.json()) as NominatimReverse)
  })
