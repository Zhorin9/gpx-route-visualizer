import { currentLocale } from '../../i18n'
import { drawText } from '../../utils/canvasText'
import type { StampShape } from '../../types'
import { measure, type Face } from './type'

type Ctx = CanvasRenderingContext2D

const NAME = 'Alfa Slab One'
const DATE = 'Special Elite'
const RING = 'Barlow Condensed'
export const STAMP_FONTS = [NAME, DATE, RING, 'Caveat']

const nameFace: Face = (size) => `400 ${size.toFixed(1)}px "${NAME}"`
const dateFace: Face = (size) => `400 ${size.toFixed(1)}px "${DATE}"`
const ringFace: Face = (size) => `600 ${size.toFixed(1)}px "${RING}"`
const CAP = 0.7

export const STAMP_MAX = 18
// Smaller letters than this fill up with ink; the name then moves to the roomier rectangle.
export const STAMP_MIN = 24
export const STAMP_SHAPES: StampShape[] = ['circle', 'hexagon', 'triangle', 'oval', 'rect']

export interface StampLine {
  text: string
  size: number
  // Baseline, from the stamp's middle.
  y: number
  width: number
  // Narrowed a little to keep its height.
  squeeze?: number
}

export interface StampPlan {
  // The one drawn: the rectangle when the name wouldn't fit the shape asked for.
  shape: StampShape
  name: StampLine[]
  arc: { text: string; size: number; spacing: number; radius: number; span: number } | null
  peak: StampLine | null
  date: StampLine
}

export interface StampText {
  text: string
  date: string
  // Drawn over the name in the triangle.
  peak?: string
}

interface Field {
  // Where the name's letters may stand, and how wide they may be at a height.
  top: number
  bottom: number
  room: (y: number) => number
  max: number
  // Two rows may take more height than one.
  top2?: number
  bottom2?: number
  date: { y: number; size: number }
  // Rows stand on the bottom, where the shape is widest.
  low?: boolean
}

const hexRoom = (y: number) => 2 * (152 - (Math.abs(y) * 76) / 132) - 40
const triRoom = (y: number) => 2 * ((y + 112) / 209) * 134 - 18
const ovalRoom = (y: number) => 2 * 168 * Math.sqrt(Math.max(0, 1 - (y / 101) ** 2)) - 26

const FIELDS: Record<Exclude<StampShape, 'circle'>, Field> = {
  triangle: { top: -16, bottom: 52, room: triRoom, max: 48, top2: -24, bottom2: 56, date: { y: 86, size: 24 }, low: true },
  hexagon: { top: -4, bottom: 50, room: hexRoom, max: 54, top2: -30, bottom2: 60, date: { y: 92, size: 26 } },
  oval: { top: -50, bottom: 14, room: ovalRoom, max: 68, top2: -50, bottom2: 28, date: { y: 64, size: 28 } },
  rect: { top: -72, bottom: -10, room: () => 316, max: 58, top2: -70, bottom2: 18, date: { y: 52, size: 30 } },
}

export const stampText = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, STAMP_MAX).trim().toLocaleUpperCase(currentLocale())

const SQUEEZE = 0.8
// A capital with a mark over it reaches this much of its size higher.
const MARK = 0.22
// A comma at the end of a row hangs this much below it.
const TAIL = 0.14
const marked = (text: string) => text.normalize('NFD') !== text

// The largest letters whose every row fits the shape at its own height.
function fitRows(ctx: Ctx, rows: string[], field: Field, least: number): StampLine[] | null {
  const two = rows.length > 1
  const top = (two ? field.top2 : undefined) ?? field.top
  const bottom = (two ? field.bottom2 : undefined) ?? field.bottom
  const widths = rows.map((r) => measure(ctx, r, nameFace(100)).width / 100)
  for (let size = field.max; size >= least; size--) {
    const cap = size * CAP
    const gap = 7 + (marked(rows[1] ?? '') ? MARK * size : 0) + (/[,;]$/.test(rows[0]) ? TAIL * size : 0)
    const height = rows.length * cap + (rows.length - 1) * gap
    if (height > bottom - top) continue
    const first = (field.low ? bottom - height : (top + bottom - height) / 2) + cap
    const lines = rows.map((text, i): StampLine => {
      const y = first + i * (cap + gap)
      const squeeze = Math.min(1, Math.min(field.room(y), field.room(y - cap)) / Math.max(1, widths[i] * size))
      return { text, size, y, squeeze, width: widths[i] * size * squeeze }
    })
    if (lines.every((l) => l.squeeze! >= SQUEEZE)) return lines
  }
  return null
}

function fitName(ctx: Ctx, text: string, field: Field, least: number): StampLine[] | null {
  const breaks = [...text.matchAll(/ |-(?=.)/g)].map((m) => m.index + 1)
  const ways = [[text], ...breaks.map((at) => [text.slice(0, at).trim(), text.slice(at)])]
  const fitted = ways.map((rows) => fitRows(ctx, rows, field, least))
  return fitted.reduce<StampLine[] | null>((best, lines) => (lines && (!best || lines[0].size > best[0].size * 1.1) ? lines : best), null)
}

const RING_IN = 92
const RING_OUT = 136
const RING_MID = (RING_IN + 1.5 + RING_OUT - 3.5) / 2
const MAX_SPAN = (250 * Math.PI) / 180
const GOOD_SPAN = (150 * Math.PI) / 180

function fitArc(ctx: Ctx, text: string, least: number): StampPlan['arc'] {
  const letters = [...text].length
  const em = measure(ctx, text, ringFace(100)).width / 100
  for (let size = 32; size >= Math.min(32, least); size--) {
    const radius = RING_MID - (size * CAP) / 2 - (marked(text) ? 2 : 0)
    const span = (spacing: number) => (em * size + spacing * (letters - 1)) / radius
    if (span(3) > MAX_SPAN) continue
    // A short name spreads out along the ring.
    const spacing = letters > 1 ? Math.min(16, Math.max(3, (GOOD_SPAN * radius - em * size) / (letters - 1))) : 0
    return { text, size, spacing, radius, span: span(spacing) }
  }
  return null
}

const line = (ctx: Ctx, text: string, face: Face, size: number, y: number, room: number): StampLine => {
  const width = measure(ctx, text, face(size)).width
  const k = Math.min(1, room / Math.max(1, width))
  return { text, size: size * k, y, width: width * k }
}

const ruleY = (name: StampLine[]) => Math.max(4, name.length ? name[name.length - 1].y + 14 : 0)

// `least`: the smallest letters allowed, in the stamp's own units; a stamp drawn smaller needs larger ones.
export function planStamp(ctx: Ctx, asked: StampShape, { text: raw, date, peak = '' }: StampText, least = STAMP_MIN): StampPlan {
  const text = stampText(raw)
  if (asked === 'circle') {
    const arc = text ? fitArc(ctx, text, least) : null
    if (arc || !text) return { shape: 'circle', name: [], arc, peak: null, date: line(ctx, date, dateFace, 23, 57, 122) }
    return planStamp(ctx, 'rect', { text, date }, least)
  }
  const field = FIELDS[asked]
  let name = text ? fitName(ctx, text, field, least) : []
  if (!name) {
    if (asked !== 'rect') return planStamp(ctx, 'rect', { text, date }, least)
    // One long word: the last resort is smaller letters.
    const last = line(ctx, text, nameFace, STAMP_MIN, 0, field.room(0))
    name = [{ ...last, y: (field.top + field.bottom + last.size * CAP) / 2 }]
  }
  const top = name.length ? name[0].y - name[0].size * CAP : 20
  const over = top - 10 - (name[0] && marked(name[0].text) ? MARK * name[0].size : 0)
  const { size, y } = field.date
  // Between the line under the name and the frame.
  const dateY = asked === 'rect' ? (ruleY(name) + 88 + size * 0.62) / 2 : y
  return {
    shape: asked,
    name,
    arc: null,
    peak: asked === 'triangle' && peak ? line(ctx, peak, ringFace, 32, over, triRoom(over - 20)) : null,
    date: line(ctx, date, dateFace, size, dateY, field.room(dateY) - 6),
  }
}

function path(ctx: Ctx, points: [number, number][]) {
  ctx.beginPath()
  points.forEach(([x, y]) => ctx.lineTo(x, y))
  ctx.closePath()
}

function stroke(ctx: Ctx, width: number) {
  ctx.lineWidth = width
  ctx.stroke()
}

const PEAKS: [number, number][] = [[-62, 20], [-26, -34], [-6, -8], [18, -46], [64, 20]]

function mountains(ctx: Ctx, y: number, k: number) {
  path(ctx, PEAKS.map(([px, py]) => [px * k, y + py * k]))
  ctx.fill()
}

// The frame and the letters apart: ink wears off a frame twice as much as off a name.
export function drawStampFrame(ctx: Ctx, plan: StampPlan, color: string) {
  ctx.save()
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  if (plan.shape === 'circle') {
    ctx.beginPath()
    ctx.arc(0, 0, RING_OUT, 0, Math.PI * 2)
    stroke(ctx, 7)
    ctx.beginPath()
    ctx.arc(0, 0, RING_IN, 0, Math.PI * 2)
    stroke(ctx, 3)
    mountains(ctx, 0, 1)
    // The empty part of the ring, under the name.
    const free = Math.PI * 2 - (plan.arc?.span ?? 0) - 0.5
    const dots = Math.floor(free / 0.42)
    for (let i = 0; i < dots; i++) {
      const a = Math.PI / 2 + (i - (dots - 1) / 2) * 0.42
      ctx.beginPath()
      ctx.arc(Math.cos(a) * RING_MID, Math.sin(a) * RING_MID, 4.5, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (plan.shape === 'triangle') {
    path(ctx, [[0, -150], [168, 116], [-168, 116]])
    stroke(ctx, 8)
    path(ctx, [[0, -112], [134, 97], [-134, 97]])
    stroke(ctx, 3)
  } else if (plan.shape === 'hexagon') {
    path(ctx, [[-76, -132], [76, -132], [152, 0], [76, 132], [-76, 132], [-152, 0]])
    stroke(ctx, 8)
    const top = plan.name.length ? plan.name[0].y - plan.name[0].size * CAP : 30
    // Between the frame and the name.
    const foot = top - 13 - (marked(plan.name[0]?.text ?? '') ? 8 : 0)
    const k = Math.min(1.05, (foot + 112) / 78)
    mountains(ctx, foot - 20 * k, k)
  } else if (plan.shape === 'oval') {
    ctx.beginPath()
    ctx.ellipse(0, 0, 186, 118, 0, 0, Math.PI * 2)
    stroke(ctx, 8)
    ctx.beginPath()
    ctx.ellipse(0, 0, 168, 101, 0, 0, Math.PI * 2)
    stroke(ctx, 3)
    ctx.beginPath()
    ctx.moveTo(-80, -64)
    for (let i = 0; i < 5; i++) ctx.quadraticCurveTo(-80 + i * 32 + 16, -64 + (i % 2 ? 14 : -14), -80 + (i + 1) * 32, -64)
    stroke(ctx, 5)
  } else {
    ctx.beginPath()
    ctx.roundRect(-180, -92, 360, 184, 16)
    stroke(ctx, 7)
    const y = ruleY(plan.name)
    ctx.beginPath()
    ctx.moveTo(-150, y)
    ctx.lineTo(150, y)
    stroke(ctx, 3)
  }
  ctx.restore()
}

export function drawStampLetters(ctx: Ctx, plan: StampPlan, color: string) {
  const put = (l: StampLine, face: Face) => {
    ctx.save()
    ctx.translate(0, l.y)
    ctx.scale(l.squeeze ?? 1, 1)
    ctx.font = face(l.size)
    drawText(ctx, l.text, 0, 0, color, 'center')
    ctx.restore()
  }
  plan.name.forEach((l) => put(l, nameFace))
  if (plan.peak) put(plan.peak, ringFace)
  put(plan.date, dateFace)
  if (!plan.arc) return
  const { text, size, spacing, radius, span } = plan.arc
  let a = -Math.PI / 2 - span / 2
  for (const char of text) {
    const width = measure(ctx, char, ringFace(size)).width
    const mid = a + width / 2 / radius
    ctx.save()
    ctx.translate(Math.cos(mid) * radius, Math.sin(mid) * radius)
    ctx.rotate(mid + Math.PI / 2)
    ctx.font = ringFace(size)
    drawText(ctx, char, 0, 0, color, 'center')
    ctx.restore()
    a += (width + spacing) / radius
  }
}
