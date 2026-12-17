import { inside, type LonLat } from '../map-sticker/countries'

export type { LonLat }

export interface Country {
  // ISO 3166 alpha-2, upper case (GE).
  code: string
  name: string
  // Outer rings only; a country's holes are other countries, found on their own.
  rings: LonLat[][]
  box: [number, number, number, number]
}

export interface Crossing {
  at: LonLat
  // The first point of the route past the border.
  index: number
  from: string
  to: string
}

export interface RouteCountries {
  // Kilometres of the route in each country, only those it really enters.
  visits: Map<string, number>
  crossings: Crossing[]
}

// A country counts once the route spends this long in it: GPS noise along a border road does not.
export const MIN_VISIT_KM = 1
const MAX_SAMPLES = 800

// A key for what the route is, for stores that keep one route's findings.
export const routeKey = (route: LonLat[]) => (route.length ? `${route.length}:${route[0].join(',')}:${route[route.length - 1].join(',')}` : '')

export function boxOf(rings: LonLat[][]): Country['box'] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const ring of rings) {
    for (const [x, y] of ring) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
  return [minX, minY, maxX, maxY]
}

export function inCountry(c: Country, p: LonLat): boolean {
  const [minX, minY, maxX, maxY] = c.box
  return p[0] >= minX && p[0] <= maxX && p[1] >= minY && p[1] <= maxY && c.rings.some((r) => inside(p, r))
}

export const countryAt = (countries: Country[], p: LonLat): Country | null => countries.find((c) => inCountry(c, p)) ?? null

export function haversineKm(a: LonLat, b: LonLat): number {
  const rad = Math.PI / 180
  const dLat = (b[1] - a[1]) * rad
  const dLon = (b[0] - a[0]) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}

interface Run {
  code: string | null
  from: number
  to: number
  km: number
}

// Which countries the route enters and where it crosses between them, ignoring short excursions.
export function routeCountries(route: LonLat[], countries: Country[]): RouteCountries {
  const visits = new Map<string, number>()
  if (route.length < 2 || !countries.length) return { visits, crossings: [] }
  const step = Math.max(1, Math.ceil(route.length / MAX_SAMPLES))
  const samples: number[] = []
  for (let i = 0; i < route.length; i += step) samples.push(i)
  if (samples[samples.length - 1] !== route.length - 1) samples.push(route.length - 1)

  const cumulative = new Float64Array(route.length)
  for (let i = 1; i < route.length; i++) cumulative[i] = cumulative[i - 1] + haversineKm(route[i - 1], route[i])

  let runs: Run[] = []
  for (const i of samples) {
    const code = countryAt(countries, route[i])?.code ?? null
    const last = runs[runs.length - 1]
    if (last && last.code === code) last.to = i
    else runs.push({ code, from: i, to: i, km: 0 })
  }
  // A run reaches to where the next begins, so the kilometres add up to the route's.
  runs.forEach((r, k) => (r.km = cumulative[runs[k + 1]?.from ?? r.to] - cumulative[r.from]))

  // Sea and unknown ground belong to the country before them (a ferry does not cross a border twice).
  runs = mergeRuns(runs, (r) => r.code === null)
  // Short excursions belong to the country around them, the shortest first.
  for (;;) {
    const short = runs.filter((r) => runs.length > 1 && r.km < MIN_VISIT_KM)
    if (!short.length) break
    const shortest = short.reduce((a, b) => (b.km < a.km ? b : a))
    runs = mergeRuns(runs, (r) => r === shortest)
  }

  for (const r of runs) if (r.code) visits.set(r.code, (visits.get(r.code) ?? 0) + r.km)
  const crossings: Crossing[] = []
  for (let k = 1; k < runs.length; k++) {
    const a = runs[k - 1]
    const b = runs[k]
    if (!a.code || !b.code || a.code === b.code) continue
    const to = countries.find((c) => c.code === b.code)
    if (!to) continue
    const index = firstInside(route, to, a.to, b.from)
    const p = route[index - 1]
    const q = route[index]
    crossings.push({ at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], index, from: a.code, to: b.code })
  }
  return { visits, crossings }
}

// Folds the chosen runs into a neighbour (the one before, or after for the first), then joins equal neighbours.
function mergeRuns(runs: Run[], fold: (r: Run) => boolean): Run[] {
  const out: Run[] = []
  runs.forEach((r, k) => {
    if (fold(r)) {
      const into = out[out.length - 1] ?? runs.slice(k + 1).find((n) => !fold(n))
      if (into) {
        r = { ...r, code: into.code }
      }
    }
    const last = out[out.length - 1]
    if (last && last.code === r.code) {
      last.to = r.to
      last.km += r.km
    } else out.push({ ...r })
  })
  return out
}

// The route goes from outside `to` at `from` to inside it at `until`; the first point inside, by halving.
function firstInside(route: LonLat[], to: Country, from: number, until: number): number {
  let lo = from
  let hi = until
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (inCountry(to, route[mid])) hi = mid
    else lo = mid
  }
  return Math.max(1, hi)
}
