import type { LatLon } from '../../../utils/gpx'
import { mercatorX, mercatorY } from '../../../utils/gpx'
import { mix } from './noise'

const EQUATOR_M = 40_075_016.686
// Of the route's longer side, on every side.
const MARGIN = 0.14
const MIN_ASPECT = 0.68
const MIN_AREA = 0.85
const SHEET = { area: 1.4, aspect: 1.2 }
// Closer than this the heights are only a few dots.
const MIN_SIDE_M = 2400
const LINE_STEP = 0.004
const MAX_LINE = 6000

// The piece of the world that is modelled. In the model its centre is 0,0 and its longer side runs from -1 to 1;
// x grows eastwards, z southwards.
export interface Block {
  // Web Mercator, 0–1 over the world; past the date line it goes on beyond 0 or 1.
  cx: number
  cy: number
  unit: number
  hx: number
  hz: number
  metresPerUnit: number
}

export interface FittedRoute {
  block: Block
  // x, z, x, z… at even steps along the ride.
  line: Float32Array
}

export const toModel = (b: Block, mx: number, my: number): [number, number] => [(mx - b.cx) / b.unit, (my - b.cy) / b.unit]

export function toWorld(b: Block, x: number, z: number): LatLon {
  const turn = b.cx + x * b.unit
  return { lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * (b.cy + z * b.unit)))) * 180) / Math.PI, lon: (turn - Math.floor(turn)) * 360 - 180 }
}

// `area` is how long the block's sides are next to the usual ones. `sheet`: a larger, upright one, as a map lies on a table.
export function fitRoute(points: readonly LatLon[], area = 1, sheet = false): FittedRoute {
  let turn = 0
  let last = NaN
  const at = points.map((p) => {
    const x = mercatorX(p.lon)
    if (x - last > 0.5) turn--
    else if (x - last < -0.5) turn++
    last = x
    return [x + turn, mercatorY(p.lat)] as const
  })
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of at) {
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  const cx = (x0 + x1) / 2
  const cy = (y0 + y1) / 2
  const world = EQUATOR_M / Math.cosh(Math.PI * (1 - 2 * cy))
  const long = Math.max(Math.max(x1 - x0, y1 - y0) * (1 + 2 * MARGIN), MIN_SIDE_M / world)
  const pad = long * (MARGIN / (1 + 2 * MARGIN))
  const wide = x1 - x0 >= y1 - y0
  const usualW = wide ? long : Math.max(x1 - x0 + 2 * pad, long * MIN_ASPECT)
  const usualH = wide ? Math.max(y1 - y0 + 2 * pad, long * (sheet ? SHEET.aspect : MIN_ASPECT)) : long
  // Never past the ends of the map, nor closer than the ride itself.
  const room = Math.max(1, Math.min(1 / usualW, (2 * Math.min(cy, 1 - cy)) / usualH))
  const k = Math.min(room, Math.max(MIN_AREA, area) * (sheet ? SHEET.area : 1))
  const [w, h] = [usualW * k, usualH * k]
  const unit = Math.max(w, h) / 2
  const block: Block = { cx, cy, unit, hx: w / 2 / unit, hz: h / 2 / unit, metresPerUnit: unit * world }
  return { block, line: evenly(at.map(([x, y]) => toModel(block, x, y))) }
}

function evenly(points: [number, number][]): Float32Array {
  const cum = [0]
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const total = cum[cum.length - 1]
  const steps = Math.min(MAX_LINE, Math.max(1, Math.ceil(total / LINE_STEP)))
  const line = new Float32Array((steps + 1) * 2)
  let k = 1
  for (let i = 0; i <= steps; i++) {
    const d = (total * i) / steps
    while (k < points.length - 1 && cum[k] < d) k++
    const t = cum[k] > cum[k - 1] ? Math.min(1, (d - cum[k - 1]) / (cum[k] - cum[k - 1])) : 0
    line[i * 2] = mix(points[k - 1][0], points[k][0], t)
    line[i * 2 + 1] = mix(points[k - 1][1], points[k][1], t)
  }
  return line
}

// How much to raise the land so that both low hills and high mountains read well on a block.
export function heightScale(rangeM: number, metresPerUnit: number): number {
  const natural = rangeM / metresPerUnit
  if (natural <= 0) return 1
  return Math.min(8, Math.max(1, (0.15 + 0.65 * natural) / natural))
}
