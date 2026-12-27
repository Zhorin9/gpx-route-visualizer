import type { MoodPoint } from '../../core/model/mood'
import type { Pt } from '../../utils/pen'
import { clamp, clamp01, niceStep, seededRandom } from '../../utils/math'
import { wrapText } from '../../utils/canvasText'
import { canvasFont } from '../../utils/fonts'
import type { Box } from '../../utils/geometry'
import { moodAt } from './model'

type Ctx = CanvasRenderingContext2D

export const NOTE_FONT = 'Caveat'

export interface MoodFrame {
  w: number
  h: number
  safeZone: { top: number; bottom: number } | null
}

export interface HeadLine {
  text: string
  size: number
  // Alphabetic baseline.
  y: number
}

export interface MoodLayout {
  unit: number
  left: number
  right: number
  title: HeadLine[]
  caption: HeadLine[]
  // The curve and its notes stay between these two; the route's profile stands on `base`.
  top: number
  base: number
  best: number
  worst: number
  // Where the route is the highest and the lowest.
  peak: number
  foot: number
  face: number
  x: (at: number) => number
  y: (mood: number) => number
  // Back from a place on the slide.
  place: (x: number, y: number) => { at: number; mood: number }
}

const TITLE_SIZES = [
  [0.11, 1],
  [0.1, 1],
  [0.09, 1],
  [0.08, 1],
  [0.075, 2],
  [0.065, 2],
  [0.055, 2],
  [0.045, 2],
]
const CAPTION_SIZES = [
  [0.032, 1],
  [0.028, 1],
  [0.028, 2],
  [0.024, 2],
]

// At the size already set on the context; utils' fitText would make it smaller.
function cut(ctx: Ctx, value: string, width: number): string {
  if (ctx.measureText(value).width <= width) return value
  let kept = value
  while (kept.length > 1 && ctx.measureText(`${kept}…`).width > width) kept = kept.slice(0, -1)
  return `${kept.trimEnd()}…`
}

// As few lines as fit, then made even; a one-letter word goes down with the word it belongs to.
export function wrapEvenly(value: string, width: number, measure: (text: string) => number): string[] {
  const words = value.trim().split(/\s+/).reduce<string[]>((out, word) => {
    const last = out[out.length - 1]
    if (last !== undefined && /^\p{L}$/u.test(last.split(' ').pop()!)) out[out.length - 1] = `${last} ${word}`
    else out.push(word)
    return out
  }, [])
  const wrap = (limit: number) =>
    words.reduce<string[]>((lines, word) => {
      const next = lines.length ? `${lines[lines.length - 1]} ${word}` : word
      if (lines.length && measure(next) > limit) lines.push(word)
      else lines[Math.max(0, lines.length - 1)] = next
      return lines
    }, [])
  let lines = wrap(width)
  for (let limit = width * 0.95; limit > width * 0.3; limit *= 0.95) {
    const tighter = wrap(limit)
    if (tighter.length > lines.length) break
    lines = tighter
  }
  return lines
}

// The largest size the text fits in; past the smallest one the rest is cut, with an ellipsis.
function fitLines(ctx: Ctx, value: string, family: string, unit: number, width: number, sizes: number[][]): { lines: string[]; size: number } {
  if (!value) return { lines: [], size: 0 }
  let lines: string[] = []
  let size = 0
  for (const [k, most] of sizes) {
    size = unit * k
    ctx.font = canvasFont(family, size)
    lines = wrapText(ctx, value, width)
    if (lines.length <= most && lines.every((line) => ctx.measureText(line).width <= width)) return { lines, size }
  }
  const most = sizes[sizes.length - 1][1]
  const kept = lines.length > most ? [...lines.slice(0, most - 1), lines.slice(most - 1).join(' ')] : lines
  return { lines: kept.map((line) => cut(ctx, line, width)), size }
}

export function moodLayout(ctx: Ctx, { w, h, safeZone }: MoodFrame, words: { title: string; caption: string }, fonts: { head: string; text: string }): MoodLayout {
  const unit = Math.min(w, h)
  const left = unit * 0.065
  const right = w - left
  let y = (safeZone?.top ?? 0) + (safeZone ? unit * 0.03 : h * 0.06)
  const block = (value: string, family: string, sizes: number[][], leading: number, gap: number): HeadLine[] => {
    const { lines, size } = fitLines(ctx, value, family, unit, right - left, sizes)
    if (!lines.length) return []
    ctx.font = canvasFont(family, size)
    const ascent = Math.max(...lines.map((line) => ctx.measureText(line).actualBoundingBoxAscent || size * 0.75))
    const placed = lines.map((text, i) => ({ text, size, y: y + ascent + i * size * leading }))
    y = placed[placed.length - 1].y + gap
    return placed
  }
  const title = block(words.title, fonts.head, TITLE_SIZES, 1.12, unit * 0.034)
  const caption = block(words.caption, fonts.text, CAPTION_SIZES, 1.35, 0)
  const top = y + (title.length || caption.length ? unit * 0.03 : 0)
  const base = h - (safeZone ? safeZone.bottom + unit * 0.02 : h * 0.07) - unit * 0.055
  const tall = base - top
  const face = unit * 0.029
  const best = top + unit * 0.125
  const worst = top + tall * 0.58
  const x0 = left + face * 0.35
  const x1 = right - face * 0.5
  return {
    unit,
    left,
    right,
    title,
    caption,
    top,
    base,
    best,
    worst,
    peak: top + tall * 0.42,
    foot: base - tall * 0.05,
    face,
    x: (at) => x0 + (x1 - x0) * at,
    y: (mood) => worst + (best - worst) * mood,
    place: (x, y) => ({ at: clamp01((x - x0) / (x1 - x0)), mood: clamp01((worst - y) / (worst - best)) }),
  }
}

const CURVE_STEPS = 160

export function curveOf(lay: MoodLayout, points: MoodPoint[]): Pt[] {
  const ats = [...Array.from({ length: CURVE_STEPS + 1 }, (_, i) => i / CURVE_STEPS), ...points.map((p) => p.at)].sort((a, b) => a - b)
  return ats.map((at) => [lay.x(at), lay.y(moodAt(points, at))])
}

export interface Tick {
  text: string
  x: number
  align: CanvasTextAlign
}

// The start and the finish always stay; a kilometre too close to its neighbour is left out.
export function axisTicks(total: number, lay: Pick<MoodLayout, 'left' | 'right' | 'unit'>, ends: [string, string], label: (value: number, digits: number) => string, width: (text: string) => number): Tick[] {
  const { left, right, unit } = lay
  const start: Tick = { text: ends[0], x: left, align: 'left' }
  const finish: Tick = { text: ends[1], x: right, align: 'right' }
  if (!(total > 0)) return [start, finish]
  const step = niceStep(total / Math.max(2, Math.round((right - left) / (unit * 0.17))))
  const digits = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  const gap = unit * 0.03
  const limit = right - width(finish.text) - gap
  let edge = left + width(start.text) + gap
  const between: Tick[] = []
  for (let i = 1; i * step < total; i++) {
    const x = left + ((right - left) * i * step) / total
    const text = label(i * step, digits)
    const half = width(text) / 2
    if (x - half < edge || x + half > limit) continue
    between.push({ text, x, align: 'center' })
    edge = x + half + gap
  }
  return [start, ...between, finish]
}

export interface NoteSize {
  size: number
  lines: string[]
  w: number
  h: number
}

export interface NoteIn {
  id: number
  x: number
  y: number
  // How far from the point the note begins.
  clear: number
  above: boolean
  // From the size wanted to the smallest one allowed.
  sizes: NoteSize[]
}

export interface PlacedNote extends NoteSize {
  id: number
  // The middle.
  x: number
  y: number
}

export interface NoteField {
  bounds: Box
  faces: Box[]
  curve: Pt[]
  // Half the curve's width, with the air it needs.
  curveClear: number
  step: number
}

const boxAt = (cx: number, cy: number, w: number, h: number): Box => ({ x: cx - w / 2, y: cy - h / 2, w, h })

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

const holds = (box: Box, [x, y]: Pt, by: number) => x > box.x - by && x < box.x + box.w + by && y > box.y - by && y < box.y + box.h + by

// Every place in the field is tried and the nearest free one wins, so a note moves aside rather than onto the drawing.
// The widest go first: they have the fewest places to be. With no free place at any size, the least covered one.
export function placeNotes(notes: NoteIn[], field: NoteField): PlacedNote[] {
  const { bounds, faces, curve, curveClear, step } = field
  const taken: Box[] = []
  const placed = new Map<number, PlacedNote>()
  const covered = (box: Box) =>
    [...faces, ...taken].reduce((sum, b) => sum + overlap(box, b), 0) + curve.reduce((sum, p) => sum + (holds(box, p, curveClear) ? step * step : 0), 0)

  for (const note of [...notes].sort((a, b) => b.sizes[0].w - a.sizes[0].w || a.id - b.id)) {
    let best: { cost: number; note: PlacedNote; box: Box } | null = null
    let worst: { cover: number; cost: number; note: PlacedNote; box: Box } | null = null
    note.sizes.forEach((size, rank) => {
      const { w, h } = size
      const span = (from: number, to: number, own: number[]) => {
        const out = own.filter((v) => v >= from && v <= to)
        for (let v = from; v <= to; v += step) out.push(v)
        out.push(Math.max(from, to))
        return out
      }
      const xs = span(bounds.x + w / 2, bounds.x + bounds.w - w / 2, [note.x])
      const reach = note.clear + h / 2
      const ys = span(bounds.y + h / 2, bounds.y + bounds.h - h / 2, [note.y - reach, note.y + reach])
      for (const cy of ys)
        for (const cx of xs) {
          const dx = Math.max(0, Math.abs(cx - note.x) - w / 2)
          const dy = Math.max(0, Math.abs(cy - note.y) - h / 2)
          const wrongSide = note.above === cy > note.y ? step * 5 : 0
          const cost = Math.abs(Math.hypot(dx, dy) - note.clear) + Math.abs(cx - note.x) * 0.25 + wrongSide + rank * step * 4
          if (best && cost >= best.cost) continue
          const box = boxAt(cx, cy, w, h)
          const cover = covered(box)
          const here = { cost, note: { ...size, id: note.id, x: cx, y: cy }, box }
          if (!cover) best = here
          else if (rank === note.sizes.length - 1 && (!worst || cover < worst.cover || (cover === worst.cover && cost < worst.cost))) worst = { ...here, cover }
        }
    })
    const chosen = best ?? worst
    if (!chosen) continue
    const { note: at, box } = chosen as { note: PlacedNote; box: Box }
    placed.set(note.id, at)
    // Side by side two notes would read as one sentence.
    taken.push({ ...box, x: box.x - step, w: box.w + step * 2 })
  }
  return notes.flatMap((n) => placed.get(n.id) ?? [])
}

const NOTE_SIZES = [0.05, 0.043, 0.036, 0.03]
// A note leans by at most this much, in radians.
const LEAN = 0.05

export const noteLean = (seed: number, id: number) => (seededRandom(seed * 31 + id)() * 2 - 1) * LEAN

export function layNotes(ctx: Ctx, lay: MoodLayout, points: MoodPoint[], curve: Pt[], lean: (id: number) => number): PlacedNote[] {
  const { unit, face, left, right, top, base } = lay
  const air = unit * 0.008
  const notes = points.flatMap((p): NoteIn[] => {
    const text = p.note?.trim()
    if (!text) return []
    const angle = Math.abs(lean(p.id))
    const sizes = NOTE_SIZES.map((k): NoteSize => {
      const size = unit * k
      ctx.font = canvasFont(NOTE_FONT, size, { bold: true })
      const lines = wrapEvenly(text, unit * 0.3, (part) => ctx.measureText(part).width).map((line) => cut(ctx, line, (right - left) * 0.8))
      const w = Math.max(...lines.map((line) => ctx.measureText(line).width))
      const h = size * (0.95 + (lines.length - 1) * NOTE_LEADING)
      return { size, lines, w: w + h * Math.sin(angle) + air * 2, h: h + w * Math.sin(angle) + air }
    })
    return [{ id: p.id, x: lay.x(p.at), y: lay.y(p.mood), clear: (p.face ? face : 0) + unit * 0.014, above: p.mood >= 0.5, sizes }]
  })
  if (!notes.length) return []
  const r = face + air
  return placeNotes(notes, {
    bounds: { x: left * 0.6, y: top, w: right + left * 0.4 - left * 0.6, h: base - top },
    faces: points.filter((p) => p.face).map((p) => boxAt(lay.x(p.at), lay.y(p.mood), r * 2, r * 2)),
    curve,
    curveClear: unit * 0.012,
    step: unit * 0.018,
  })
}

export const NOTE_LEADING = 0.84

export const heightY = (lay: Pick<MoodLayout, 'peak' | 'foot'>, height: number) => lay.foot + (lay.peak - lay.foot) * clamp(height, 0, 1)
