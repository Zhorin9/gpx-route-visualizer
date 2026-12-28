import { selectTrack } from '../../store/derived'
import { memoOne } from '../../utils/memo'
import type { AppState } from '../../store/types'
import type { GpxPoint, RouteRange } from '../../types'
import type { Route } from './pictures'

function keyOf(points: readonly GpxPoint[]): string {
  let a = 2166136261
  let b = 5381
  for (const { lat, lon } of points) {
    for (const v of [Math.round(lat * 1e6), Math.round(lon * 1e6)]) {
      a = Math.imul(a ^ v, 16777619)
      b = (Math.imul(b, 33) + v) | 0
    }
  }
  return `${points.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`
}

const cut = memoOne((points: GpxPoint[], from: number, to: number): Route => {
  const part = points.slice(from, to + 1)
  return { key: keyOf(part), points: part }
})

const inRange = (points: GpxPoint[], range: RouteRange) => cut(points, Math.floor(range.start), Math.ceil(range.end))

// The stretch the project shows, as the model takes it; null without a route.
export function selectModelRoute(s: AppState): Route | null {
  const points = selectTrack(s)?.points
  if (!points || points.length < 2) return null
  const route = inRange(points, s.range)
  return route.points.length < 2 ? null : route
}
