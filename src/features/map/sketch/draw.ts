import { applyTransform } from '../../../utils/geometry'
import { clamp01 } from '../../../utils/math'
import { RIDING_TILT } from '../../../core/canvas/ridingText'
import { channels, mixHex } from '../../../utils/color'
import { memoOne } from '../../../utils/memo'
import { newCanvas } from '../../../utils/image'
import { seededRandom } from '../../../utils/math'
import type { RouteTransform } from '../../../types'
import type { MapSettings, SketchSettings } from '../../../core/model/map'
import { jitter, type Pt } from '../../../utils/pen'
import type { SketchShape } from './shape'
import { settlementGlyph, type Settlement } from './glyphs'
import type { SketchScene } from './scatter'
import { placeNames, overlaps, type PlacedName } from './names'
import type { Rect } from './lines'
import { freestBox } from './corner'
import { glyphZoom, paintCompass, paintEnds, paintPeaks, paintTrees, paintWash, paintWaters, toFrame, type Inks } from './paint'

export interface SketchPalette {
  paper: string
  ink: string
  water: string
  green?: string
}

// Without a map palette; with one, background → paper, text → ink, water → water.
const NOTEBOOK: SketchPalette = { paper: '#f7f1e3', ink: '#3a2a1c', water: '#5f7f93' }
const GREEN = '#6f9160'
const LAKE = '#5d9fbd'

export function sketchPalette(settings: Pick<MapSettings, 'palette'>): SketchPalette {
  const p = settings.palette
  return p ? { paper: p.land, ink: p.label, water: p.water, green: p.green } : NOTEBOOK
}

export interface SketchFrame {
  shape: SketchShape | null
  // The richer sketch: mountains, forests and the rest; null until read, or when all are off.
  scene?: SketchScene | null
  route?: Pt[] | null
  accent?: string
  bottom?: number
  // The view without the film's camera. What is named, and on which side, is settled there once.
  rest?: RouteTransform
  // Where the title and stats end at the top.
  header?: number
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

const inked = memoOne((shape: SketchShape | null, ends: [Pt, Pt] | null, seed: number, roughness: number, short: number, lines: boolean, shores: boolean, icons: boolean, drawEnds: boolean) => {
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
  if (ends && drawEnds && !shape?.places.some((p) => p.kind !== 'water')) {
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
  const ink = inked(shape, f.ends, seed, settings.roughness, short, settings.lines, settings.shores, settings.marks !== 'dots', !settings.ends)
  const colorOf = (c: Stroke['color']) => (c === 'ink' ? palette.ink : palette.water)
  // Widths are on the page; the view's scale is taken back out of them.
  const k = Math.abs(t.scaleX) || 1
  const rest = f.rest ?? t
  const moving = rest.x !== t.x || rest.y !== t.y || rest.scaleX !== t.scaleX || rest.rotation !== t.rotation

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

  const scene = f.scene
  // A style's palette can be nearly grey: the drawings lean to leaf and lake so they still read as such.
  const inks: Inks = { paper: palette.paper, ink: palette.ink, water: mixHex(palette.water, LAKE, 0.45), green: palette.green ? mixHex(palette.green, GREEN, 0.65) : GREEN }
  // Washes belong to the sheet: without paper only the ink stays.
  if (scene && settings.paper && (settings.tint || settings.forest)) {
    toView(ctx, t, scale, left)
    paintWash(ctx, scene, inks, short, { wood: !!settings.forest, tint: !!settings.tint })
  }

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
      // It rides with the land, from where it lies at rest.
      const from = f.route?.[0] ?? [0, 0]
      const [nowX, nowY] = toFrame(from, t)
      const [restX, restY] = toFrame(from, rest)
      const slid = moving ? (nowX - nowY - restX + restY) % gap : 0
      for (let c = -height - (moving ? gap : 0) + slid; c < width + (moving ? gap : 0); c += gap) {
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

  if (scene && settings.lakes) {
    toView(ctx, t, scale, left)
    paintWaters(ctx, scene, inks, short, 1 / k, settings.water !== 'none', settings.shores)
  }

  toView(ctx, t, scale, left)
  strokes(ink.strokes)

  const onFrame = (x: number, y: number) => x >= 0 && x <= width && y >= 0 && y <= height
  const size = short * 0.036
  const zoom = glyphZoom(t)
  const extras = !!(scene || settings.ends || settings.compass)
  const onPage = () => ctx.setTransform(scale, 0, 0, scale, -left * scale, 0)
  const viewRight = left + ctx.canvas?.width / scale || width
  const page = { scale, left, visible: (x: number, y: number, r: number) => x > left - r && x < viewRight + r && y > -r && y < height + r }

  // Off the slide at rest: comes in as the camera gets closer.
  const come = moving ? clamp01((k / (Math.abs(rest.scaleX) || 1) - 1) / 0.4) : 0
  const onPageBox = (b: Rect) => !moving || overlaps(b, { x0: 0, y0: 0, x1: width, y1: height })
  const endOfSlide = (x: number) => (Math.floor(x / f.slideWidth) + 1) * f.slideWidth
  // Where each name goes is settled before anything is drawn under it.
  onPage()
  const townFont = `600 ${size}px Caveat, cursive`
  const endFont = `700 ${size * 1.1}px Caveat, cursive`
  const u = short * 0.012
  const lay = (view: RouteTransform) => {
    const taken: Rect[] = []
    const towns: { name: string; x: number; y: number; alpha: number }[] = []
    ctx.font = townFont
    for (const label of f.names ? ink.labels : []) {
      if (label.sea) continue
      const [restX, restY] = toFrame(label.at, rest)
      const home = onFrame(restX, restY)
      const alpha = home ? 1 : view === rest ? 0 : come
      if (!alpha) continue
      const [x, y] = toFrame(label.at, view)
      const w = ctx.measureText(label.name).width
      const gap = label.clearance + size * 0.15
      const at = !home || restX + gap + w < endOfSlide(restX) - size * 0.5 ? x + gap : x - gap - w
      const box = { x0: Math.min(at, x - label.clearance), y0: y - size, x1: Math.max(at + w, x + label.clearance), y1: y + size * 0.2 }
      if (!onPageBox(box)) continue
      towns.push({ name: label.name, x: at, y: y - size * 0.25, alpha })
      taken.push(box)
    }
    const ends = settings.ends && f.ends ? f.ends.map((p) => toFrame(p, view)) : null
    const endNames: { name: string; x: number; y: number }[] = []
    if (ends && f.ends) {
      const [[sx, sy], [ex, ey]] = ends
      taken.push({ x0: sx - u * 1.6, y0: sy - u * 1.6, x1: sx + u * 1.6, y1: sy + u * 1.6 }, { x0: ex - u * 0.6, y0: ey - u * 5.2, x1: ex + u * 3.6, y1: ey + u * 0.4 })
      if (f.names) {
        ctx.font = endFont
        for (const [name, own, x, y, off] of [['start', f.ends[0], sx, sy, u * 2], ['meta', f.ends[1], ex, ey - u * 2, u * 3.8]] as const) {
          const w = ctx.measureText(name).width
          const [restX] = toFrame(own, rest)
          const at = restX + off + w < endOfSlide(restX) - size * 0.4 ? x + off : x - u * 2 - w
          endNames.push({ name, x: at, y: y + u * 0.6 })
          taken.push({ x0: at, y0: y - size * 0.8, x1: at + w, y1: y + size * 0.4 })
        }
      }
    }
    return { taken, towns, ends, endNames }
  }
  const { taken, towns, ends, endNames } = lay(t)
  const settled = moving ? lay(rest).taken : [...taken]

  const radius = short * 0.06
  // A corner of the last slide, bottom right unless the route is in the way.
  const roseBox = ([x, y]: Pt): Rect => ({ x0: x - radius * 1.8, y0: y - radius * 2, x1: x + radius * 1.8, y1: y + radius * 1.8 })
  let rose: Pt = [0, 0]
  if (settings.compass) {
    const [east, west] = [width - radius * 2.2, width - f.slideWidth + radius * 2.2]
    const [south, north] = [height - (f.bottom ?? 0) - radius * 2.7, (f.header ?? 0) + radius * 2.4]
    const corners: Pt[] = [[east, south], [west, south], [east, north], [west, north]]
    const marks = (f.ends ?? []).map((p, i): Rect => {
      const [x, y] = toFrame(p, rest)
      return i ? { x0: x - u, y0: y - u * 5.2, x1: x + u * 9, y1: y + u } : { x0: x - u * 6, y0: y - u * 3, x1: x + u * 6, y1: y + u * 2 }
    })
    rose = corners[freestBox(corners.map(roseBox), (f.route ?? []).map((p) => toFrame(p, rest)), marks, radius / 3)]
    taken.push(roseBox(rose))
    settled.push(roseBox(rose))
  }

  let summits: Pick<PlacedName, 'name' | 'at' | 'x' | 'y' | 'box'>[] = []
  if (scene && settings.summits) {
    const onRoute: Rect[] = []
    const every = Math.max(1, Math.floor((f.route?.length ?? 0) / 250))
    for (let i = 0; i < (f.route?.length ?? 0); i += every) {
      const [x, y] = toFrame(f.route![i], rest)
      onRoute.push({ x0: x - short * 0.01, y0: y - short * 0.01, x1: x + short * 0.01, y1: y + short * 0.01 })
    }
    const restZoom = glyphZoom(rest)
    // Under its mountain where one is drawn, else under its own small mark.
    const spots = (own: Pt, peak: (typeof scene.peaks)[number] | undefined, view: RouteTransform): Pt[] => {
      if (!peak) return [[0, size * 1.05], [0, -size * 0.55]]
      const at = toFrame(own, view)
      const [px, py] = toFrame(peak.at, view)
      const tall = peak.size * glyphZoom(view)
      return [[px - at[0], py - at[1] + tall * 0.55 + size * 0.75], [px - at[0], py - at[1] - tall * 0.7]]
    }
    const wishes = scene.summits.flatMap((p) => {
      const at = toFrame(p.at, rest)
      if (!onFrame(at[0], at[1])) return []
      const peak = settings.peaks ? scene.peaks.find((q) => { const [x, y] = toFrame(q.at, rest); return Math.hypot(x - at[0], y - at[1]) < short * 0.035 * restZoom }) : undefined
      return [{ name: p.name, at, offsets: spots(p.at, peak, rest), own: p.at, peak }]
    })
    ctx.font = townFont
    summits = placeNames(wishes, [...settled, ...onRoute], { size, slideWidth: f.slideWidth, height, limit: 9 * Math.round(width / f.slideWidth), gap: short * 0.09, measure: (name) => ctx.measureText(name).width })
      .map(({ wish, spot, ...p }) => {
        if (!moving) return p
        const { own, peak } = wishes[wish]
        const at = toFrame(own, t)
        const [dx, dy] = spots(own, peak, t)[spot]
        const [x, y] = [at[0] + dx, at[1] + dy]
        return { name: p.name, at, x, y, box: { x0: p.box.x0 + x - p.x, x1: p.box.x1 + x - p.x, y0: p.box.y0 + y - p.y, y1: p.box.y1 + y - p.y } }
      })
      .filter((p) => onPageBox(p.box))
  }

  const boxes = [...taken, ...summits.map((p) => p.box)]
  onPage()
  if (scene && settings.peaks) paintPeaks(ctx, scene, t, inks, page)
  if (scene && settings.forest) {
    const half = short * 0.012 * zoom
    paintTrees(ctx, scene, t, inks, page, (x, y) => boxes.some((b) => overlaps(b, { x0: x - half, y0: y - half * 2, x1: x + half, y1: y })), settings.trees ?? 'conifer')
  }

  for (const mark of ink.marks) {
    const { x, y } = applyTransform({ x: mark.at[0], y: mark.at[1] }, t)
    if (moving ? !page.visible(x, y, size) : !onFrame(x, y)) continue
    ctx.setTransform(scale, 0, 0, scale, scale * (x - left), scale * y)
    strokes(mark.strokes, 1)
  }

  // Names upright on the page, beside their mark, turned back in at the slide's edge.
  onPage()
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  // Over drawn country a name needs paper around it to be read.
  const write = (name: string, x: number, y: number, color: string, weight = 600, px = size, alpha = 1) => {
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(x, y)
    ctx.rotate(RIDING_TILT)
    ctx.font = `${weight} ${px}px Caveat, cursive`
    if (extras) {
      ctx.lineWidth = px * 0.24
      ctx.strokeStyle = palette.paper
      ctx.strokeText(name, 0, 0)
    }
    ctx.fillStyle = color
    ctx.fillText(name, 0, 0)
    ctx.restore()
  }
  for (const label of f.names ? ink.labels : []) {
    if (!label.sea) continue
    const { x, y } = applyTransform({ x: label.at[0], y: label.at[1] }, t)
    ctx.save()
    ctx.font = `italic 600 ${size * 1.2}px Caveat, cursive`
    ctx.fillStyle = palette.water
    ctx.translate(x, y)
    ctx.rotate((-8 * Math.PI) / 180)
    ctx.textAlign = 'center'
    ctx.fillText(label.name, 0, 0)
    ctx.restore()
  }
  for (const town of towns) write(town.name, town.x, town.y, palette.ink, 600, size, town.alpha)
  ctx.textAlign = 'center'
  for (const p of summits) {
    if (!settings.peaks) {
      const u = short * 0.008
      ctx.beginPath()
      trace(ctx, [[p.at[0] - u, p.at[1] + u * 0.6], [p.at[0], p.at[1] - u], [p.at[0] + u, p.at[1] + u * 0.6]], true)
      ctx.fillStyle = palette.ink
      ctx.fill()
    }
    write(p.name, p.x, p.y, palette.ink)
  }
  ctx.textAlign = 'left'
  if (ends) {
    paintEnds(ctx, ends[0], ends[1], short, f.accent ?? palette.ink, inks, seed)
    for (const e of endNames) write(e.name, e.x, e.y, f.accent ?? palette.ink, 700, size * 1.1)
  }
  if (settings.compass) paintCompass(ctx, rose, radius, t.rotation, inks, seed + 77, settings.paper)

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
