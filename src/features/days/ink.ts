import { clamp01, seededRandom } from '../../utils/math'
import { drawStampFrame, drawStampLetters, type StampPlan } from './stamps'

type Ctx = CanvasRenderingContext2D

// A stamp's canvas, in its own units; wide enough for the slanted corners of every shape.
const W = 400
const H = 320
// The wear is one picture for every stamp, each reading another part of it, so no size of the slide changes it.
const TILE = 1024
const PER_UNIT = 2

export function seedOfText(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

function valueNoise(seed: number, cells: number): (x: number, y: number) => number {
  const random = seededRandom(seed)
  const grid = Float32Array.from({ length: cells * cells }, random)
  const smooth = (t: number) => t * t * (3 - 2 * t)
  return (x, y) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const tx = smooth(x - xi)
    const ty = smooth(y - yi)
    const at = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)]
    const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * tx
    const low = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * tx
    return top + (low - top) * ty
  }
}

let worn: HTMLCanvasElement | null = null

// Opaque where the ink is gone: bare patches, and a fine grain all over.
function wearTile(): HTMLCanvasElement {
  if (worn) return worn
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = TILE
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(TILE, TILE)
  const octaves = [16, 34, 72].map((cells, i) => ({ cells, share: [0.52, 0.3, 0.18][i], at: valueNoise(11 + i, cells) }))
  const grain = valueNoise(5, 512)
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const patch = octaves.reduce((sum, o) => sum + o.share * o.at((x / TILE) * o.cells, (y / TILE) * o.cells), 0)
      const fine = grain(x / 2, y / 2)
      const gone = Math.max(clamp01((patch - 0.63) * 9), clamp01((fine - 0.86) * 4) * 0.7)
      image.data[(y * TILE + x) * 4 + 3] = Math.round(gone * 255)
    }
  ctx.putImageData(image, 0, 0)
  return (worn = canvas)
}

const inked = new Map<string, HTMLCanvasElement>()
const MOST = 60

// The stamp in ink, worn the same way each time for the same seed.
export function inkStamp(plan: StampPlan, color: string, seed: number, scale: number, version: number): HTMLCanvasElement {
  const res = Math.min(4, Math.max(1, Math.ceil(scale)))
  const key = JSON.stringify([plan, color, seed, res, version])
  const known = inked.get(key)
  if (known) return known
  const random = seededRandom(seed)
  const [sx, sy] = [random() * (TILE - W * PER_UNIT), random() * (TILE - H * PER_UNIT)]
  const layer = (draw: (ctx: Ctx) => void, wear: number) => {
    const canvas = document.createElement('canvas')
    canvas.width = W * res
    canvas.height = H * res
    const ctx = canvas.getContext('2d')!
    ctx.scale(res, res)
    ctx.translate(W / 2, H / 2)
    draw(ctx)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.globalAlpha = wear
    ctx.drawImage(wearTile(), sx, sy, W * PER_UNIT, H * PER_UNIT, -W / 2, -H / 2, W, H)
    return canvas
  }
  const canvas = layer((ctx) => drawStampFrame(ctx, plan, color), 1)
  const ctx = canvas.getContext('2d')!
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.drawImage(
    layer((c) => drawStampLetters(c, plan, color), 0.5),
    -W / 2,
    -H / 2,
    W,
    H,
  )
  if (inked.size >= MOST) inked.delete(inked.keys().next().value!)
  inked.set(key, canvas)
  return canvas
}

export function drawInked(ctx: Ctx, stamp: HTMLCanvasElement, x: number, y: number, angle: number, scale: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(scale, scale)
  ctx.drawImage(stamp, -W / 2, -H / 2, W, H)
  ctx.restore()
}
