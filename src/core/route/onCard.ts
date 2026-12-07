import { applyTransform } from '../../utils/geometry'
import type { RouteTransform } from '../../types'

const SAMPLES = 400

// Share of the drawn stretch (the trimmed range) that lies on the card; the card is the whole ribbon in a panorama.
export function shareOnCard(flat: ArrayLike<number>, from: number, to: number, transform: RouteTransform, w: number, h: number): number {
  const last = Math.min(to, Math.floor(flat.length / 2) - 1)
  const first = Math.max(0, from)
  if (last < first) return 1
  const step = Math.max(1, Math.floor((last - first + 1) / SAMPLES))
  let inside = 0
  let seen = 0
  for (let i = first; i <= last; i += step) {
    const p = applyTransform({ x: flat[i * 2], y: flat[i * 2 + 1] }, transform)
    if (p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h) inside++
    seen++
  }
  return inside / seen
}
