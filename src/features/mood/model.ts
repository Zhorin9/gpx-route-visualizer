import { FACE_AT, FACE_MOOD, MAX_MOOD_POINTS, MIN_MOOD_POINTS, MOOD_GAP, type Mood, type MoodPoint, type MoodWord } from '../../core/model/mood'
import { clamp, clamp01 } from '../../utils/math'
import { memoOne } from '../../utils/memo'
import { type FigureSource, type SeriesRoute } from '../../utils/series'
import i18n from '../../i18n'
import { autoCaption } from '../scenery/slide'

const SAMPLES = 240
// A flatter route is measured against this many metres, so a flat day isn't drawn as a mountain range.
const MIN_SPAN_M = 80

export interface MoodProfile {
  // Heights, 0-1, evenly spaced along the road.
  heights: number[]
  // Where along the route it is the highest, 0-1.
  peak: number
}

export const moodProfile = memoOne((route: SeriesRoute): MoodProfile => {
  const { cumKm, ele, totalKm } = route
  const metres: number[] = []
  let i = 0
  for (let s = 0; s < SAMPLES; s++) {
    const km = (s / (SAMPLES - 1)) * totalKm
    while (i < cumKm.length - 1 && cumKm[i] < km) i++
    // Between two far points the ground slopes; a jump over a day's end has no length to slope on.
    const before = Math.max(0, i - 1)
    const gap = cumKm[i] - cumKm[before]
    const height = gap > 0 ? ele[i] + ((ele[before] - ele[i]) * (cumKm[i] - km)) / gap : ele[i]
    const known = Number.isFinite(height) ? height : ele[i]
    metres.push(Number.isFinite(known) ? known : (metres[s - 1] ?? NaN))
  }
  const known = metres.filter(Number.isFinite)
  if (!known.length) return { heights: metres.map(() => 0), peak: 0.5 }
  const low = known.reduce((a, b) => Math.min(a, b))
  const high = known.reduce((a, b) => Math.max(a, b))
  const span = Math.max(high - low, MIN_SPAN_M)
  return { heights: metres.map((m) => (Number.isFinite(m) ? (m - low) / span : 0)), peak: Math.max(0, metres.indexOf(high)) / (SAMPLES - 1) }
})

// Bright at the start, lowest on the way up, highest at the top.
const startingPoints = memoOne((route: SeriesRoute): MoodPoint[] => {
  const { peak } = moodProfile(route)
  const top = clamp(peak, 0.3, 0.8)
  const ats = [0, top * 0.4, top * 0.82, top, 1]
  const moods = [0.55, 0.85, 0.12, 0.95, 0.75]
  return ats.map((at, i) => ({ id: i + 1, at, mood: moods[i], face: i > 0 }))
})

export const pointsOf = (mood: Mood | undefined, route: SeriesRoute): MoodPoint[] => mood?.points ?? startingPoints(route)

// How far along the route two points must stand: faces at a like height side by side, one well above the other closer.
function reach(a: MoodPoint, b: MoodPoint): number {
  const rise = Math.abs(a.mood - b.mood) / FACE_MOOD
  return !a.face || !b.face || rise >= 1 ? MOOD_GAP : Math.max(MOOD_GAP, FACE_AT * Math.sqrt(1 - rise * rise))
}

// The place nearest to the one asked for at that very height, between the neighbours and off every face; null when there is none.
function roomFor(points: MoodPoint[], i: number, at: number, mood: number): MoodPoint | null {
  const point = { ...points[i], mood }
  const from = points.slice(0, i).reduce((max, p) => Math.max(max, p.at + reach(p, point)), 0)
  const to = points.slice(i + 1).reduce((min, p) => Math.min(min, p.at - reach(p, point)), 1)
  // Squeezed exactly between two faces, rounding must not say there is no room.
  return from - to > 1e-9 ? null : { ...point, at: clamp(at, from, to) }
}

const MOOD_STEP = 0.01

// A point stays between its neighbours, so the curve never turns back, and slides round a face in its way.
export function movePoint(points: MoodPoint[], id: number, at: number, mood: number): MoodPoint[] {
  const i = points.findIndex((p) => p.id === id)
  if (i < 0) return points
  const wanted = clamp01(mood)
  let moved = roomFor(points, i, at, wanted)
  for (let off = MOOD_STEP; !moved && off <= 1; off += MOOD_STEP) {
    for (const m of [wanted - off, wanted + off]) if (!moved && m >= 0 && m <= 1) moved = roomFor(points, i, at, m)
  }
  // In a crowd the only room may be where it stands. Points saved too close to part can still go up and down.
  const placed = moved ?? roomFor(points, i, points[i].at, points[i].mood) ?? { ...points[i], mood: wanted }
  return points.map((p, k) => (k === i ? placed : p))
}

// Without a face when there is no room for one, so the curve keeps its shape.
export function addPoint(points: MoodPoint[], at: number, mood: number): MoodPoint[] {
  if (points.length >= MAX_MOOD_POINTS || points.some((p) => Math.abs(p.at - at) < MOOD_GAP)) return points
  const id = 1 + points.reduce((max, p) => Math.max(max, p.id), 0)
  const point = { id, at: clamp01(at), mood: clamp01(mood), face: true }
  const next = [...points, point].sort((a, b) => a.at - b.at)
  const i = next.indexOf(point)
  next[i] = roomFor(next, i, point.at, point.mood) ?? { ...point, face: false }
  return next
}

export function toggleFace(points: MoodPoint[], id: number): MoodPoint[] {
  const next = points.map((p) => (p.id === id ? { ...p, face: !p.face } : p))
  const point = next.find((p) => p.id === id)
  return point?.face ? movePoint(next, id, point.at, point.mood) : next
}

export const removePoint = (points: MoodPoint[], id: number): MoodPoint[] => (points.length <= MIN_MOOD_POINTS ? points : points.filter((p) => p.id !== id))

// The middle of the widest gap, on the curve: a new point changes nothing until it is moved.
export function widestGap(points: MoodPoint[]): { at: number; mood: number } {
  const stops = [...(points[0].at > MOOD_GAP ? [0] : []), ...points.map((p) => p.at), ...(points[points.length - 1].at < 1 - MOOD_GAP ? [1] : [])]
  let best = 0
  for (let i = 1; i < stops.length - 1; i++) if (stops[i + 1] - stops[i] > stops[best + 1] - stops[best]) best = i
  const at = (stops[best] + stops[best + 1]) / 2
  return { at, mood: moodAt(points, at) }
}

// Monotone cubic: smooth, yet never above or below the points it joins.
export function moodAt(points: MoodPoint[], at: number): number {
  const last = points.length - 1
  if (at <= points[0].at) return points[0].mood
  if (at >= points[last].at) return points[last].mood
  const i = points.findIndex((_, k) => k < last && at <= points[k + 1].at)
  const slope = (k: number) => (points[k + 1].mood - points[k].mood) / Math.max(1e-6, points[k + 1].at - points[k].at)
  const tangent = (k: number) => {
    // At the frame's edge the line runs straight on; a point pulled inward meets the flat stretch beside it.
    if (k === 0) return points[0].at > 0 ? 0 : slope(0)
    if (k === last) return points[last].at < 1 ? 0 : slope(last - 1)
    const a = slope(k - 1)
    const b = slope(k)
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }
  const width = points[i + 1].at - points[i].at || 1e-6
  const t = (at - points[i].at) / width
  const u = 1 - t
  return clamp01(points[i].mood * (1 + 2 * t) * u * u + tangent(i) * width * t * u * u + points[i + 1].mood * t * t * (3 - 2 * t) - tangent(i + 1) * width * t * t * u)
}

export const autoTitle = () => i18n.t('mood.autoTitle')

export const isHidden = (mood: Mood | undefined, word: MoodWord) => !!mood?.hide?.includes(word)

export function moodWords(mood: Mood | undefined, source: FigureSource): Record<MoodWord, string> {
  return {
    title: isHidden(mood, 'title') ? '' : mood?.title?.trim() || autoTitle(),
    caption: isHidden(mood, 'caption') ? '' : mood?.caption?.trim() || autoCaption(source),
  }
}
