import type { GpxPoint, RouteRange } from '../../types'

// A stretch of the route the user picked out: a climb, a gravel road, a day. Indices are on the
// whole, untrimmed track, as a Climb's are.
export type SectionStyle = 'color' | 'glow' | 'thick' | 'grade'
export type SectionLabelVariant = 'plate' | 'legend' | 'minimal'
export type SectionLabelField = 'distance' | 'gain' | 'grade' | 'category' | 'summit' | 'time' | 'vam'
export type SummitKind = 'pass' | 'saddle' | 'peak' | 'hut' | 'viewpoint'
// osm: found on the map; user: typed; auto: nothing found yet, a fallback is shown.
export type SectionNameSource = 'osm' | 'user' | 'auto'

export interface TrackSection {
  id: number
  startIdx: number
  endIdx: number
  name: string
  nameSource: SectionNameSource
  osm?: { kind: SummitKind }
  color: string
  style: SectionStyle
  label: boolean
  labelVariant: SectionLabelVariant
  labelFields: SectionLabelField[]
  // The label's size against the default (1); absent on sections made before it could change.
  labelScale?: number
  // The stroke's width against the style's own (1).
  lineScale?: number
  // Where the label's centre stands off the middle of the section, in frame pixels; until it is
  // dragged, the label stands away from the route on its outer side.
  labelOffset?: { dx: number; dy: number }
}

export const MAX_SECTIONS = 6

// Map colours that never pass for the route's red: water, violet, graphite, deep relief, contour brown, teal.
export const SECTION_COLORS = ['#1d6fa5', '#6b4fa3', '#3d4549', '#2f6b3f', '#9a5b2e', '#14808a']

export const SCALE_MIN = 0.5
export const SCALE_MAX = 2

export const DEFAULT_LABEL_FIELDS: SectionLabelField[] = ['distance', 'gain', 'grade']

// Gradient bands in percent: below 3, 3-6, 6-9, 9-12, 12 and over. Hypsometric, as a map tints height:
// relief green to dark brown, no red, so a steep stretch never reads as the route.
export const GRADE_STEPS = [3, 6, 9, 12]
export const GRADE_COLORS = ['#6f9a4a', '#d2b33c', '#d98a2b', '#9a5b2e', '#5a3420']

export function gradeBand(pct: number): number {
  let band = 0
  while (band < GRADE_STEPS.length && pct >= GRADE_STEPS[band]) band++
  return band
}

export const gradeColor = (pct: number) => GRADE_COLORS[gradeBand(pct)]

// The first map colour not taken by another section and not too close to the route's own.
export function nextSectionColor(taken: string[], routeColor: string): string {
  const free = SECTION_COLORS.filter((c) => !taken.includes(c) && colorDistance(c, routeColor) > 70)
  return free[0] ?? SECTION_COLORS[taken.length % SECTION_COLORS.length]
}

function colorDistance(a: string, b: string): number {
  const rgb = (hex: string) => {
    const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  if (!/^#[0-9a-f]{6}/i.test(a) || !/^#[0-9a-f]{6}/i.test(b)) return Infinity
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(b)
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2)
}

export interface SectionStats {
  lengthKm: number
  // Net: top minus bottom, as detectClimbs counts it, so a climb added from the list keeps its figures.
  gainM: number
  avgGrade: number
  summitIdx: number
  summitEle: number
  // Moving through it, from the file's clock; null when the points carry no time.
  timeS: number | null
  // Metres climbed per hour; null without time or without a climb.
  vam: number | null
}

export function sectionStats(ele: ArrayLike<number>, cumKm: ArrayLike<number>, points: GpxPoint[], startIdx: number, endIdx: number): SectionStats | null {
  if (endIdx <= startIdx || endIdx >= cumKm.length) return null
  const lengthKm = cumKm[endIdx] - cumKm[startIdx]
  if (!(lengthKm > 0)) return null
  let summitIdx = startIdx
  for (let i = startIdx; i <= endIdx; i++) if (Number.isFinite(ele[i]) && !(ele[i] <= ele[summitIdx])) summitIdx = i
  const top = ele[endIdx]
  const bottom = ele[startIdx]
  const gainM = Number.isFinite(top) && Number.isFinite(bottom) ? top - bottom : 0
  const t0 = points[startIdx]?.time
  const t1 = points[endIdx]?.time
  const timeS = t0 != null && t1 != null && t1 > t0 ? (t1 - t0) / 1000 : null
  return {
    lengthKm,
    gainM,
    avgGrade: gainM / (lengthKm * 10),
    summitIdx,
    summitEle: Number.isFinite(ele[summitIdx]) ? ele[summitIdx] : NaN,
    timeS,
    vam: timeS && gainM > 0 ? gainM / (timeS / 3600) : null,
  }
}

// A section never crosses from one day into the next: it keeps the part its start is in.
// `breaks` are the first indices of days two onwards.
export function clipToBreaks(startIdx: number, endIdx: number, breaks: readonly number[]): [number, number] {
  let end = endIdx
  for (const b of breaks) if (b > startIdx && b <= end) end = b - 1
  return [startIdx, end]
}

// The part of a section inside the trimmed range, or null when it lies outside.
export function clipToRange(startIdx: number, endIdx: number, range: RouteRange): [number, number] | null {
  const start = Math.max(startIdx, range.start)
  const end = Math.min(endIdx, range.end)
  return end > start ? [start, end] : null
}

// After a day is removed: sections inside it go, later ones move back by its length.
export function shiftSections(sections: TrackSection[], removed: { startIdx: number; endIdx: number }): TrackSection[] {
  const length = removed.endIdx - removed.startIdx + 1
  return sections
    .filter((s) => s.endIdx < removed.startIdx || s.startIdx > removed.endIdx)
    .map((s) => (s.startIdx > removed.endIdx ? { ...s, startIdx: s.startIdx - length, endIdx: s.endIdx - length } : s))
}

export const SECTION_KIND = 'section'
