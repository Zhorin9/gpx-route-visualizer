import { windowMean } from '../../../core/data/smoothing'
import { clamp } from '../../../utils/math'
import type { RoutePart, RouteRange, TrackDay } from '../../../types'
import type { SeriesRoute } from '../../../utils/series'

export const SAMPLES = 181
export const MAX_BANDS = 8
// The whole route in one line, for the pictures that bend or cut it.
export const WHOLE_SAMPLES = 720
// A flatter route is measured against this many metres, so a flat day isn't drawn as a mountain range.
export const MIN_SPAN_M = 80
// How far each echo behind a single day is smoothed, in samples.
const ECHOES = [20, 14, 9, 4]
// As the route's own line is smoothed, in km.
const SMOOTH_KM = 0.15

export interface SceneryData {
  // Heights in metres, SAMPLES each, the farthest band first.
  bands: number[][]
  // The whole range in one line, WHOLE_SAMPLES heights, and where on it (0-1) each day starts.
  whole: number[]
  starts: number[]
  low: number
  // From the lowest to the highest point, never under MIN_SPAN_M.
  span: number
  // The route's highest point: its band and the fraction of the way along it.
  peak: { band: number; at: number }
  days: number
  // One day: the last band is the route, the others are its echoes.
  single: boolean
}

type Span = [number, number]

function daySpans(points: number, parts: RoutePart[], days: TrackDay[]): Span[] {
  const ground = parts.filter((p) => p.groundElevation !== false)
  if (parts.length > 1) return ground.map((p) => [p.startIdx, p.endIdx])
  if (parts.length && !ground.length) return []
  return days.length > 1 ? days.map((d) => [d.startIdx, d.endIdx]) : [[0, points - 1]]
}

// Neighbours joined into at most `max` groups of near equal size.
export function grouped<T>(items: T[], max: number): T[][] {
  const count = Math.min(items.length, max)
  return Array.from({ length: count }, (_, i) => items.slice(Math.round((i * items.length) / count), Math.round(((i + 1) * items.length) / count)))
}

export function soften(values: number[], radius: number): number[] {
  if (!radius) return values
  const kernel: number[] = []
  for (let j = -2 * radius; j <= 2 * radius; j++) kernel.push(Math.exp(-2 * (j / radius) ** 2))
  const total = kernel.reduce((a, b) => a + b, 0)
  const last = values.length - 1
  return values.map((_, i) => kernel.reduce((sum, k, j) => sum + k * values[clamp(i + j - 2 * radius, 0, last)], 0) / total)
}

// Evenly spaced along the road, not along the points; each sample is the mean of its own stretch.
function sample(route: SeriesRoute, spans: Span[], count = SAMPLES): number[] | null {
  const km: number[] = []
  const ele: number[] = []
  let before = 0
  for (const [start, end] of spans) {
    // From the file's own heights, each leg on its own: the route's smoothed line runs across the legs,
    // so a flight's zeros would pull the hills beside it down.
    const legKm: number[] = []
    const legEle: number[] = []
    for (let i = start; i <= end; i++) {
      const { ele: height, noEle } = route.points[i]
      if (noEle || !Number.isFinite(height)) continue
      legKm.push(route.cumKm[i] - route.cumKm[start])
      legEle.push(height)
    }
    // Projects saved before `noEle` hold zeros for missing heights, so a leg of nothing but zeros has none.
    if (legEle.every((height) => height === 0)) legEle.length = legKm.length = 0
    windowMean(legEle, legKm, SMOOTH_KM).forEach((height, i) => {
      km.push(before + legKm[i])
      ele.push(height)
    })
    before += route.cumKm[end] - route.cumKm[start]
  }
  const first = km[0]
  const total = km[km.length - 1] - first
  if (!(total > 0)) return null
  const mean = windowMean(ele, km, total / count / 2)
  let j = 0
  const out = Array.from({ length: count }, (_, i) => {
    const at = first + (i / (count - 1)) * total
    while (j < km.length - 2 && km[j + 1] < at) j++
    const step = km[j + 1] - km[j]
    return mean[j] + (mean[j + 1] - mean[j]) * (step > 0 ? clamp((at - km[j]) / step, 0, 1) : 0)
  })
  return soften(out, 1)
}

// null when there is nothing true to draw: no route, no heights, or only legs flown and sailed.
export function sceneryBands(route: SeriesRoute | null, parts: RoutePart[], days: TrackDay[], range: RouteRange): SceneryData | null {
  if (!route?.hasElevation) return null
  const from = Math.ceil(range.start)
  const to = Math.min(route.points.length - 1, Math.floor(range.end))
  const spans = daySpans(route.points.length, parts, days)
    .map(([a, b]): Span => [Math.max(a, from), Math.min(b, to)])
    .filter(([a, b]) => b > a && sample(route, [[a, b]]) !== null)
  const drawn = grouped(spans, MAX_BANDS).flatMap((group) => {
    const band = sample(route, group)
    return band ? [band] : []
  })
  if (!drawn.length) return null
  const single = drawn.length === 1
  const bands = single ? [...ECHOES.map((r) => soften(drawn[0], r)), drawn[0]] : drawn
  const whole = sample(route, spans, WHOLE_SAMPLES) ?? drawn[0]
  const kmOf = ([a, b]: Span) => route.cumKm[b] - route.cumKm[a]
  const total = spans.reduce((sum, s) => sum + kmOf(s), 0)
  let walked = 0
  const starts = spans.map((s) => (walked += kmOf(s)) - kmOf(s)).map((km) => km / total)
  let low = Math.min(...whole)
  let high = -Infinity
  let peak = { band: 0, at: 0 }
  bands.forEach((band, b) =>
    band.forEach((ele, i) => {
      if (ele < low) low = ele
      if (ele > high) {
        high = ele
        peak = { band: b, at: i / (SAMPLES - 1) }
      }
    }),
  )
  return { bands, whole, starts, low, span: Math.max(MIN_SPAN_M, Math.max(high, ...whole) - low), peak, days: spans.length, single }
}
