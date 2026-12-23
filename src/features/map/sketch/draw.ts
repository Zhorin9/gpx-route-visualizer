import { applyTransform } from '../../../utils/geometry'
import { channels } from '../../../utils/color'
import { memoOne } from '../../../utils/memo'
import { newCanvas } from '../../../utils/image'
import { seededRandom } from '../../../utils/math'
import type { RouteTransform } from '../../../types'
import type { MapSettings, SketchSettings } from '../../../core/model/map'
import { jitter, type Pt } from '../../../utils/pen'
import type { SketchShape } from './shape'
import { settlementGlyph, type Settlement } from './glyphs'

export interface SketchPalette {
  paper: string
  ink: string
  water: string
}

// Without a map palette; with one, background → paper, text → ink, water → water.
const NOTEBOOK: SketchPalette = { paper: '#f7f1e3', ink: '#3a2a1c', water: '#5f7f93' }

export function sketchPalette(settings: Pick<MapSettings, 'palette'>): SketchPalette {
  const p = settings.palette
  return p ? { paper: p.land, ink: p.label, water: p.water } : NOTEBOOK
}

export interface SketchFrame {
  shape: SketchShape | null
  // The route's ends, labelled when there are no places (no data, no network).
  ends: [Pt, Pt] | null
  // The view: the route's transform composed with the camera.
  transform: RouteTransform
  // The whole carousel, a slide's width and its shorter side, in frame pixels.
  width: number
  height: number
  slideWidth: number
  short: number
  palette: SketchPalette
  settings: SketchSettings
  names: boolean
  seed: number
}

interface Stroke {
  pts: Pt[]
  width: number
  color: 'ink' | 'water'
  alpha: number
  dashed: boolean
  dashOffset: number
}

// Each object seeds its own strokes, so changing one feature leaves the others as they were.
const lengthOf = (pts: Pt[]) => pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0)

const inked = memoOne((shape: SketchShape | null, ends: [Pt, Pt] | null, seed: number, roughness: number, short: number, lines: boolean, shores: boolean, icons: boolean) => {
  const amp = short * 0.004 * roughness
  const step = short * 0.006
  const S = (layer: number, i: number) => seed + layer * 1000 + i
  const strokes: Stroke[] = []
  // A main pass in uneven pieces, then a thinner, paler correction.
  const pen = (pts: Pt[], s: number, a: number, width: number, color: Stroke['color'], alpha = 1, dashed = false, into = strokes) => {
    const r = seededRandom(s + 99)
    const main = jitter(pts, s, a, step)
    let drawn = 0
    for (let i = 0; i < main.length - 1; i += 7) {
      const piece = main.slice(i, i + 8)
      into.push({ pts: piece, width: width * (0.75 + r() * 0.5), color, alpha, dashed, dashOffset: drawn })
      drawn += lengthOf(piece)
    }
    if (!dashed) into.push({ pts: jitter(pts, s + 7, a * 1.4, step), width: width * 0.45, color, alpha: alpha * 0.5, dashed, dashOffset: 0 })
  }
  const circle = ([x, y]: Pt, radius: number): Pt[] => Array.from({ length: 13 }, (_, i) => [x + Math.cos((i / 12) * Math.PI * 2) * radius, y + Math.sin((i / 12) * Math.PI * 2) * radius])
  // On the sea's side: the right of the line.
  const offshore = (line: Pt[], by: number): Pt[] =>
    line.map(([x, y], i) => {
      const [ax, ay] = line[Math.max(0, i - 1)]
      const [bx, by2] = line[Math.min(line.length - 1, i + 1)]
      const len = Math.hypot(bx - ax, by2 - ay) || 1
      return [x - ((by2 - ay) / len) * by, y + ((bx - ax) / len) * by]
    })

  const labels: { name: string; at: Pt; sea: boolean; clearance: number }[] = []
  const marks: { at: Pt; strokes: Stroke[] }[] = []
  const dotRadius = short * 0.008
  const markAt = (at: Pt, kind: Settlement | null, s: number) => {
    const glyph = icons && kind ? settlementGlyph(kind, short * 0.0065) : { lines: [circle([0, 0], dotRadius)], halfWidth: dotRadius }
    const mark: Stroke[] = []
    glyph.lines.forEach((line, i) => pen(line, s + i * 13, amp * 0.3, short * 0.0032, 'ink', 1, false, mark))
    marks.push({ at, strokes: mark })
    return glyph.halfWidth
  }
  const ripples: Stroke[] = []
  const washed: Pt[][] = []
  if (shape) {
    if (lines) {
      shape.roads.forEach((l, i) => pen(l, S(4, i), amp, short * 0.003, 'ink', 0.55, true))
      shape.rivers.forEach((l, i) => pen(l, S(2, i), amp, short * 0.0035, 'water'))
    }
    shape.shores.forEach((l, i) => {
      if (shores) pen(l, S(1, i), amp, short * 0.0045, 'ink')
      ;[0.02, 0.04].forEach((o, k) =>
        ripples.push({ pts: jitter(offshore(l, short * o), S(1, 500 + i * 2 + k), amp * 1.5, step), width: short * 0.002, color: 'water', alpha: 0.6 - k * 0.25, dashed: true, dashOffset: 0 }),
      )
    })
    shape.water.forEach((ring, i) => washed.push(jitter(ring, S(1, 700 + i), amp * 2.5, step)))
    shape.places.forEach((p, i) => {
      const clearance = p.kind === 'water' ? 0 : markAt(p.at, p.kind, S(6, i))
      labels.push({ name: p.name, at: p.at, sea: p.kind === 'water', clearance })
    })
  }
  if (ends && !shape?.places.some((p) => p.kind !== 'water')) {
    ends.forEach((at, i) => {
      const clearance = markAt(at, null, S(6, 900 + i))
      labels.push({ name: i ? 'meta' : 'start', at, sea: false, clearance })
    })
  }
  return { strokes, ripples, washed, labels, marks }
})

const tiles = new Map<string, HTMLCanvasElement>()
function noiseTile(seed: number, color: string, cols: number, rows: number, alpha: number): HTMLCanvasElement {
  const id = [seed, color, cols, rows, alpha].join()
  const known = tiles.get(id)
  if (known) return known
  const { canvas, ctx } = newCanvas(cols, rows)
  if (ctx) {
    const [r, g, b] = channels(color)
    const random = seededRandom(seed)
    const data = ctx.createImageData(cols, rows)
    for (let i = 0; i < data.data.length; i += 4) {
      data.data[i] = r
      data.data[i + 1] = g
      data.data[i + 2] = b
      data.data[i + 3] = random() * alpha * 255
    }
    ctx.putImageData(data, 0, 0)
  }
  if (tiles.size > 16) tiles.clear()
  tiles.set(id, canvas)
  return canvas
}

function toView(ctx: CanvasRenderingContext2D, t: RouteTransform, scale: number, left: number) {
  ctx.setTransform(scale, 0, 0, scale, -left * scale, 0)
  ctx.translate(t.x, t.y)
  ctx.rotate((t.rotation * Math.PI) / 180)
  ctx.scale(t.scaleX, t.scaleY)
}

function trace(ctx: CanvasRenderingContext2D, pts: Pt[], close = false) {
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  if (close) ctx.closePath()
}

// `left`: where the canvas starts on the carousel, which is laid out whole.
export function drawSketch(ctx: CanvasRenderingContext2D, f: SketchFrame, scale: number, left = 0) {
  const { shape, transform: t, width, height, short, palette, settings, seed } = f
  const ink = inked(shape, f.ends, seed, settings.roughness, short, settings.lines, settings.shores, settings.marks !== 'dots')
  const colorOf = (c: Stroke['color']) => (c === 'ink' ? palette.ink : palette.water)
  // Widths are on the page; the view's scale is taken back out of them.
  const k = Math.abs(t.scaleX) || 1

  ctx.save()
  ctx.setTransform(scale, 0, 0, scale, -left * scale, 0)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  if (settings.paper) {
    ctx.fillStyle = palette.paper
    ctx.fillRect(0, 0, width, height)
    // Stains: large, soft, a few per cent.
    for (const [cells, alpha] of [[3, 0.06], [10, 0.035]] as const) {
      ctx.drawImage(noiseTile(seed + cells, palette.ink, Math.ceil((cells * width) / short), Math.ceil((cells * height) / short), alpha), 0, 0, width, height)
    }
  }

  const strokes = (list: Stroke[], zoom = k) => {
    for (const s of list) {
      ctx.beginPath()
      trace(ctx, s.pts)
      ctx.strokeStyle = colorOf(s.color)
      ctx.globalAlpha = s.alpha
      ctx.lineWidth = s.width / zoom
      ctx.setLineDash(s.dashed ? [(short * 0.012) / zoom, (short * 0.01) / zoom] : [])
      ctx.lineDashOffset = -s.dashOffset
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.setLineDash([])
    ctx.lineDashOffset = 0
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (shape && shape.water.length && settings.water !== 'none') {
    toView(ctx, t, scale, left)
    if (settings.water === 'hatch') {
      ctx.save()
      ctx.beginPath()
      for (const ring of shape.water) trace(ctx, ring, true)
      ctx.clip('nonzero')
      // Hatching at 45° on the page, whatever the view's turn.
      ctx.setTransform(scale, 0, 0, scale, -left * scale, 0)
      ctx.beginPath()
      const gap = short * 0.012
      for (let c = -height; c < width; c += gap) {
        ctx.moveTo(c, 0)
        ctx.lineTo(c + height, height)
      }
      ctx.strokeStyle = palette.water
      ctx.globalAlpha = 0.75
      ctx.lineWidth = short * 0.0025
      ctx.stroke()
      ctx.restore()
      toView(ctx, t, scale, left)
      strokes(ink.ripples)
    } else {
      // A wash: uneven edge, soft, with a darker rim along the shore.
      ctx.save()
      ctx.filter = `blur(${short * 0.0035 * scale}px)`
      ctx.beginPath()
      for (const ring of ink.washed) trace(ctx, ring, true)
      ctx.fillStyle = palette.water
      ctx.globalAlpha = 0.45
      ctx.fill('nonzero')
      ctx.beginPath()
      for (const line of shape.shores) trace(ctx, line)
      ctx.strokeStyle = palette.water
      ctx.globalAlpha = 0.35
      ctx.lineWidth = (short * 0.017) / k
      ctx.stroke()
      ctx.restore()
    }
  }

  toView(ctx, t, scale, left)
  strokes(ink.strokes)

  const onFrame = (x: number, y: number) => x >= 0 && x <= width && y >= 0 && y <= height
  for (const mark of ink.marks) {
    const { x, y } = applyTransform({ x: mark.at[0], y: mark.at[1] }, t)
    if (!onFrame(x, y)) continue
    ctx.setTransform(scale, 0, 0, scale, scale * (x - left), scale * y)
    strokes(mark.strokes, 1)
  }

  // Names upright on the page, beside their mark, turned back in at the slide's edge.
  ctx.setTransform(scale, 0, 0, scale, -left * scale, 0)
  const size = short * 0.036
  ctx.textBaseline = 'alphabetic'
  for (const label of f.names ? ink.labels : []) {
    const { x, y } = applyTransform({ x: label.at[0], y: label.at[1] }, t)
    if (label.sea) {
      ctx.save()
      ctx.font = `italic 600 ${size * 1.2}px Caveat, cursive`
      ctx.fillStyle = palette.water
      ctx.translate(x, y)
      ctx.rotate((-8 * Math.PI) / 180)
      ctx.textAlign = 'center'
      ctx.fillText(label.name, 0, 0)
      ctx.restore()
      continue
    }
    if (!onFrame(x, y)) continue
    ctx.font = `600 ${size}px Caveat, cursive`
    ctx.fillStyle = palette.ink
    const slideEnd = (Math.floor(x / f.slideWidth) + 1) * f.slideWidth - size * 0.5
    const w = ctx.measureText(label.name).width
    const gap = label.clearance + size * 0.15
    const fitsRightOfMark = x + gap + w < slideEnd
    ctx.textAlign = 'left'
    ctx.fillText(label.name, fitsRightOfMark ? x + gap : x - gap - w, y - size * 0.25)
  }

  // Grain over everything, at the canvas's own pixels; without paper only over the ink.
  ctx.setTransform(1, 0, 0, 1, -left * scale, 0)
  const grain = ctx.createPattern(noiseTile(seed, palette.ink, 256, 256, 0.08), 'repeat')
  if (grain) {
    if (!settings.paper) ctx.globalCompositeOperation = 'source-atop'
    ctx.fillStyle = grain
    ctx.fillRect(left * scale, 0, ctx.canvas.width, ctx.canvas.height)
  }
  ctx.restore()
}
