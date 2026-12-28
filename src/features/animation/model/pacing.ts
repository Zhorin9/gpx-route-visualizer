import type { TKey } from '../../../i18n'
import { posAtDistance } from '../../../utils/geometry'
import { MOVING_MIN_KMH } from '../../../utils/gpx'
import { memoOne } from '../../../utils/memo'
import type { GpxTrack, RouteRange } from '../../../types'
import type { PacingId } from '../types'
import { scheduleHead, type ScheduleStep } from './schedule'
import { easeInOut } from './timeline'

export interface PacingContext {
  track: GpxTrack
  cumKm: Float64Array
  range: RouteRange
  // Starts of days after the first: the night between two days takes no time.
  breaks: readonly number[]
  // A planned trip is drawn leg by leg with rests at the stops (model/schedule.ts).
  schedule?: ScheduleStep[] | null
}

export interface PacingStrategy {
  id: PacingId
  label: TKey
  headAt: (progress: number, ctx: PacingContext) => number
  // Why the strategy falls back to even pacing for this track, if it does.
  unavailable?: (track: GpxTrack) => TKey | null
}

const byDistance = (p: number, { cumKm, range }: PacingContext) =>
  posAtDistance(cumKm, range.start, range.end, cumKm[range.start] + (cumKm[range.end] - cumKm[range.start]) * p)

export const constantPacing: PacingStrategy = {
  id: 'constant',
  label: 'animation.pacing.constant',
  headAt: byDistance,
}

export const easedPacing: PacingStrategy = {
  id: 'eased',
  label: 'animation.pacing.eased',
  headAt: (p, ctx) => byDistance(easeInOut(p), ctx),
}

// Stops and nights add nothing.
const movingClock = memoOne((track: GpxTrack, cumKm: Float64Array, range: RouteRange, breaks: readonly number[]): Float64Array | null => {
  const n = range.end - range.start + 1
  const clock = new Float64Array(n)
  const skip = new Set(breaks)
  for (let i = range.start + 1; i <= range.end; i++) {
    const k = i - range.start
    clock[k] = clock[k - 1]
    const a = track.points[i - 1].time
    const b = track.points[i].time
    if (a == null || b == null || skip.has(i)) continue
    const dt = b - a
    if (dt > 0 && (cumKm[i] - cumKm[i - 1]) / (dt / 3_600_000) >= MOVING_MIN_KMH) clock[k] += dt
  }
  return clock[n - 1] > 0 ? clock : null
})

const hasTime = (track: GpxTrack) => track.points.some((p) => p.time != null)

// As fast as the ride itself: quick descents fly by, climbs take their time.
export const speedPacing: PacingStrategy = {
  id: 'bySpeed',
  label: 'animation.pacing.bySpeed',
  unavailable: (track) => (hasTime(track) ? null : 'animation.pacing.noTime'),
  headAt: (p, ctx) => {
    const clock = movingClock(ctx.track, ctx.cumKm, ctx.range, ctx.breaks)
    if (!clock) return byDistance(p, ctx)
    return ctx.range.start + posAtDistance(clock, 0, clock.length - 1, clock[clock.length - 1] * p)
  },
}

export const PACINGS: readonly PacingStrategy[] = [constantPacing, easedPacing, speedPacing]

export function pacingFor(id: PacingId): PacingStrategy {
  return PACINGS.find((s) => s.id === id) ?? easedPacing
}

const SOFT_END = 0.12

// At one speed but for the first and the last moments.
export function steady(p: number): number {
  const speed = 1 / (1 - SOFT_END)
  if (p < SOFT_END) return (speed * p * p) / (2 * SOFT_END)
  if (p > 1 - SOFT_END) return 1 - (speed * (1 - p) ** 2) / (2 * SOFT_END)
  return speed * (p - SOFT_END / 2)
}

const SHAPES: Partial<Record<Pace, (f: number) => number>> = { eased: easeInOut, steady }

// A planned trip over its whole length follows its legs' own times and rests; anything else, the pacing alone.
export type Pace = PacingId | 'steady'

export function headFor(id: Pace, progress: number, ctx: PacingContext): number {
  const shape = SHAPES[id]
  const whole = ctx.range.start === 0 && ctx.range.end === ctx.track.points.length - 1
  if (ctx.schedule && whole) return scheduleHead(ctx.schedule, progress, ctx.cumKm, shape ?? ((f) => f))
  return id === 'steady' ? byDistance(steady(progress), ctx) : pacingFor(id).headAt(progress, ctx)
}
