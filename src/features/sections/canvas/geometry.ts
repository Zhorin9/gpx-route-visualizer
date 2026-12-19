import { splitLine, type RouteSegment } from '../../../core/route/geometry'
import { applyTransform, type IndexedLine, type Point2D } from '../../../utils/geometry'
import type { RouteTransform } from '../../../types'

// The part of a drawn line between two track positions; it keeps the line's own vertices, so it lies
// exactly on the route whatever smoothing, simplifying or schematic shape made them.
export function sliceLine(line: IndexedLine, from: number, to: number): IndexedLine {
  const [, after] = splitLine(line, from)
  const [inside] = splitLine(after, to)
  return inside
}

// Only what is already drawn: during the animation a section grows with the head.
export function drawnSlices(segments: RouteSegment[], from: number, to: number): IndexedLine[] {
  return segments
    .filter((s) => s.role === 'completed')
    .map((s) => sliceLine(s, from, to))
    .filter((l) => l.points.length >= 4)
}

// Every line counts here, ghosts too, so a label stays put while the head is behind it.
export function pointOnSegments(segments: RouteSegment[], pos: number): Point2D | null {
  for (const { points, positions } of segments) {
    const n = positions.length
    if (n < 2 || pos < positions[0] || pos > positions[n - 1]) continue
    let i = 0
    while (i + 2 < n && positions[i + 1] < pos) i++
    const span = positions[i + 1] - positions[i]
    const t = span > 0 ? (pos - positions[i]) / span : 0
    return { x: points[i * 2] + (points[i * 2 + 2] - points[i * 2]) * t, y: points[i * 2 + 1] + (points[i * 2 + 3] - points[i * 2 + 1]) * t }
  }
  return null
}

const runLength = (points: number[]) => {
  let length = 0
  for (let i = 2; i < points.length; i += 2) length += Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1])
  return length
}

// A drawn line cut into runs of one colour each; neighbouring runs share their joint so nothing gaps.
// A run shorter than `minLength` pixels takes the colour of the run before it (the first, of the one after).
export function colourRuns(line: IndexedLine, colourAt: (trackIdx: number) => string, minLength = 0): { points: number[]; colour: string }[] {
  const runs = rawColourRuns(line, colourAt)
  if (minLength <= 0 || runs.length < 2) return runs
  const merged: { points: number[]; colour: string }[] = []
  for (const run of runs) {
    const last = merged[merged.length - 1]
    if (last && (runLength(run.points) < minLength || last.colour === run.colour)) last.points.push(...run.points.slice(2))
    else if (last && runLength(last.points) < minLength) merged[merged.length - 1] = { colour: run.colour, points: [...last.points, ...run.points.slice(2)] }
    else merged.push({ colour: run.colour, points: [...run.points] })
  }
  return merged
}

function rawColourRuns(line: IndexedLine, colourAt: (trackIdx: number) => string): { points: number[]; colour: string }[] {
  const runs: { points: number[]; colour: string }[] = []
  const { points, positions } = line
  for (let i = 0; i < positions.length - 1; i++) {
    const colour = colourAt(Math.round((positions[i] + positions[i + 1]) / 2))
    const last = runs[runs.length - 1]
    if (last && last.colour === colour) last.points.push(points[i * 2 + 2], points[i * 2 + 3])
    else runs.push({ colour, points: [points[i * 2], points[i * 2 + 1], points[i * 2 + 2], points[i * 2 + 3]] })
  }
  return runs
}

// The box a section takes on the card, in card pixels: the projected track (one x, y pair per track point) moved
// like the route. Null when the section has no points.
export function sectionCardBox(flat: ArrayLike<number>, startIdx: number, endIdx: number, transform: RouteTransform): { x: number; y: number; w: number; h: number } | null {
  const last = Math.min(endIdx, Math.floor(flat.length / 2) - 1)
  if (last < startIdx || startIdx < 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = startIdx; i <= last; i++) {
    const p = applyTransform({ x: flat[i * 2], y: flat[i * 2 + 1] }, transform)
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}
