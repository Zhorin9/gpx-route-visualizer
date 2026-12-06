import { roundCoord, type HourlyWeather, type WeatherGroup, type WeatherProvider, type WeatherQuery } from '../model'

const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive'
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const HOURLY = ['temperature_2m', 'precipitation', 'weather_code', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m'].join(',')
const DAY_MS = 86_400_000
// Days older than this are in the archive; newer ones come from the forecast endpoint, which keeps recent past days.
const ARCHIVE_AFTER_MS = 5 * DAY_MS
const TIMEOUT_MS = 8000

// WMO weather codes (Open-Meteo's `weather_code`) as ranges of the groups the sticker says. Codes the
// service doesn't send (4–44 and the gaps) read as cloud.
const WMO_GROUPS: readonly (readonly [from: number, to: number, group: WeatherGroup])[] = [
  [0, 1, 'clear'], // clear, mainly clear
  [2, 3, 'cloud'], // partly cloudy, overcast
  [45, 48, 'fog'], // fog, rime fog
  [51, 57, 'drizzle'], // drizzle, freezing drizzle
  [61, 67, 'rain'], // rain, freezing rain
  [71, 77, 'snow'], // snow, snow grains
  [80, 82, 'rain'], // rain showers
  [85, 86, 'snow'], // snow showers
  [95, 99, 'storm'], // thunderstorm, with hail
]

export const wmoGroup = (code: number): WeatherGroup => WMO_GROUPS.find(([from, to]) => code >= from && code <= to)?.[2] ?? 'cloud'
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function weatherUrl(q: WeatherQuery, nowMs: number): string {
  const base = q.endMs < nowMs - ARCHIVE_AFTER_MS ? ARCHIVE_URL : FORECAST_URL
  const params = new URLSearchParams({
    latitude: String(roundCoord(q.lat)),
    longitude: String(roundCoord(q.lon)),
    // A day either side, since the trip's local day can differ from its UTC one.
    start_date: isoDay(q.startMs - DAY_MS),
    end_date: isoDay(q.endMs + DAY_MS),
    hourly: HOURLY,
    timeformat: 'unixtime',
    timezone: 'GMT',
  })
  return `${base}?${params}`
}

type Column = number | null

interface HourlyResponse {
  hourly?: {
    time?: number[]
    temperature_2m?: Column[]
    precipitation?: Column[]
    weather_code?: Column[]
    wind_speed_10m?: Column[]
    wind_direction_10m?: Column[]
    wind_gusts_10m?: Column[]
  }
}

const num = (v: Column | undefined): v is number => typeof v === 'number'

// Hours without what the sticker says (temperature, sky, wind) are dropped, not guessed. A missing gust
// reads as the wind itself and missing rain as none, so one absent column doesn't empty the whole day.
export function parseHourly(json: HourlyResponse): HourlyWeather[] {
  const h = json.hourly
  if (!h?.time) return []
  const hours: HourlyWeather[] = []
  h.time.forEach((seconds, i) => {
    const tempC = h.temperature_2m?.[i]
    const code = h.weather_code?.[i]
    const windKmh = h.wind_speed_10m?.[i]
    const windFrom = h.wind_direction_10m?.[i]
    if (!num(tempC) || !num(code) || !num(windKmh) || !num(windFrom)) return
    const gust = h.wind_gusts_10m?.[i]
    const precip = h.precipitation?.[i]
    hours.push({ time: seconds * 1000, tempC, group: wmoGroup(code), windKmh, windFrom, gustKmh: num(gust) ? gust : windKmh, precipMm: num(precip) ? precip : 0 })
  })
  return hours
}

export async function fetchHourlyWeather(q: WeatherQuery, nowMs = Date.now()): Promise<HourlyWeather[]> {
  const res = await fetch(weatherUrl(q, nowMs), { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!res.ok) throw new Error(`Open-Meteo ${res.status}`)
  return parseHourly((await res.json()) as HourlyResponse)
}

// Free, no key; archive for older days, forecast (which keeps recent past days) for the last few.
export const openMeteo: WeatherProvider = { name: 'Open-Meteo', fetchHours: (q) => fetchHourlyWeather(q) }
