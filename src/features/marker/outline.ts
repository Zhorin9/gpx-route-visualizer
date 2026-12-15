import { getStroke } from 'perfect-freehand'
import { penInk, strokeOptions, type MarkerStroke } from './model'

export interface Outline {
  path: Path2D
  box: { x: number; y: number; w: number; h: number }
}

type Shape = Pick<MarkerStroke, 'pen' | 'size' | 'pressure' | 'points'>

// The polygon round a stroke, from its saved points only: the preview, an exported file and a reopened
// project draw the same shape.
export function outlinePoints(stroke: Shape, font: string | null): number[][] {
  return getStroke(stroke.points, strokeOptions(stroke, font))
}

function toOutline(points: number[][]): Outline | null {
  if (points.length < 2) return null
  const path = new Path2D()
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  path.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]
    const [bx, by] = points[i]
    path.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2)
  }
  for (const [x, y] of points) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  path.closePath()
  return { path, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } }
}

// The outline is worked out once per stroke and font: a stroke is replaced, never changed, when edited or moved.
const cache = new WeakMap<object, { font: string | null; outline: Outline | null }>()

export function strokeOutline(stroke: Shape, font: string | null): Outline | null {
  const hit = cache.get(stroke)
  if (hit && hit.font === font) return hit.outline
  const outline = toOutline(outlinePoints(stroke, font))
  cache.set(stroke, { font, outline })
  return outline
}

// Paper grain for the crayon: the same pseudo-random pattern every time (a fixed seed), so a file matches the preview.
let grain: HTMLCanvasElement | null = null
const GRAIN_SIZE = 128

function grainCanvas(): HTMLCanvasElement {
  if (grain) return grain
  grain = document.createElement('canvas')
  grain.width = GRAIN_SIZE
  grain.height = GRAIN_SIZE
  const g = grain.getContext('2d')
  if (!g) return grain
  const data = g.createImageData(GRAIN_SIZE, GRAIN_SIZE)
  let seed = 0x2f6b9a1d
  const random = () => {
    // mulberry32
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  for (let i = 3; i < data.data.length; i += 4) data.data[i] = random() < 0.7 ? 150 + random() * 105 : 0
  g.putImageData(data, 0, 0)
  return grain
}

// Largest side of the crayon's scratch canvas, in device pixels.
const MAX_SCRATCH = 4096

// Draws a stroke with the context's current transform; the caller restores the context.
export function paintStroke(ctx: CanvasRenderingContext2D, stroke: Shape & Pick<MarkerStroke, 'color'>, font: string | null, outline = strokeOutline(stroke, font)) {
  if (!outline) return
  const ink = penInk(stroke.pen, stroke.color)
  ctx.globalCompositeOperation = ink.composite
  ctx.globalAlpha *= ink.opacity
  if (!ink.grain) {
    ctx.fillStyle = stroke.color
    ctx.fill(outline.path)
    return
  }
  // The crayon: the stroke filled on a scratch canvas, then only where the grain lets it through.
  const { a, b } = ctx.getTransform()
  const box = outline.box
  const scale = Math.min(Math.hypot(a, b) || 1, MAX_SCRATCH / Math.max(box.w, box.h, 1))
  const scratch = document.createElement('canvas')
  scratch.width = Math.max(1, Math.ceil(box.w * scale))
  scratch.height = Math.max(1, Math.ceil(box.h * scale))
  const s = scratch.getContext('2d')
  if (!s) return
  s.scale(scale, scale)
  s.translate(-box.x, -box.y)
  s.fillStyle = stroke.color
  s.fill(outline.path)
  s.globalCompositeOperation = 'destination-in'
  const pattern = s.createPattern(grainCanvas(), 'repeat')
  if (pattern) {
    s.fillStyle = pattern
    s.fillRect(box.x, box.y, box.w, box.h)
  }
  ctx.drawImage(scratch, box.x, box.y, box.w, box.h)
}
