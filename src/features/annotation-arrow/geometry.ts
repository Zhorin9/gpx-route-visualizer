import type { ArrowNode } from '../../core/model/arrow'

// Konva points: [x, y, x, y, …]. `line` is the shaft; `head` holds one polyline per arm of the head.
export interface ArrowPath {
  line: number[]
  head: number[][]
}

const SAMPLE_STEP = 6 // px between samples of the shaft
const ARM_ANGLE = (28 * Math.PI) / 180

// A deterministic 0…1 value from the id, so the same arrow is drawn the same way everywhere (preview, PNG, video).
function phase(id: number, salt: number): number {
  let h = Math.imul(id + 1, 2654435761) ^ Math.imul(salt, 2246822519)
  h ^= h >>> 15
  h = Math.imul(h, 2246822519)
  return ((h >>> 0) % 100000) / 100000
}

// Sum of two sines in arc length (px), amplitude about 1.
function noise(s: number, p1: number, p2: number): number {
  return 0.6 * Math.sin((s * 2 * Math.PI) / 90 + p1 * 2 * Math.PI) + 0.4 * Math.sin((s * 2 * Math.PI) / 37 + p2 * 2 * Math.PI)
}

// Base curve at u ∈ [0, 1].
function curvePoint(node: ArrowNode, u: number): [number, number] {
  const { x1, y1, x2, y2 } = node
  const dx = x2 - x1
  const dy = y2 - y1
  const len = Math.hypot(dx, dy)
  const nx = len ? -dy / len : 0
  const ny = len ? dx / len : 0
  const mx = (x1 + x2) / 2
  const my = (y1 + y2) / 2
  if (node.shape === 's') {
    // Cubic with control points on opposite sides of the chord.
    const off = node.bend * len * 0.25
    const c1x = x1 + dx * 0.33 + nx * off
    const c1y = y1 + dy * 0.33 + ny * off
    const c2x = x1 + dx * 0.67 - nx * off
    const c2y = y1 + dy * 0.67 - ny * off
    const v = 1 - u
    return [
      v * v * v * x1 + 3 * v * v * u * c1x + 3 * v * u * u * c2x + u * u * u * x2,
      v * v * v * y1 + 3 * v * v * u * c1y + 3 * v * u * u * c2y + u * u * u * y2,
    ]
  }
  // Quadratic arc; 'straight' is the same arc with a tenth of the bend.
  const bend = node.shape === 'straight' ? node.bend * 0.1 : node.bend
  const cx = mx + nx * bend * len * 0.5
  const cy = my + ny * bend * len * 0.5
  const v = 1 - u
  return [v * v * x1 + 2 * v * u * cx + u * u * x2, v * v * y1 + 2 * v * u * cy + u * u * y2]
}

// Makes the shaft loop once around u = 0.5: a circle of radius 0.08 × length, traced over u ∈ [0.4, 0.6].
const LOOP_FROM = 0.4
const LOOP_TO = 0.6
const LOOP_RADIUS = 0.08

function shaftPoints(node: ArrowNode): number[] {
  const chord = Math.hypot(node.x2 - node.x1, node.y2 - node.y1)
  const n = Math.max(16, Math.ceil((chord * 1.15) / SAMPLE_STEP))
  const base: [number, number][] = []
  for (let i = 0; i <= n; i++) base.push(curvePoint(node, i / n))

  const pts: [number, number][] = base.slice()
  if (node.shape === 'loop') {
    const r = LOOP_RADIUS * chord
    for (let i = 0; i <= n; i++) {
      const u = i / n
      if (u <= LOOP_FROM || u >= LOOP_TO) continue
      const a = base[Math.max(0, i - 1)]
      const b = base[Math.min(n, i + 1)]
      const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const tx = (b[0] - a[0]) / tl
      const ty = (b[1] - a[1]) / tl
      const th = (2 * Math.PI * (u - LOOP_FROM)) / (LOOP_TO - LOOP_FROM)
      // Circle through the base point, centred on the normal side.
      const ox = r * (Math.cos(th) - 1) * -ty + r * Math.sin(th) * tx
      const oy = r * (Math.cos(th) - 1) * tx + r * Math.sin(th) * ty
      pts[i] = [base[i][0] + ox, base[i][1] + oy]
    }
  }

  // Hand-drawn jitter along the normal; faded to zero at both ends so the head lands on the point.
  const p1 = phase(node.id, 1)
  const p2 = phase(node.id, 2)
  const amp = node.wobble * node.width * 0.6
  let s = 0
  const out: number[] = []
  for (let i = 0; i <= n; i++) {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n, i + 1)]
    if (i > 0) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    const tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = -(b[1] - a[1]) / tl
    const ny = (b[0] - a[0]) / tl
    const u = i / n
    const taper = Math.max(0, Math.min(1, u / 0.08, (1 - u) / 0.08))
    const d = amp * noise(s, p1, p2) * taper
    out.push(pts[i][0] + nx * d, pts[i][1] + ny * d)
  }
  // Endpoints are exact.
  out[0] = node.x1
  out[1] = node.y1
  out[out.length - 2] = node.x2
  out[out.length - 1] = node.y2
  return out
}

// Arm of the head at (tipX, tipY), pointing back along the direction (ux, uy).
function arm(tipX: number, tipY: number, ux: number, uy: number, side: number, length: number): number[] {
  // Back along the shaft, rotated ±ARM_ANGLE. Arms differ slightly in length (1.0 / 0.85): drawn by hand.
  const a = ARM_ANGLE * side
  const bx = -ux * Math.cos(a) + uy * Math.sin(a)
  const by = -ux * Math.sin(a) - uy * Math.cos(a)
  const l = side > 0 ? length : length * 0.85
  return [tipX + bx * l, tipY + by * l, tipX, tipY]
}

export function arrowPath(node: ArrowNode): ArrowPath {
  const line = shaftPoints(node)
  const length = Math.max(14, node.width * 3.5)
  const head: number[][] = []
  const n = line.length / 2
  if (n >= 2 && node.head !== 'none') {
    // Direction at the end: from a point a few samples back.
    const k = Math.min(3, n - 1)
    const ex = line[(n - 1) * 2] - line[(n - 1 - k) * 2]
    const ey = line[(n - 1) * 2 + 1] - line[(n - 1 - k) * 2 + 1]
    const el = Math.hypot(ex, ey) || 1
    head.push(arm(node.x2, node.y2, ex / el, ey / el, 1, length), arm(node.x2, node.y2, ex / el, ey / el, -1, length))
    if (node.head === 'both') {
      const sx = line[0] - line[k * 2]
      const sy = line[1] - line[k * 2 + 1]
      const sl = Math.hypot(sx, sy) || 1
      head.push(arm(node.x1, node.y1, sx / sl, sy / sl, 1, length), arm(node.x1, node.y1, sx / sl, sy / sl, -1, length))
    }
  }
  return { line, head }
}

const CAPTION_GAP = 12

// From a caption box towards a point (the middle of its slide): starts just off the caption's side nearer the
// point, at mid height, and runs at most maxLength.
export function arrowFromCaption(box: { x: number; y: number; width: number; height: number }, to: { x: number; y: number }, maxLength: number) {
  const left = box.x
  const right = box.x + box.width
  const x1 = Math.abs(left - to.x) <= Math.abs(right - to.x) ? left - CAPTION_GAP : right + CAPTION_GAP
  const y1 = box.y + box.height / 2
  const dx = to.x - x1
  const dy = to.y - y1
  const dist = Math.hypot(dx, dy) || 1
  const len = Math.min(maxLength, dist)
  return { x1, y1, x2: x1 + (dx / dist) * len, y2: y1 + (dy / dist) * len }
}

// Where the bend handle sits: on the chord's middle, pushed along the normal by the bend.
// Exact for an arc; for an S or a loop it marks the same side and strength, not the exact curve.
export function bendHandle(node: ArrowNode): [number, number] {
  const dx = node.x2 - node.x1
  const dy = node.y2 - node.y1
  const len = Math.hypot(dx, dy) || 1
  const factor = node.shape === 'straight' ? 0.1 : 1
  const off = node.bend * factor * len * 0.25
  return [(node.x1 + node.x2) / 2 - (dy / len) * off, (node.y1 + node.y2) / 2 + (dx / len) * off]
}

// The bend that puts the handle at (x, y): the inverse of bendHandle, clamped to −1…1.
export function bendFromHandle(node: Pick<ArrowNode, 'x1' | 'y1' | 'x2' | 'y2' | 'shape'>, x: number, y: number): number {
  const dx = node.x2 - node.x1
  const dy = node.y2 - node.y1
  const len = Math.hypot(dx, dy) || 1
  const factor = node.shape === 'straight' ? 0.1 : 1
  const mx = (node.x1 + node.x2) / 2
  const my = (node.y1 + node.y2) / 2
  const along = ((x - mx) * -dy + (y - my) * dx) / len
  const bend = along / (factor * len * 0.25)
  return Math.max(-1, Math.min(1, Number.isFinite(bend) ? bend : 0))
}
