import { useSyncExternalStore } from 'react'
import i18n from '../../i18n'
import { ringArea } from '../map-sticker/countries'
import { spaced } from '../map-sticker/region/nominatim'
import { simplifyRing } from '../map-sticker/region/simplify'
import { boxOf, countryAt, type Country, type LonLat } from './geo'

// Countries come from OpenStreetMap through Nominatim, the same data the borders on the map are drawn from,
// one request a country, kept for the session.

interface NominatimCountry {
  error?: string
  name?: string
  addresstype?: string
  address?: Record<string, string>
  geojson?: { type: string; coordinates: unknown }
}

const URL_BASE = 'https://nominatim.openstreetmap.org/reverse'
const TIMEOUT_MS = 20_000
// About 200 m: finer than the line drawn on the card, and keeps a large country to a few hundred kB.
const THRESHOLD = 0.002
// Islets would only weigh a country down.
const MIN_ISLET_AREA = 2e-5
// One look at a route asks at most this many places, so a long trip can't flood Nominatim.
const MAX_REQUESTS = 14
const PRECISION = 1e4

export function countryFromNominatim(answer: NominatimCountry): Country | null {
  const g = answer.geojson
  const code = answer.address?.country_code?.toUpperCase()
  if (answer.error || !g || !code) return null
  if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') return null
  const polygons = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as number[][][][]
  const rings = polygons
    .map((polygon) => simplifyRing(polygon[0].map(([x, y]) => [x, y] as LonLat)))
    .filter((ring) => ring.length >= 4 && ringArea(ring) >= MIN_ISLET_AREA)
  if (!rings.length) return null
  return { code, name: answer.name || answer.address?.country || code, rings, box: boxOf(rings) }
}

async function fetchCountryAt([lon, lat]: LonLat): Promise<Country | null> {
  return spaced(async () => {
    const language = i18n.language?.slice(0, 2) || 'en'
    const url = `${URL_BASE}?lat=${lat}&lon=${lon}&zoom=3&format=jsonv2&polygon_geojson=1&polygon_threshold=${THRESHOLD}&addressdetails=1&accept-language=${language}`
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!response.ok) throw new Error(`nominatim ${response.status}`)
    return countryFromNominatim((await response.json()) as NominatimCountry)
  })
}

export type CountriesStatus = 'idle' | 'loading' | 'ready' | 'error'

interface Snapshot {
  countries: Country[]
  status: CountriesStatus
  version: number
}

let snapshot: Snapshot = { countries: [], status: 'idle', version: 0 }
const listeners = new Set<() => void>()
// Places found at sea (or outside any country), so they are not asked again.
const nowhere = new Set<string>()
let language = ''

function publish(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next, version: snapshot.version + 1 }
  listeners.forEach((l) => l())
}

const placeKey = ([x, y]: LonLat) => `${Math.round(x * PRECISION)},${Math.round(y * PRECISION)}`

let running: Promise<void> | null = null
let pending: LonLat[] | null = null

// Finds the country under each place not yet covered, one request at a time; places asked twice wait their turn.
export function ensureCountries(places: LonLat[]) {
  // Names are kept in the language they were asked in.
  const lang = i18n.language?.slice(0, 2) || 'en'
  if (lang !== language) {
    language = lang
    nowhere.clear()
    if (snapshot.countries.length) publish({ countries: [] })
  }
  pending = places
  running ??= drain().finally(() => (running = null))
}

async function drain() {
  while (pending) {
    const places = pending
    pending = null
    const open = places.filter((p) => !nowhere.has(placeKey(p)) && !countryAt(snapshot.countries, p))
    if (!open.length) {
      if (snapshot.status !== 'ready') publish({ status: 'ready' })
      continue
    }
    publish({ status: 'loading' })
    let failed = false
    let asked = 0
    for (const p of open) {
      if (asked >= MAX_REQUESTS || pending) break
      if (nowhere.has(placeKey(p)) || countryAt(snapshot.countries, p)) continue
      asked++
      const askedIn = language
      try {
        const country = await fetchCountryAt(p)
        // The language changed while it was asked: the answer's names are in the old one, so it is dropped.
        if (askedIn !== language) break
        if (!country) nowhere.add(placeKey(p))
        else if (!snapshot.countries.some((c) => c.code === country.code)) publish({ countries: [...snapshot.countries, country] })
        else nowhere.add(placeKey(p))
      } catch {
        failed = true
        break
      }
    }
    publish({ status: failed ? 'error' : 'ready' })
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

// Whether every one of these places was already asked: each lies in a known country or was found in none.
// Until then an empty answer only means not asked yet.
export const placesSettled = (places: LonLat[]) => places.every((p) => nowhere.has(placeKey(p)) || countryAt(snapshot.countries, p) != null)

export const useCountries = () => useSyncExternalStore(subscribe, () => snapshot)
export const currentCountries = () => snapshot

// The countries whose box meets the view.
export function countriesIn(countries: Country[], view: [number, number, number, number]): Country[] {
  const [minX, minY, maxX, maxY] = view
  return countries.filter((c) => c.box[0] <= maxX && c.box[2] >= minX && c.box[1] <= maxY && c.box[3] >= minY)
}

// Where to ask: along the route, then a grid over the view for the neighbours.
export function placesToAsk(route: LonLat[], view: [number, number, number, number]): LonLat[] {
  const along = route.length ? Array.from({ length: Math.min(route.length, 48) }, (_, k) => route[Math.round((k * (route.length - 1)) / Math.max(1, Math.min(route.length, 48) - 1))]) : []
  const [minX, minY, maxX, maxY] = view
  const grid: LonLat[] = []
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) grid.push([minX + ((i + 0.5) / 4) * (maxX - minX), minY + ((j + 0.5) / 4) * (maxY - minY)])
  return [...along, ...grid]
}
