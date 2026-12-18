import { applyTransform, nearestPointOnPolyline, rotate, type NearestHit, type Point2D } from '../../utils/geometry'
import type { RouteTransform } from '../../types'

export interface TrackRange {
  start: number
  end: number
}

// The route group's own coordinates of a point given in its parent's: applyTransform undone.
export function invertTransform(p: Point2D, t: RouteTransform): Point2D {
  const r = rotate(p.x - t.x, p.y - t.y, -t.rotation)
  return { x: r.x / (t.scaleX || 1), y: r.y / (t.scaleY || 1) }
}

interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

// Drag-over asks this for every frame of the drag; the route itself changes far less often.
const boundsCache = new WeakMap<object, Map<string, Bounds>>()

function rangeBounds(projected: ArrayLike<number>, range: TrackRange): Bounds {
  const key = `${range.start}:${range.end}`
  let byRange = boundsCache.get(projected as object)
  const cached = byRange?.get(key)
  if (cached) return cached
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (let i = Math.max(0, range.start); i <= range.end && i * 2 + 1 < projected.length; i++) {
    const x = projected[i * 2]
    const y = projected[i * 2 + 1]
    if (x < b.minX) b.minX = x
    if (x > b.maxX) b.maxX = x
    if (y < b.minY) b.minY = y
    if (y > b.maxY) b.maxY = y
  }
  if (!byRange) boundsCache.set(projected as object, (byRange = new Map()))
  byRange.set(key, b)
  return b
}

// The point of the visible route nearest to a point of the route's parent, if it lies within
// radius (in parent pixels); the hit's x/y are in the parent's coordinates too.
export function routeHitAt(at: Point2D, projected: ArrayLike<number>, transform: RouteTransform, range: TrackRange, radius: number): NearestHit | null {
  if (projected.length < 4 || range.end <= range.start) return null
  const local = invertTransform(at, transform)
  const scale = Math.min(Math.abs(transform.scaleX), Math.abs(transform.scaleY)) || 1
  const slack = radius / scale
  // Most of a drag is far from the route: the bounding box settles it without walking the track.
  const b = rangeBounds(projected, range)
  if (local.x < b.minX - slack || local.x > b.maxX + slack || local.y < b.minY - slack || local.y > b.maxY + slack) return null
  const hit = nearestPointOnPolyline(projected, local.x, local.y, range.start, range.end)
  if (!hit) return null
  const onStage = applyTransform(hit, transform)
  if ((onStage.x - at.x) ** 2 + (onStage.y - at.y) ** 2 > radius * radius) return null
  return { ...onStage, pos: hit.pos }
}
