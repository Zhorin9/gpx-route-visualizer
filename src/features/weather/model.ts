import type { GpxPoint } from '../../types'
import type { IconId } from '../../components/place/icons'

export const WEATHER_KIND = 'weather'

export type WeatherVariant = 'chip' | 'card' | 'note'
// Wind relative to the direction of travel: from the front, the side, or the back.
export type WindRel = 'head' | 'side' | 'tail'
export type WeatherGroup = 'clear' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm'

// A hand-typed value wins over the fetched one; null means "use the fetched value".
export interface WeatherOverrides {
  tempC: number | null
  windKmh: number | null
  precipMm: number | null
  windRel: WindRel | null
  group: WeatherGroup | null
}

// What the sticker says. The wind's side relative to the ride is its own switch and off by default.
export interface WeatherShow {
  temp: boolean
  wind: boolean
  precip: boolean
  // A word for the sky ("sunny", "rain") next to the icon.
  desc: boolean
  windDir: boolean
}

export interface WeatherSettings {
  shown: boolean
  variant: WeatherVariant
  show: WeatherShow
  overrides: WeatherOverrides
}

export const DEFAULT_WEATHER_OVERRIDES: WeatherOverrides = { tempC: null, windKmh: null, precipMm: null, windRel: null, group: null }

export const DEFAULT_WEATHER_SHOW: WeatherShow = { temp: true, wind: true, precip: true, desc: false, windDir: false }

export const DEFAULT_WEATHER: WeatherSettings = { shown: false, variant: 'chip', show: DEFAULT_WEATHER_SHOW, overrides: DEFAULT_WEATHER_OVERRIDES }

// A document saved before a switch existed has none for it: the default stands in.
export const weatherShow = (settings: Pick<WeatherSettings, 'show'>): WeatherShow => ({ ...DEFAULT_WEATHER_SHOW, ...settings.show })

// One hour of weather as any service gives it, already in the sticker's terms. `time` is epoch ms at the
// start of the hour (UTC); `windFrom` is the direction the wind blows from, in degrees. The service's own
// sky codes are turned into a group by its adapter, so nothing past it knows them.
export interface HourlyWeather {
  time: number
  tempC: number
  precipMm: number
  group: WeatherGroup
  windKmh: number
  gustKmh: number
  windFrom: number
}

// What is asked: the place and the trip's first to last timed moment.
export interface WeatherQuery {
  lat: number
  lon: number
  startMs: number
  endMs: number
}

// A weather service behind one call. Changing the service means writing another of these
// (see providers/openMeteo.ts) and pointing provider.ts at it.
export interface WeatherProvider {
  // Shown in the editor, e.g. "Open-Meteo".
  name: string
  fetchHours: (q: WeatherQuery) => Promise<HourlyWeather[]>
}

// Only ~1 km of the place leaves the browser, whatever the service.
export const roundCoord = (value: number) => Math.round(value * 100) / 100

export interface WeatherSummary {
  tempC: number
  windKmh: number
  gustKmh: number
  precipMm: number
  group: WeatherGroup
  windRel: WindRel | null
  hours: number
}

const HOUR_MS = 3_600_000
const EARTH_RADIUS_KM = 6371

export const floorHour = (ms: number) => Math.floor(ms / HOUR_MS) * HOUR_MS

export const GROUP_ICON: Record<WeatherGroup, IconId> = {
  clear: 'sun',
  cloud: 'cloud',
  fog: 'cloud',
  drizzle: 'drops',
  rain: 'rain',
  snow: 'snow',
  storm: 'storm',
}

// Used to pick the worst weather of the trip when its hours differ.
const SEVERITY: Record<WeatherGroup, number> = { clear: 0, cloud: 1, fog: 2, drizzle: 3, rain: 4, snow: 5, storm: 6 }

// Angle between the way the rider goes and the way the wind blows from, folded to 0..180.
export function angleBetween(heading: number, windFrom: number): number {
  const d = (((windFrom - heading) % 360) + 360) % 360
  return d > 180 ? 360 - d : d
}

// Wind from the front (up to 45°), from behind (135° and more), or from the side.
export function windRelative(heading: number, windFrom: number): WindRel {
  const angle = angleBetween(heading, windFrom)
  if (angle <= 45) return 'head'
  if (angle >= 135) return 'tail'
  return 'side'
}

function distanceKm(a: GpxPoint, b: GpxPoint): number {
  const toRad = Math.PI / 180
  const dLat = (b.lat - a.lat) * toRad
  const dLon = (b.lon - a.lon) * toRad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

function bearingRad(a: GpxPoint, b: GpxPoint): number {
  const toRad = Math.PI / 180
  const dLon = (b.lon - a.lon) * toRad
  const y = Math.sin(dLon) * Math.cos(b.lat * toRad)
  const x = Math.cos(a.lat * toRad) * Math.sin(b.lat * toRad) - Math.sin(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.cos(dLon)
  return Math.atan2(y, x)
}

// Direction of travel per clock hour: the distance-weighted sum of the legs ridden in that hour,
// in degrees clockwise from north. Hours with no movement have no entry.
export function hourlyHeadings(points: GpxPoint[]): Map<number, number> {
  const sums = new Map<number, { x: number; y: number }>()
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]
    const b = points[i + 1]
    if (a.time == null || b.time == null) continue
    const d = distanceKm(a, b)
    if (d === 0) continue
    const hour = floorHour(a.time)
    const bearing = bearingRad(a, b)
    const sum = sums.get(hour) ?? { x: 0, y: 0 }
    sum.x += Math.sin(bearing) * d
    sum.y += Math.cos(bearing) * d
    sums.set(hour, sum)
  }
  const headings = new Map<number, number>()
  for (const [hour, { x, y }] of sums) headings.set(hour, (((Math.atan2(x, y) * 180) / Math.PI) + 360) % 360)
  return headings
}

// The hours the track was recorded in. A multi-day route leaves out its nights, and a paused recording
// its breaks: only the hours spent on the route count toward its weather.
export function hoursOnTrack(hours: HourlyWeather[], points: GpxPoint[]): HourlyWeather[] {
  const recorded = new Set<number>()
  for (const p of points) if (p.time != null) recorded.add(floorHour(p.time))
  return hours.filter((h) => recorded.has(h.time))
}

// Averages and maxima over the trip's hours; wind relative to travel is the side most hours
// were ridden on (every hour counts once, so the time weighs it).
// What the sticker shows: each hand-typed value in place of the fetched one; null where there is neither.
export interface ShownWeather {
  tempC: number | null
  windKmh: number | null
  gustKmh: number | null
  precipMm: number | null
  group: WeatherGroup | null
  windRel: WindRel | null
}

export function applyOverrides(summary: WeatherSummary | null, o: WeatherOverrides): ShownWeather {
  return {
    tempC: o.tempC ?? summary?.tempC ?? null,
    windKmh: o.windKmh ?? summary?.windKmh ?? null,
    gustKmh: summary?.gustKmh ?? null,
    precipMm: o.precipMm ?? summary?.precipMm ?? null,
    group: o.group ?? summary?.group ?? null,
    windRel: o.windRel ?? summary?.windRel ?? null,
  }
}

export function summarize(hours: HourlyWeather[], headings: Map<number, number>): WeatherSummary | null {
  if (hours.length === 0) return null
  const tally: Record<WindRel, number> = { head: 0, side: 0, tail: 0 }
  let worst: WeatherGroup = 'clear'
  for (const h of hours) {
    const heading = headings.get(h.time)
    if (heading != null) tally[windRelative(heading, h.windFrom)] += 1
    if (SEVERITY[h.group] > SEVERITY[worst]) worst = h.group
  }
  const windRel = (['head', 'side', 'tail'] as const).reduce<WindRel | null>((best, rel) => {
    if (tally[rel] === 0) return best
    return best == null || tally[rel] > tally[best] ? rel : best
  }, null)
  return {
    tempC: hours.reduce((sum, h) => sum + h.tempC, 0) / hours.length,
    windKmh: Math.max(...hours.map((h) => h.windKmh)),
    gustKmh: Math.max(...hours.map((h) => h.gustKmh)),
    precipMm: hours.reduce((sum, h) => sum + h.precipMm, 0),
    group: worst,
    windRel,
    hours: hours.length,
  }
}
