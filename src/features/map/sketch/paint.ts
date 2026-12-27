import { channels, mixHex, toneOf } from '../../../utils/color'
import { newCanvas } from '../../../utils/image'
import { seededRandom } from '../../../utils/math'
import { jitter, type Pt } from '../../../utils/pen'
import type { RouteTransform } from '../../../types'
import type { TreeKind } from '../../../core/model/map'
import { TREE_VARIANTS, type SketchScene } from './scatter'

export interface Inks {
  paper: string
  ink: string
  water: string
  green: string
}

type Ctx = CanvasRenderingContext2D

function path(ctx: Ctx, pts: Pt[], close = false) {
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  if (close) ctx.closePath()
}

function pen(ctx: Ctx, pts: Pt[], width: number, seed: number, amp: number, color: string, alpha = 1) {
  const main = jitter(pts, seed, amp, Math.max(1, width * 2))
  const r = seededRandom(seed + 9)
  ctx.strokeStyle = color
  ctx.globalAlpha = alpha
  for (let i = 0; i < main.length - 1; i += 5) {
    ctx.lineWidth = width * (0.7 + r() * 0.6)
    ctx.beginPath()
    path(ctx, main.slice(i, i + 6))
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

// Drawn once and stamped: the sketch is painted again at every step of a drag.
const sprites = new Map<string, HTMLCanvasElement>()
function sprite(key: string, w: number, h: number, scale: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const id = `${key}|${scale.toFixed(3)}`
  const known = sprites.get(id)
  if (known) return known
  const { canvas, ctx } = newCanvas(Math.max(1, Math.ceil(w * scale)), Math.max(1, Math.ceil(h * scale)))
  if (ctx) {
    ctx.scale(scale, scale)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    draw(ctx)
  }
  if (sprites.size > 600) sprites.clear()
  sprites.set(id, canvas)
  return canvas
}

// `size` is the mountain's height; its box is 2.2 × 1.3 of it with the summit's foot line at y = 1.15.
function mountain(seed: number, size: number, inks: Inks, scale: number) {
  const w = size * 2.2
  const h = size * 1.3
  return sprite(`m${seed}|${size.toFixed(1)}|${inks.paper}${inks.ink}`, w, h, scale, (ctx) => {
    const r = seededRandom(seed)
    const top: Pt = [w / 2 + (r() - 0.5) * size * 0.18, size * 0.12]
    const base = size * 1.18
    const left = size * (0.76 + r() * 0.24)
    const right = size * (0.76 + r() * 0.24)
    const side = (dir: number, reach: number): Pt[] =>
      ([[0, 0], [0.16, 0.24], [0.3, 0.34], [0.52, 0.66], [0.74, 0.8], [1, 1]] as Pt[]).map(([u, v], k) => [
        top[0] + dir * reach * (u + (k && k < 5 ? (r() - 0.5) * 0.1 : 0)),
        top[1] + (base - top[1]) * v,
      ])
    const west = side(-1, left)
    const east = side(1, right)
    const fade = ctx.createLinearGradient(0, top[1], 0, base)
    fade.addColorStop(0.6, inks.paper)
    fade.addColorStop(1, `${inks.paper}00`)
    ctx.beginPath()
    path(ctx, [...west.slice().reverse(), ...east.slice(1)], true)
    ctx.fillStyle = fade
    ctx.fill()
    const ridge = ([[0, 0], [0.1, 0.2], [-0.04, 0.42], [0.12, 0.64], [0.03, 0.9]] as Pt[]).map(([u, v]): Pt => [top[0] + u * size, top[1] + (base - top[1]) * v])
    ctx.beginPath()
    path(ctx, [...ridge, ...east.slice().reverse()], true)
    const dusk = ctx.createLinearGradient(0, top[1], 0, base)
    dusk.addColorStop(0.5, `${mixHex(inks.paper, '#8a5f38', 0.7)}55`)
    dusk.addColorStop(1, `${mixHex(inks.paper, '#8a5f38', 0.7)}00`)
    ctx.fillStyle = dusk
    ctx.fill()
    const line = Math.max(0.8, size * 0.036)
    pen(ctx, west, line, seed + 1, size * 0.012, inks.ink)
    pen(ctx, east, line * 1.25, seed + 2, size * 0.012, inks.ink)
    pen(ctx, ridge, line * 0.6, seed + 3, size * 0.01, inks.ink, 0.75)
    // Hatching down the shaded slope.
    const lines = 11
    for (let k = 1; k < lines; k++) {
      const t = k / lines
      const i = Math.min(4, Math.floor(t * 5))
      const f = t * 5 - i
      const a: Pt = [east[i][0] + (east[i + 1][0] - east[i][0]) * f, east[i][1] + (east[i + 1][1] - east[i][1]) * f]
      const len = size * (0.16 + 0.24 * (1 - Math.abs(t - 0.45))) * (0.8 + r() * 0.4)
      pen(ctx, [a, [a[0] - len * 0.55, Math.min(base, a[1] + len)]], line * 0.55, seed + 10 + k, size * 0.006, inks.ink, 0.8)
    }
  })
}

const TREE = 64

// A lumpy round crown on a short trunk, in the same box as a spruce; lighter and warmer than it.
function broadleaf(ctx: Ctx, variant: number, inks: Inks, dark: string) {
  const r = seededRandom(variant * 13 + 5)
  const x = TREE / 2
  const foot = TREE * 1.25
  const rx = TREE * (0.36 + r() * 0.07)
  const ry = TREE * (0.36 + r() * 0.08)
  const cy = TREE * 0.98 - ry
  const lumps = 6 + (variant % 3)
  const turn = r() * Math.PI * 2
  const crown: Pt[] = []
  for (let i = 0; i < lumps; i++) {
    const reach = 0.86 + r() * 0.14
    for (let j = 0; j < 5; j++) {
      const a = turn + ((i + j / 5) / lumps) * Math.PI * 2
      const bulge = reach * (1 + 0.16 * Math.sin((j / 5) * Math.PI))
      crown.push([x + Math.cos(a) * rx * bulge, cy + Math.sin(a) * ry * bulge])
    }
  }
  ctx.beginPath()
  path(ctx, crown, true)
  ctx.fillStyle = mixHex(inks.green, '#b5b23f', 0.5)
  ctx.globalAlpha = 0.6
  ctx.fill()
  ctx.globalAlpha = 1
  pen(ctx, [...crown, crown[0]], TREE * 0.075, variant + 60, TREE * 0.008, dark, 0.95)
  pen(ctx, [[x, cy + ry * 0.35], [x, foot]], TREE * 0.09, variant + 80, TREE * 0.01, dark, 0.95)
}

function tree(variant: number, size: number, inks: Inks, scale: number, leafy: boolean) {
  // One picture per variant at a fixed size, stamped smaller: sizes vary tree by tree.
  const k = (size * scale) / TREE
  // On light paper a deep leaf green; on dark, leaves take after the ink so they show.
  const dark = toneOf(inks.paper) === 'light' ? mixHex(inks.green, '#1f3320', 0.7) : mixHex(inks.green, inks.ink, 0.45)
  return sprite(`${leafy ? 'b' : 't'}${variant}|${inks.green}${inks.ink}`, TREE, TREE * 1.3, Math.max(0.5, Math.ceil(k * 4) / 4), (ctx) => {
    if (leafy) return broadleaf(ctx, variant, inks, dark)
    const x = TREE / 2
    const y = TREE * 1.03
    const s = TREE * 0.96
    const teeth: Pt[] = []
    for (let i = 0; i <= 7; i++) {
      const t = i / 7
      teeth.push([x + (i % 2 ? 1 : -1) * s * 0.38 * t, y - s * (1 - t)])
    }
    ctx.beginPath()
    path(ctx, [[x, y - s], [x + s * 0.42, y], [x - s * 0.42, y]], true)
    ctx.fillStyle = inks.green
    ctx.globalAlpha = 0.55
    ctx.fill()
    ctx.globalAlpha = 1
    pen(ctx, teeth, TREE * 0.085, variant + 3, TREE * 0.02, dark, 0.95)
    pen(ctx, [[x, y], [x, y + s * 0.24]], TREE * 0.09, variant + 40, TREE * 0.01, dark, 0.95)
  })
}

export function toFrame([x, y]: Pt, t: RouteTransform): Pt {
  const a = (t.rotation * Math.PI) / 180
  const u = x * t.scaleX
  const v = y * t.scaleY
  return [t.x + u * Math.cos(a) - v * Math.sin(a), t.y + u * Math.sin(a) + v * Math.cos(a)]
}

// Drawn pictures grow with the map, but slower than it, so a close camera keeps a forest a forest.
export const glyphZoom = (t: RouteTransform) => Math.min(2.2, Math.max(0.7, Math.sqrt(Math.abs(t.scaleX) || 1)))

interface Page {
  scale: number
  left: number
  // Whether a picture's frame box is on the canvas at all.
  visible: (x: number, y: number, r: number) => boolean
}

export function paintPeaks(ctx: Ctx, scene: SketchScene, t: RouteTransform, inks: Inks, page: Page) {
  const zoom = glyphZoom(t)
  for (const peak of scene.peaks) {
    const [x, y] = toFrame(peak.at, t)
    const size = peak.size * zoom
    if (!page.visible(x, y, size * 1.3)) continue
    ctx.drawImage(mountain(peak.seed, size, inks, page.scale), x - size * 1.1, y - size * 0.75, size * 2.2, size * 1.3)
  }
}

export function paintTrees(ctx: Ctx, scene: SketchScene, t: RouteTransform, inks: Inks, page: Page, skip: (x: number, y: number) => boolean, kind: TreeKind) {
  const zoom = glyphZoom(t)
  for (const one of scene.trees) {
    const [x, y] = toFrame(one.at, t)
    const size = one.size * zoom
    if (!page.visible(x, y, size) || skip(x, y)) continue
    const leafy = kind === 'broadleaf' || (kind === 'mixed' && one.leafy)
    ctx.drawImage(tree(one.variant % TREE_VARIANTS, size, inks, page.scale, leafy), x - size / 2, y - size, size, size * 1.3)
  }
}

// The watercolour of woods and high ground: soft, so painted once at a low resolution and stretched.
interface Wash {
  canvas: HTMLCanvasElement
  x: number
  y: number
  w: number
  h: number
}

const washes = new WeakMap<SketchScene, Map<string, { wood: Wash | null; tint: Wash | null }>>()

// Fades a wash out at its edges, so where the data ends shows no ruled line.
function feather(ctx: Ctx, w: number, h: number) {
  const reach = Math.min(w, h) * 0.12
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'destination-out'
  for (const [x0, y0, x1, y1] of [[0, 0, reach, 0], [w, 0, w - reach, 0], [0, 0, 0, reach], [0, h, 0, h - reach]]) {
    const fade = ctx.createLinearGradient(x0, y0, x1, y1)
    fade.addColorStop(0, '#000f')
    fade.addColorStop(1, '#0000')
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, w, h)
  }
  ctx.globalCompositeOperation = 'source-over'
}

function woodWash(scene: SketchScene, inks: Inks, short: number): Wash | null {
  if (!scene.wood.length) return null
  const low = 0.3
  const { x0, y0, x1, y1 } = scene.area
  const [cw, ch] = [Math.ceil((x1 - x0) * low), Math.ceil((y1 - y0) * low)]
  const hard = newCanvas(cw, ch)
  const { canvas, ctx } = newCanvas(cw, ch)
  if (!hard.ctx || !ctx) return null
  hard.ctx.setTransform(low, 0, 0, low, -x0 * low, -y0 * low)
  hard.ctx.fillStyle = inks.green
  // Nonzero: tiles overlap along their edges, clearings wind the other way.
  hard.ctx.beginPath()
  for (const rings of scene.wood) for (const ring of rings) path(hard.ctx, ring, true)
  hard.ctx.fill('nonzero')
  // The finished shape is blurred, not the path: a blurred fill of so many points takes seconds.
  ctx.filter = `blur(${short * 0.007 * low}px)`
  ctx.drawImage(hard.canvas, 0, 0)
  mottle(ctx, canvas, short * 0.03 * low)
  feather(ctx, cw, ch)
  return { canvas, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

function tintWash(scene: SketchScene, inks: Inks): Wash | null {
  if (!scene.tint) return null
  const { cols, rows, alpha, x0, y0, x1, y1 } = scene.tint
  const { canvas, ctx } = newCanvas(cols, rows)
  if (!ctx) return null
  const [r, g, b] = channels(mixHex(inks.paper, '#b07a3c', 0.75))
  const image = ctx.createImageData(cols, rows)
  for (let i = 0; i < alpha.length; i++) image.data.set([r, g, b, alpha[i] * 0.85], i * 4)
  ctx.putImageData(image, 0, 0)
  feather(ctx, cols, rows)
  return { canvas, x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

// Uneven patches, as water leaves them.
function mottle(ctx: Ctx, canvas: HTMLCanvasElement, cell: number) {
  const cols = Math.max(1, Math.ceil(canvas.width / cell))
  const rows = Math.max(1, Math.ceil(canvas.height / cell))
  const noise = newCanvas(cols, rows)
  if (!noise.ctx) return
  const random = seededRandom(71)
  const image = noise.ctx.createImageData(cols, rows)
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = random() * 0.45 * 255
  noise.ctx.putImageData(image, 0, 0)
  ctx.filter = 'none'
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'destination-out'
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(noise.canvas, 0, 0, canvas.width, canvas.height)
  ctx.globalCompositeOperation = 'source-over'
}

// In route space: the caller has set the view transform.
export function paintWash(ctx: Ctx, scene: SketchScene, inks: Inks, short: number, show: { wood: boolean; tint: boolean }) {
  let byInk = washes.get(scene)
  if (!byInk) washes.set(scene, (byInk = new Map()))
  const key = `${inks.paper}${inks.green}`
  let layers = byInk.get(key)
  if (!layers) byInk.set(key, (layers = { wood: woodWash(scene, inks, short), tint: tintWash(scene, inks) }))
  ctx.globalAlpha = 0.6
  for (const l of [show.wood && layers.wood, show.tint && layers.tint]) if (l) ctx.drawImage(l.canvas, l.x, l.y, l.w, l.h)
  ctx.globalAlpha = 1
}

// Lakes and streams, in route space; `unit` takes the view's zoom out of widths.
export function paintWaters(ctx: Ctx, scene: SketchScene, inks: Inks, short: number, unit: number, fill: boolean, shores: boolean) {
  ctx.beginPath()
  for (const line of scene.streams) path(ctx, line)
  ctx.strokeStyle = inks.water
  ctx.globalAlpha = 0.75
  ctx.lineWidth = short * 0.0022 * unit
  ctx.stroke()
  ctx.globalAlpha = 1
  if (!scene.lakes.length) return
  if (fill) {
    const all = () => {
      ctx.beginPath()
      for (const lake of scene.lakes) for (const ring of lake.rings) path(ctx, ring, true)
    }
    all()
    ctx.fillStyle = mixHex(inks.paper, inks.water, 0.7)
    ctx.fill('nonzero')
    ctx.save()
    ctx.clip('nonzero')
    ctx.beginPath()
    const step = short * 0.009 * unit
    for (const lake of scene.lakes) {
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
      for (const ring of lake.rings)
        for (const [x, y] of ring) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)]
      // Waves lie on one ladder over the whole map, so two halves of a lake cut by a tile share them.
      for (let y = Math.ceil(y0 / step) * step; y < y1; y += step) {
        ctx.moveTo(x0, y)
        for (let x = x0; x <= x1 + step; x += step / 2) ctx.lineTo(x, y + Math.sin((x / step) * 2.4) * step * 0.16)
      }
    }
    ctx.strokeStyle = mixHex(inks.water, inks.ink, 0.35)
    ctx.lineWidth = short * 0.0016 * unit
    ctx.stroke()
    ctx.restore()
  }
  if (!shores) return
  ctx.beginPath()
  for (const lake of scene.lakes) for (const shore of lake.shores) path(ctx, shore)
  ctx.strokeStyle = inks.ink
  ctx.lineWidth = short * 0.0026 * unit
  ctx.stroke()
}

// A cross where the route starts and a flag where it ends, standing upright on the page.
export function paintEnds(ctx: Ctx, start: Pt, end: Pt, short: number, color: string, inks: Inks, seed: number) {
  const u = short * 0.012
  const [sx, sy] = start
  const [ex, ey] = end
  pen(ctx, [[sx - u, sy - u], [sx + u, sy + u]], u * 0.55, seed + 1, u * 0.08, color)
  pen(ctx, [[sx + u, sy - u], [sx - u, sy + u]], u * 0.55, seed + 2, u * 0.08, color)
  const pole = u * 4.8
  pen(ctx, [[ex, ey], [ex, ey - pole]], u * 0.36, seed + 3, u * 0.06, inks.ink)
  const flag: Pt[] = [[ex, ey - pole], [ex + u * 3.2, ey - pole + u * 1.1], [ex, ey - pole + u * 2.3]]
  ctx.beginPath()
  path(ctx, flag, true)
  ctx.fillStyle = color
  ctx.fill()
  pen(ctx, flag, u * 0.24, seed + 4, u * 0.06, inks.ink)
}

// A wind rose, its needle to the map's north.
export function paintCompass(ctx: Ctx, at: Pt, radius: number, rotation: number, inks: Inks, seed: number, paper: boolean) {
  const [X, Y] = at
  // Clears the map under it; on a see-through frame there is nothing to clear.
  if (paper) {
    const glow = ctx.createRadialGradient(X, Y, radius * 0.7, X, Y, radius * 1.8)
    glow.addColorStop(0, inks.paper)
    glow.addColorStop(1, `${inks.paper}00`)
    ctx.fillStyle = glow
    ctx.fillRect(X - radius * 1.8, Y - radius * 1.8, radius * 3.6, radius * 3.6)
  }
  const turn = (rotation * Math.PI) / 180
  for (const [len, waist, offset] of [[radius * 0.75, radius * 0.14, Math.PI / 4], [radius * 1.25, radius * 0.2, 0]]) {
    for (let i = 0; i < 4; i++) {
      const a = turn + offset + (i * Math.PI) / 2
      const p = (d: number, o: number): Pt => [X + Math.sin(a) * d + Math.cos(a) * o, Y - Math.cos(a) * d + Math.sin(a) * o]
      const blade: Pt[] = [p(len, 0), p(waist, waist), [X, Y]]
      ctx.beginPath()
      path(ctx, [...blade.slice(0, 2), [X, Y], p(waist, -waist)], true)
      ctx.fillStyle = inks.paper
      ctx.fill()
      ctx.beginPath()
      path(ctx, blade, true)
      ctx.fillStyle = inks.ink
      ctx.fill()
      pen(ctx, [p(len, 0), p(waist, waist), [X, Y], p(waist, -waist), p(len, 0)], radius * 0.035, seed + i, radius * 0.01, inks.ink)
    }
  }
  pen(ctx, Array.from({ length: 37 }, (_, i): Pt => [X + Math.cos(i / 5.73) * radius * 0.85, Y + Math.sin(i / 5.73) * radius * 0.85]), radius * 0.03, seed + 8, radius * 0.012, inks.ink)
  ctx.font = `700 ${radius * 0.66}px Caveat, cursive`
  ctx.fillStyle = inks.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('N', X + Math.sin(turn) * radius * 1.55, Y - Math.cos(turn) * radius * 1.55)
  ctx.textBaseline = 'alphabetic'
}
