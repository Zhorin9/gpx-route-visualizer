import { useSyncExternalStore } from 'react'
import i18n from '../../i18n'
import { boxOf } from '../map-sticker/countries'
import { answerRings, askNominatim, type NominatimReverse } from '../map-sticker/region/nominatim'
import { countryAt, type Country, type LonLat } from './geo'

// Countries come from OpenStreetMap through Nominatim, the same data the borders on the map are drawn from,
// one request a country, kept for the session.

// About 200 m: finer than the line drawn on the card, and keeps a large country to a few hundred kB.
const THRESHOLD = 0.002
// One look at a route asks at most this many places, so a long trip can't flood Nominatim.
const MAX_REQUESTS = 14
const PRECISION = 1e4

export function countryFromNominatim(answer: NominatimReverse): Country | null {
  const code = answer.address?.country_code?.toUpperCase()
  const rings = answerRings(answer)
  if (!code || !rings.length) return null
  return { code, name: answer.name || answer.address?.country || code, rings, box: boxOf(rings) }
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
        const country = countryFromNominatim(await askNominatim(p, `zoom=3&polygon_threshold=${THRESHOLD}`))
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
