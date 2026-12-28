import { mixHex } from '../../utils/color'
import { newCanvas } from '../../utils/image'

export interface Affine {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
}

// One stitch is painted once per colour, thickness and length, then laid as a picture: an embroidery takes thousands.
interface Sprite {
  canvas: HTMLCanvasElement
  // Pixels per frame pixel, and what stands around the stitch.
  scale: number
  pad: number
  length: number
}

const SHADE = 'rgba(40,24,8,.38)'
const TONES = 4
const MAX_SPRITES = 900
const sprites = new Map<string, Sprite>()

function kept(key: string, width: number, height: number, sprite: Omit<Sprite, 'canvas'>, paint: (ctx: CanvasRenderingContext2D) => void): Sprite {
  const known = sprites.get(key)
  if (known) return known
  const { canvas, ctx } = newCanvas(Math.max(1, Math.ceil(width * sprite.scale)), Math.max(1, Math.ceil(height * sprite.scale)))
  if (ctx) {
    ctx.scale(sprite.scale, sprite.scale)
    paint(ctx)
  }
  if (sprites.size >= MAX_SPRITES) sprites.clear()
  const made = { ...sprite, canvas }
  sprites.set(key, made)
  return made
}

// A strand lying from (0, 0) to (length, 0): its body, the twist of the thread and a gleam on the upper side.
function strand(ctx: CanvasRenderingContext2D, length: number, w: number, color: string) {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(length * 0.12, -w * 0.64, length * 0.88, -w * 0.64, length, 0)
  ctx.bezierCurveTo(length * 0.88, w * 0.64, length * 0.12, w * 0.64, 0, 0)
  ctx.fillStyle = color
  ctx.fill()
  ctx.clip()
  // On a stitch a few pixels thick the twist would only grey the thread.
  ctx.globalAlpha = Math.min(1, w / 5)
  ctx.lineWidth = Math.max(0.6, w * 0.13)
  ctx.strokeStyle = mixHex(color, '#000000', 0.24)
  ctx.beginPath()
  for (let t = -w; t < length + w; t += w * 0.55) {
    ctx.moveTo(t, w * 0.6)
    ctx.lineTo(t + w * 0.8, -w * 0.6)
  }
  ctx.stroke()
  ctx.lineCap = 'round'
  ctx.globalAlpha = 0.7
  ctx.lineWidth = w * 0.17
  ctx.strokeStyle = mixHex(color, '#ffffff', 0.5)
  ctx.beginPath()
  ctx.moveTo(length * 0.18, -w * 0.2)
  ctx.lineTo(length * 0.82, -w * 0.2)
  ctx.stroke()
  ctx.restore()
}

const toned = (color: string, tone: number) => mixHex(color, tone % 2 ? '#ffffff' : '#000000', [0.1, 0.09, 0.03, 0.02][tone % TONES])
// Thicknesses in quarter pixels: a camera drawing near then reuses most of them.
const steps = (px: number) => Math.max(0.25, px < 8 ? Math.round(px * 4) / 4 : Math.round(px))

function lay(ctx: CanvasRenderingContext2D, m: Affine, ax: number, ay: number, ux: number, uy: number, stretch: number, s: Sprite, top: number) {
  const kx = stretch / s.scale
  const ky = 1 / s.scale
  const xx = ux * kx
  const xy = uy * kx
  const yx = -uy * ky
  const yy = ux * ky
  ctx.setTransform(m.a * xx + m.c * xy, m.b * xx + m.d * xy, m.a * yx + m.c * yy, m.b * yx + m.d * yy, m.a * ax + m.c * ay + m.e, m.b * ax + m.d * ay + m.f)
  ctx.drawImage(s.canvas, -s.pad * s.scale, -top * s.scale)
}

// `m` takes the stitch's coordinates to the canvas's pixels. It is left as the context's transform.
export function layStitch(ctx: CanvasRenderingContext2D, m: Affine, ax: number, ay: number, bx: number, by: number, w: number, color: string, tone: number, shaded = true) {
  const d = Math.hypot(bx - ax, by - ay)
  if (d < 0.5) return
  // Always sewn rightwards, so every shadow falls down.
  const back = bx < ax
  const ux = (back ? ax - bx : bx - ax) / d
  const uy = (back ? ay - by : by - ay) / d
  const px = Math.hypot(m.a, m.b)
  const thick = steps(w * px)
  const scale = thick / w
  const length = Math.max(1, Math.round((d / w) * 2)) * 0.5 * w
  const pad = w * 0.5
  const s = kept(`s|${shaded}|${color}|${tone % TONES}|${w}|${thick}|${length}`, length + pad * 2, w * 1.9, { scale, pad, length }, (c) => {
    c.translate(pad, w * 0.65)
    if (shaded) {
      c.fillStyle = SHADE
      c.beginPath()
      c.ellipse(length / 2 + w * 0.2, w * 0.42, length / 2 + w * 0.1, w * 0.6, 0, 0, Math.PI * 2)
      c.fill()
    }
    strand(c, length, w, toned(color, tone))
  })
  lay(ctx, m, back ? bx : ax, back ? by : ay, ux, uy, d / length, s, w * 0.65)
}

// One loop of a chain stitch: two strands that start together, part and are caught by the next loop.
export function layLoop(ctx: CanvasRenderingContext2D, m: Affine, ax: number, ay: number, bx: number, by: number, w: number, color: string, tone: number) {
  const d = Math.hypot(bx - ax, by - ay)
  if (d < 0.01) return
  const px = Math.hypot(m.a, m.b)
  const thick = steps(w * px)
  const scale = thick / w
  const length = w * CHAIN_STEP
  const reach = length + w * 0.75
  const pad = w
  const half = w * 1.3
  const s = kept(`l|${color}|${tone % TONES}|${w}|${thick}`, reach + pad * 2, half * 2, { scale, pad, length }, (c) => {
    c.translate(pad, half)
    c.fillStyle = mixHex(color, '#000000', 0.45)
    c.beginPath()
    c.ellipse(length * 0.55, 0, length * 0.5, w * 0.45, 0, 0, Math.PI * 2)
    c.fill()
    for (const side of [-1, 1]) {
      const [y0, y1] = [side * w * 0.5, side * w * 0.28]
      c.save()
      c.translate(0, y0)
      c.rotate(Math.atan2(y1 - y0, reach))
      strand(c, reach, w * 1.02, toned(color, tone))
      c.restore()
    }
  })
  lay(ctx, m, ax, ay, (bx - ax) / d, (by - ay) / d, d / length, s, half)
}

// A loop's length in widths of its strand.
export const CHAIN_STEP = 2
export const STITCH_TONES = TONES
