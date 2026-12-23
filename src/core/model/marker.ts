import type { StrokeOptions } from 'perfect-freehand'
import { fontGroup } from '../../utils/fonts'
import type { SlideId } from '../../types'

// Freehand drawing over the card: a ring round a summit, an underline, an arrow to "that's me!".
// One drawing per slide, made on its first stroke; points from the slide's corner, as texts and arrows have.

export type PenKind = 'felt' | 'fine' | 'highlighter' | 'crayon'

// x, y and the pen's pressure (0…1).
export type MarkerPoint = [number, number, number]

export interface MarkerStroke {
  id: number
  pen: PenKind
  color: string
  // Multiplies the profile's base width: 0.4…2.2.
  size: number
  // The lettering the stroke was drawn to; a linked drawing uses its own font instead.
  font: string | null
  points: MarkerPoint[]
  // Drawn with a pen that reports pressure; otherwise perfect-freehand simulates it from the speed.
  pressure?: boolean
}

export interface MarkerDrawing {
  id: number
  slide: SlideId
  strokes: MarkerStroke[]
  font: string | null
  // Every stroke takes its profile from the drawing's font, so a ring and a caption look like one marker.
  linked: boolean
}

// The pen in hand while drawing; remembered between sessions, outside the document.
export interface PenSettings {
  pen: PenKind
  color: string
  size: number
  closeLoops: boolean
  smooth: boolean
}

export const DEFAULT_PEN: PenSettings = { pen: 'felt', color: '#e2452f', size: 1, closeLoops: true, smooth: true }

export const PEN_KINDS: PenKind[] = ['felt', 'fine', 'highlighter', 'crayon']

export const MARKER_COLORS = [
  { hex: '#1c1e1c', name: 'ink' },
  { hex: '#ffffff', name: 'white' },
  { hex: '#f5c518', name: 'yellow' },
  { hex: '#e2452f', name: 'red' },
  { hex: '#2b6cb0', name: 'blue' },
] as const

export const MIN_SIZE = 0.4
export const MAX_SIZE = 2.2
export const SIZE_STEP = 0.2

export const clampSize = (size: number) => Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(size * 10) / 10))

// How a pen lays its ink: blend, opacity and whether the grain mask goes over it.
export interface PenInk {
  composite: GlobalCompositeOperation
  opacity: number
  grain: boolean
}

// A highlighter multiplies over what lies in the same canvas (texts, other strokes); a light one would vanish that way, so it goes over.
export function penInk(pen: PenKind, color: string): PenInk {
  if (pen === 'highlighter') return isLight(color) ? { composite: 'source-over', opacity: 0.38, grain: false } : { composite: 'multiply', opacity: 0.55, grain: false }
  if (pen === 'crayon') return { composite: 'source-over', opacity: 0.95, grain: true }
  return { composite: 'source-over', opacity: pen === 'fine' ? 1 : 0.9, grain: false }
}

export function isLight(hex: string): boolean {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
  if (Number.isNaN(n)) return false
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.72
}

export interface PenProfile {
  // Stroke width at 100%, in frame pixels.
  base: number
  thinning: number
  // Taper of the ends, as a multiple of the width.
  taper: number
}

// A heavy font gives a blunt, thick marker; a thin one, a fine and sharp one.
export const PEN_PROFILE: Record<string, PenProfile> = {
  'Permanent Marker': { base: 20, thinning: 0.32, taper: 0.7 },
  Kalam: { base: 13, thinning: 0.55, taper: 1.6 },
  Caveat: { base: 9, thinning: 0.7, taper: 2.6 },
}

// The fonts offered as pairs for the drawing, from blunt to sharp.
export const PAIR_FONTS = ['Permanent Marker', 'Kalam', 'Caveat'] as const

export const DEFAULT_MARKER_FONT = 'Kalam'

export function profileFor(font: string | null): PenProfile {
  if (font && PEN_PROFILE[font]) return PEN_PROFILE[font]
  return font && fontGroup(font) === 'script' ? PEN_PROFILE.Caveat : PEN_PROFILE.Kalam
}

// Whether a font has a profile of its own or the group's.
export const isHandFont = (font: string) => fontGroup(font) === 'handwritten' || fontGroup(font) === 'script'

export const strokeFont = (stroke: MarkerStroke, drawing: Pick<MarkerDrawing, 'font' | 'linked'>) => (drawing.linked ? drawing.font : stroke.font)

// Smoothing is baked into the points when the stroke is drawn (see steady), so the outline here is the same
// in the preview, the exported file and a reopened project.
export function strokeOptions(stroke: Pick<MarkerStroke, 'pen' | 'size' | 'pressure'>, font: string | null): StrokeOptions {
  const f = profileFor(font)
  const base = f.base * stroke.size
  const simulatePressure = !stroke.pressure
  const common = { smoothing: 0.5, streamline: 0.35, last: true }
  switch (stroke.pen) {
    case 'highlighter':
      return { ...common, size: base * 3.4, thinning: 0, simulatePressure: false, start: { cap: true, taper: 0 }, end: { cap: true, taper: 0 } }
    case 'fine':
      return { ...common, size: Math.max(3, base * 0.42), thinning: 0.2, simulatePressure, start: { taper: base * 0.6 }, end: { taper: base } }
    case 'crayon':
      return { ...common, size: base * 1.3, thinning: 0.12, simulatePressure, start: { taper: base * 0.5 }, end: { taper: base } }
    default:
      return { ...common, size: base, thinning: f.thinning, simulatePressure, start: { taper: base * f.taper }, end: { taper: base * f.taper * 2 } }
  }
}

// The width of the pen's tip, for the cursor.
export const tipSize = (pen: Pick<MarkerStroke, 'pen' | 'size'>, font: string | null) => strokeOptions(pen, font).size ?? 8

const bounds = (points: readonly (readonly number[])[]) => {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const [x, y] of points) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  return { x0, y0, x1, y1 }
}

export function pointsBox(points: readonly (readonly number[])[]): { x: number; y: number; w: number; h: number } | null {
  if (!points.length) return null
  const { x0, y0, x1, y1 } = bounds(points)
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

// The middle of everything drawn: it decides the slide the drawing belongs to.
export function drawingCentre(drawing: MarkerDrawing): { x: number; y: number } | null {
  const box = pointsBox(drawing.strokes.flatMap((s) => s.points))
  return box && { x: box.x + box.w / 2, y: box.y + box.h / 2 }
}

// A ring drawn almost to its start closes itself: its end is nearer the start than 32% of its box's diagonal,
// and it went round (its length is at least twice that diagonal).
export function closeLoop(points: MarkerPoint[]): MarkerPoint[] {
  if (points.length < 14) return points
  const [ax, ay] = points[0]
  const [bx, by] = points[points.length - 1]
  const { x0, y0, x1, y1 } = bounds(points)
  let length = 0
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  const diagonal = Math.hypot(x1 - x0, y1 - y0)
  const gap = Math.hypot(bx - ax, by - ay)
  if (diagonal < 40 || gap > diagonal * 0.32 || length < diagonal * 2) return points
  const bridge: MarkerPoint[] = []
  for (let i = 1; i <= 6; i++) bridge.push([bx + ((ax - bx) * i) / 6, by + ((ay - by) * i) / 6, 0.45])
  // A few points past the start, so the ends overlap like a real pen's.
  return [...points, ...bridge, ...points.slice(1, Math.min(6, points.length))]
}

// Steadies a shaky hand: each point moves part of the way from the last steadied one.
export function steady(points: MarkerPoint[], amount = 0.5): MarkerPoint[] {
  if (points.length < 3) return points
  const out: MarkerPoint[] = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = out[i - 1]
    const [x, y, p] = points[i]
    out.push([px + (x - px) * (1 - amount), py + (y - py) * (1 - amount), p])
  }
  out.push(points[points.length - 1])
  return out
}

function perpendicular(p: MarkerPoint, a: MarkerPoint, b: MarkerPoint): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy)
  if (len === 0) return Math.hypot(p[0] - a[0], p[1] - a[1])
  return Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / len
}

// Ramer–Douglas–Peucker, iterative so a long stroke can't overflow the stack.
function rdp(points: MarkerPoint[], tolerance: number): MarkerPoint[] {
  if (points.length < 3) return points
  const keep = new Uint8Array(points.length)
  keep[0] = 1
  keep[points.length - 1] = 1
  const stack: [number, number][] = [[0, points.length - 1]]
  while (stack.length) {
    const [from, to] = stack.pop()!
    let far = -1
    let farDist = tolerance
    for (let i = from + 1; i < to; i++) {
      const d = perpendicular(points[i], points[from], points[to])
      if (d > farDist) {
        far = i
        farDist = d
      }
    }
    if (far < 0) continue
    keep[far] = 1
    stack.push([from, far], [far, to])
  }
  return points.filter((_, i) => keep[i])
}

export const MAX_POINTS = 2000

const round1 = (v: number) => Math.round(v * 10) / 10
const round2 = (v: number) => Math.round(v * 100) / 100

// What is saved: fewer points (the shape kept within half a pixel), rounded, and at most MAX_POINTS of them,
// so project files don't swell.
export function simplify(points: MarkerPoint[], tolerance = 0.5): MarkerPoint[] {
  let out = rdp(points, tolerance)
  if (out.length > MAX_POINTS) {
    const step = (out.length - 1) / (MAX_POINTS - 1)
    out = Array.from({ length: MAX_POINTS }, (_, i) => out[Math.round(i * step)])
  }
  return out.map(([x, y, p]) => [round1(x), round1(y), round2(p)])
}

export const movePoints = (points: MarkerPoint[], dx: number, dy: number): MarkerPoint[] => (dx === 0 && dy === 0 ? points : points.map(([x, y, p]) => [x + dx, y + dy, p]))

export function moveDrawing(drawing: MarkerDrawing, dx: number, dy: number): MarkerDrawing {
  if (dx === 0 && dy === 0) return drawing
  return { ...drawing, strokes: drawing.strokes.map((s) => ({ ...s, points: movePoints(s.points, dx, dy) })) }
}

// The handwritten font met most often among the slide's texts; Kalam (it has Polish letters) without one.
export function defaultFontForSlide(texts: readonly { slide: SlideId; fontFamily: string }[], slide: SlideId): string {
  const counts = new Map<string, number>()
  for (const t of texts) {
    if (t.slide !== slide || !isHandFont(t.fontFamily)) continue
    counts.set(t.fontFamily, (counts.get(t.fontFamily) ?? 0) + 1)
  }
  let best = DEFAULT_MARKER_FONT
  let most = 0
  for (const [font, n] of counts) {
    if (n > most) {
      best = font
      most = n
    }
  }
  return best
}

// Fonts without Polish letters: those letters fall back to another font.
const NO_POLISH = new Set(['Permanent Marker', 'Reenie Beanie'])
const POLISH = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/

export const lacksPolish = (font: string, texts: readonly string[]) => NO_POLISH.has(font) && texts.some((t) => POLISH.test(t))

export const MARKER_KIND = 'marker'
export const markerKind = (id: number) => `${MARKER_KIND}:${id}`
export const markerIdOf = (kind: string): number | null => (kind.startsWith(`${MARKER_KIND}:`) ? Number(kind.slice(MARKER_KIND.length + 1)) : null)
