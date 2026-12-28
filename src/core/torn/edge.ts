import { clamp01, seededRandom } from '../../utils/math'
import type { Slide } from '../../types'
import { isTorn, tornSlots, type TornEdge } from './model'

const TABLE = (() => {
  const random = seededRandom(77)
  return Float32Array.from({ length: 65536 }, random)
})()

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const hash = (x: number, y: number) => TABLE[((x & 255) + ((y & 255) << 8)) & 65535]
const smooth = (t: number) => t * t * (3 - 2 * t)

function noise(x: number, y: number): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const a = smooth(x - i)
  return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), smooth(y - j))
}

// 0 to 1, with detail at `octaves` scales.
export function cloud(x: number, y: number, octaves: number): number {
  let sum = 0
  let part = 0.5
  for (let i = 0; i < octaves; i++) {
    sum += part * noise(x, y)
    x = x * 2.03 + 17
    y = y * 2.03 + 9
    part /= 2
  }
  return sum / (1 - 0.5 ** octaves)
}

// -0.5 to 0.5 along one line.
function wave(u: number, row: number): number {
  const i = Math.floor(u)
  return lerp(hash(i, row), hash(i + 1, row), smooth(u - i)) - 0.5
}

// Bends from `long` pixels down to `short`, each scale weaker than the one before.
function rough(u: number, row: number, amp: number, long: number, short = 2.5): number {
  let sum = 0
  for (let l = long, a = amp, i = 0; l > short; l /= 2, a *= 0.57, i++) sum += a * wave(u / l, row + i * 7)
  return sum
}

// Straight runs with corners between them, where the paper gave way in another direction. To be read with a growing u.
function kinks(len: number, seed: number, amp: number) {
  const random = seededRandom(seed)
  const points: [number, number][] = [[-80, 0]]
  for (let u = -80, v = 0; u < len + 80; ) {
    u += 45 + random() ** 2 * 330
    v = v * 0.55 + (random() - 0.5) * amp
    points.push([u, v])
  }
  let k = 0
  return (u: number) => {
    while (points[k + 1] && points[k + 1][0] < u) k++
    const a = points[k]
    const b = points[k + 1] ?? a
    return lerp(a[1], b[1], clamp01((u - a[0]) / (b[0] - a[0] || 1)))
  }
}

// Where the printed layer came off wider than the paper: the white grows on one side and drops on the other.
function wedges(len: number, seed: number, peak: number) {
  const random = seededRandom(seed)
  const list: { from: number; w: number; high: number; top: number }[] = []
  for (let u = -120; u < len + 120; ) {
    const w = 110 + random() * 380
    const big = random() < 0.55
    const high = big ? peak * (0.45 + random() * 0.55) : peak * 0.12 * random()
    list.push({ from: u, w, high, top: random() < 0.5 ? 0.14 + random() * 0.12 : 0.74 + random() * 0.14 })
    u += w * (0.8 + random() * 0.35)
  }
  return (u: number) => {
    let most = 0
    for (const { from, w, high, top } of list) {
      const t = (u - from) / w
      if (t > 0 && t < 1) most = Math.max(most, high * Math.sin(((t < top ? t / top : (1 - t) / (1 - top)) * Math.PI) / 2) ** 1.5)
    }
    return most
  }
}

// A tear laid out along its own line: u runs along it from the middle of the slide, n points away from the paper.
export interface EdgeShape {
  key: string
  seed: number
  // The far side of the line faces up, so the light comes from the other way.
  flip: boolean
  length: number
  u: Float32Array
  // The line without its corners, the edge of the picture, a step inside the white, and the edge of the paper.
  base: Float32Array
  inner: Float32Array
  step: Float32Array
  outer: Float32Array
  white: Float32Array
  // How far the paper stands off what is under it.
  lift: Float32Array
}

const POINT_STEP = 0.8
const KEPT = 24

const shapes = new Map<string, EdgeShape>()

export const edgeKey = (e: TornEdge, w: number) => `${e.seed}:${e.side}:${w}:${Math.round(e.peak * 100)}:${Math.round(e.wander * 100)}`

export function edgeShape(edge: TornEdge, w: number): EdgeShape {
  const key = edgeKey(edge, w)
  const known = shapes.get(key)
  if (known) return known
  const { seed, peak, wander } = edge
  // Long enough to reach past both sides at the steepest tilt.
  const length = w * 1.06 + 240
  const count = Math.ceil(length / POINT_STEP) + 1
  const row = () => new Float32Array(count)
  const shape: EdgeShape = { key, seed, flip: edge.side === 'below', length, u: row(), base: row(), inner: row(), step: row(), outer: row(), white: row(), lift: row() }
  const corner = kinks(w + 240, seed + 50, 34 * (wander / 95))
  const wedge = wedges(w + 240, seed + 80, peak)
  for (let i = 0; i < count; i++) {
    const local = (i / (count - 1) - 0.5) * length
    const u = local + w / 2 + 60
    const g = wedge(u)
    const main = rough(u, seed, wander, 620) + corner(u) - g * 0.62
    const white = Math.max(1.6, g * (1 + wave(u / 34, seed + 3) * 0.5) + rough(u, seed + 90, 9, 46) * Math.min(1, g / 12) + 2.2)
    shape.u[i] = local
    shape.base[i] = rough(u, seed, wander, 620, 150)
    shape.inner[i] = main + rough(u, seed + 30, 2.6, 9, 1)
    shape.step[i] = main + white * (0.52 + wave(u / 70, seed + 11) * 0.5) + rough(u, seed + 40, 3, 22, 1)
    shape.outer[i] = main + white + rough(u, seed + 60, 3.4, 14, 1)
    shape.white[i] = white
    shape.lift[i] = 0.35 + 1.3 * clamp01(wave(u / 260, seed + 17) + 0.5) ** 1.6
  }
  if (shapes.size >= KEPT) shapes.delete(shapes.keys().next().value!)
  shapes.set(key, shape)
  return shape
}

export const edgeAngle = (edge: TornEdge) => edge.tilt + (edge.side === 'below' ? 180 : 0)

const reaches = new Map<string, number>()

// How far the paper gets on the slide: its lowest point under the line, or its highest one over it.
export function edgeReach(edge: TornEdge, w: number): number {
  const key = `${edgeKey(edge, w)}:${edge.y}:${edge.tilt}`
  const known = reaches.get(key)
  if (known !== undefined) return known
  const shape = edgeShape(edge, w)
  const angle = (edgeAngle(edge) * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const pick = shape.flip ? Math.min : Math.max
  let reach = shape.flip ? Infinity : -Infinity
  for (let i = 0; i < shape.u.length; i++) {
    const x = w / 2 + shape.u[i] * cos - shape.outer[i] * sin
    if (x >= 0 && x <= w) reach = pick(reach, edge.y + shape.u[i] * sin + shape.outer[i] * cos)
  }
  if (reaches.size > 200) reaches.clear()
  reaches.set(key, reach)
  return reach
}

// From where to where the paper leaves the slide open for the route; null when it doesn't.
export function tornOpening(slide: Slide, w: number, h: number): { top: number; bottom: number } | null {
  if (!isTorn(slide.layoutKey) || slide.layoutKey === 't3') return null
  const [{ edges }] = tornSlots(slide.layoutKey, 'torn' in slide ? slide.torn : undefined, w, h)
  const lower = edges.find((e) => e.side === 'below')
  return { top: edgeReach(edges.find((e) => e.side === 'above')!, w), bottom: lower ? edgeReach(lower, w) : h }
}
