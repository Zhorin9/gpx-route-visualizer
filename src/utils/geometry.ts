import type { RouteTransform } from '../types'
import { clamp, clamp01 } from './math'

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

export interface Point2D {
  x: number
  y: number
}

// A circle around all the points, close to the smallest one: its centre walks towards whichever point lies farthest.
export function enclosingCircle(flat: ArrayLike<number>): { x: number; y: number; r: number } {
  let x = flat[0] ?? 0
  let y = flat[1] ?? 0
  const farthest = () => {
    let at = 0
    let most = 0
    for (let i = 0; i + 1 < flat.length; i += 2) {
      const d = (flat[i] - x) ** 2 + (flat[i + 1] - y) ** 2
      if (d > most) {
        most = d
        at = i
      }
    }
    return { at, d: Math.sqrt(most) }
  }
  for (let step = 2; step < 200; step++) {
    const { at } = farthest()
    x += (flat[at] - x) / step
    y += (flat[at + 1] - y) / step
  }
  return { x, y, r: farthest().d }
}

export interface NearestHit extends Point2D {
  // Fractional point index: segment start index + position along the segment.
  pos: number
}

export function nearestPointOnPolyline(
  flat: ArrayLike<number>,
  x: number,
  y: number,
  fromIdx = 0,
  toIdx = flat.length / 2 - 1,
): NearestHit | null {
  let best: NearestHit | null = null
  let bestDist = Infinity

  for (let i = fromIdx; i < toIdx; i++) {
    const x1 = flat[i * 2]
    const y1 = flat[i * 2 + 1]
    const dx = flat[i * 2 + 2] - x1
    const dy = flat[i * 2 + 3] - y1
    const lenSq = dx * dx + dy * dy
    const t = lenSq === 0 ? 0 : clamp01(((x - x1) * dx + (y - y1) * dy) / lenSq)
    const px = x1 + t * dx
    const py = y1 + t * dy
    const dist = (px - x) ** 2 + (py - y) ** 2
    if (dist < bestDist) {
      bestDist = dist
      best = { x: px, y: py, pos: i + t }
    }
  }

  return best
}

export interface SearchRange {
  start: number
  end: number
}

// The nearest point searched first around `around` (a fractional index), widening the window while
// the pointer is farther than `maxDist` from what it found: a dot dragged along a loop or an out-and-back
// stays on its own strand instead of jumping to one running beside it.
export function nearestPointNear(
  flat: ArrayLike<number>,
  x: number,
  y: number,
  around: number,
  maxDist: number,
  range: SearchRange,
  minWindow = 200,
): NearestHit | null {
  const from = Math.max(0, Math.floor(range.start))
  const to = Math.min(flat.length / 2 - 1, Math.ceil(range.end))
  if (to <= from) return null
  let half = Math.max(minWindow, Math.ceil((flat.length / 2) * 0.03))
  const maxDistSq = maxDist * maxDist
  for (;;) {
    const lo = Math.max(from, Math.floor(around) - half)
    const hi = Math.min(to, Math.ceil(around) + half)
    const hit = nearestPointOnPolyline(flat, x, y, lo, hi)
    const whole = lo === from && hi === to
    if (whole || (hit && (hit.x - x) ** 2 + (hit.y - y) ** 2 <= maxDistSq)) return hit && clampHit(hit, range)
    half *= 2
  }
}

function clampHit(hit: NearestHit, range: SearchRange): NearestHit {
  return hit.pos < range.start || hit.pos > range.end ? { ...hit, pos: Math.min(Math.max(hit.pos, range.start), range.end) } : hit
}

// The distance at a fractional index, interpolated between points.
export function distanceAt(cum: ArrayLike<number>, pos: number): number {
  const last = cum.length - 1
  if (last < 0) return 0
  const clamped = clamp(pos, 0, last)
  const i = Math.min(Math.floor(clamped), Math.max(0, last - 1))
  const t = clamped - i
  return i + 1 > last ? cum[i] : cum[i] + (cum[i + 1] - cum[i]) * t
}

export function pointAt(flat: ArrayLike<number>, pos: number): Point2D {
  const count = flat.length / 2
  const clamped = clamp(pos, 0, count - 1)
  const i = Math.min(Math.floor(clamped), count - 2)
  if (i < 0) return { x: flat[0] ?? 0, y: flat[1] ?? 0 }
  const t = clamped - i
  return {
    x: flat[i * 2] + (flat[i * 2 + 2] - flat[i * 2]) * t,
    y: flat[i * 2 + 1] + (flat[i * 2 + 3] - flat[i * 2 + 1]) * t,
  }
}

export interface IndexedLine {
  points: number[]
  // Track index of each kept vertex, so per-point data (speed, grade) can follow the line.
  positions: number[]
}

export function decimateIndexed(flat: ArrayLike<number>, fromIdx: number, toIdx: number, minDist = 1.5): IndexedLine {
  const points: number[] = []
  const positions: number[] = []
  if (toIdx < fromIdx) return { points, positions }
  const minDistSq = minDist * minDist
  let lastX = flat[fromIdx * 2]
  let lastY = flat[fromIdx * 2 + 1]
  points.push(lastX, lastY)
  positions.push(fromIdx)
  for (let i = fromIdx + 1; i < toIdx; i++) {
    const x = flat[i * 2]
    const y = flat[i * 2 + 1]
    if ((x - lastX) ** 2 + (y - lastY) ** 2 >= minDistSq) {
      points.push(x, y)
      positions.push(i)
      lastX = x
      lastY = y
    }
  }
  if (toIdx > fromIdx) {
    points.push(flat[toIdx * 2], flat[toIdx * 2 + 1])
    positions.push(toIdx)
  }
  return { points, positions }
}

export function posAtDistance(cum: ArrayLike<number>, fromIdx: number, toIdx: number, target: number): number {
  if (target <= cum[fromIdx]) return fromIdx
  if (target >= cum[toIdx]) return toIdx
  let lo = fromIdx
  let hi = toIdx
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (cum[mid] < target) lo = mid
    else hi = mid
  }
  const span = cum[hi] - cum[lo]
  return lo + (span > 0 ? (target - cum[lo]) / span : 0)
}

// Konva's Group order: translate, rotate, then scale.
export function applyTransform(p: Point2D, t: RouteTransform): Point2D {
  const r = rotate(p.x * t.scaleX, p.y * t.scaleY, t.rotation)
  return { x: t.x + r.x, y: t.y + r.y }
}

// From the route group's parent back into the route's own coordinates.
export function invertTransform(p: Point2D, t: RouteTransform): Point2D {
  const r = rotate(p.x - t.x, p.y - t.y, -t.rotation)
  return { x: r.x / (t.scaleX || 1), y: r.y / (t.scaleY || 1) }
}

export function rotate(x: number, y: number, deg: number): Point2D {
  const rad = (deg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}
