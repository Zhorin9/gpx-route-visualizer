import type { GpxPoint } from '../../../types'
import { mercatorX, mercatorY } from '../../../utils/gpx'

// South, west, north, east.
export type Bbox = [number, number, number, number]

const MARGIN = 0.15
// A wide route on a story (9:16) shows far more above and below it; a tall one in the 16:9 route
// area (left of the side column) more to its sides. The area covers both.
const STORY = 16 / 9
const LANDSCAPE = 1.4

export const toLat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI
export const toLon = (x: number) => x * 360 - 180

export function sketchBbox(points: GpxPoint[]): Bbox {
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (const p of points) {
    const x = mercatorX(p.lon)
    const y = mercatorY(p.lat)
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  const routeW = (x1 - x0 || 1e-5) * (1 + MARGIN * 2)
  const routeH = (y1 - y0 || 1e-5) * (1 + MARGIN * 2)
  const w = Math.max(routeW, routeH * LANDSCAPE)
  const h = Math.max(routeH, routeW * STORY)
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  return [toLat(cy + h / 2), toLon(cx - w / 2), toLat(cy - h / 2), toLon(cx + w / 2)]
}
