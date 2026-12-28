import { routeRoom, type Circle } from '../core/model/embroidery'
import { enclosingCircle } from '../utils/geometry'
import { computeRangeStats, cumulativeDistanceKm, fitMercator, projectWithFit, splitIntoDays, type MercatorFit, type Span } from '../utils/gpx'
import { memoOne } from '../utils/memo'
import { routeSeed, wobble } from '../utils/pen'
import type { GpxPoint, GpxTrack, RoutePart, RouteRange, RouteSource, TrackDay } from '../types'

// Pure, memoized derivations shared by the canvas and the panel. Kept out of
// the store so heavy arrays aren't duplicated into state or history.

export interface JoinedTrack {
  track: GpxTrack
  parts: RoutePart[]
}

// The parts' points, end to end. A part whose points aren't cached (can't happen in a session,
// the cache only grows) is skipped rather than breaking the whole route.
export const joinTrack = memoOne((source: RouteSource | null, cache: Record<string, GpxPoint[]>): JoinedTrack | null => {
  if (!source) return null
  const points: GpxPoint[] = []
  const parts: RoutePart[] = []
  for (const part of source.parts) {
    const own = cache[part.sourceKey]
    if (!own?.length) continue
    parts.push({ ...part, startIdx: points.length, endIdx: points.length + own.length - 1 })
    for (const p of own) points.push(p)
  }
  return points.length ? { track: { name: source.name, points }, parts } : null
})

type SourceState = { routeSource: RouteSource | null; trackCache: Record<string, GpxPoint[]> }

const NO_PARTS: RoutePart[] = []

// Usable directly as zustand selectors: the result keeps its identity while the source doesn't change.
export const selectTrack = (s: SourceState): GpxTrack | null => joinTrack(s.routeSource, s.trackCache)?.track ?? null

export const seedOf = memoOne((points: GpxPoint[]) => routeSeed(points))

// Every seeded detail (grain, a pen's tremble) starts from the route, so a project looks the same each time.
export const selectSeed = (s: SourceState): number => {
  const points = selectTrack(s)?.points
  return points ? seedOf(points) : 1
}

export const selectRouteParts = (s: SourceState): RoutePart[] => joinTrack(s.routeSource, s.trackCache)?.parts ?? NO_PARTS

// Empty for a single file: one part is drawn in the route's own style, not as a day.
export const selectRouteDays = (s: SourceState): RoutePart[] => {
  const parts = joinTrack(s.routeSource, s.trackCache)?.parts
  return parts && parts.length > 1 ? parts : NO_PARTS
}

export const dayBreaks = memoOne((days: RoutePart[]) => days.slice(1).map((d) => d.startIdx))

export const trackCumKm = memoOne((track: GpxTrack | null, breaks: readonly number[]) =>
  track ? cumulativeDistanceKm(track.points, breaks) : null,
)

export const trackDays = memoOne((track: GpxTrack | null): TrackDay[] => (track ? splitIntoDays(track.points) : []))

// A planned leg's clock starts at a made-up moment, so passing midnight on it makes no second day.
export const recordedDays = (parts: RoutePart[], days: TrackDay[]) => (parts.length === 1 && parts[0].estimatedTime ? [] : days)

const ROUTE_PADDING = 80

// Fitted to a box at the frame's top-left corner (the whole carousel ribbon, or the route area),
// clear of the title and stats by `top` pixels and of the bottom safe zone by `bottom`.
// `hoop`: the room to leave between the route and an embroidery hoop, null without one; the route then fills a circle.
export const trackFit = memoOne((track: GpxTrack | null, boxW: number, boxH: number, top: number, bottom: number, hoop: number | null) => {
  if (!track) return null
  if (hoop == null) return fitMercator(track.points, boxW, boxH, ROUTE_PADDING, Math.max(ROUTE_PADDING, top), Math.max(ROUTE_PADDING, bottom))
  const own = worldCircle(track.points)
  const room = routeRoom(boxW, boxH, top, bottom, hoop)
  const scale = room.r / (own.r || 1e-9)
  return { scale, x0: own.x - room.x / scale, y0: own.y - room.y / scale }
})

const worldCircle = memoOne((points: GpxPoint[]): Circle => enclosingCircle(projectWithFit(points, { scale: 1, x0: 0, y0: 0 })))

// Around the whole route, before its own transform.
export const routeCircle = memoOne((points: GpxPoint[], fit: MercatorFit): Circle => {
  const { x, y, r } = worldCircle(points)
  return { x: (x - fit.x0) * fit.scale, y: (y - fit.y0) * fit.scale, r: r * fit.scale }
})

// `tremble` (pixels) draws the line by hand, as on the sketch map; it keeps every point's index.
export const projectTrack = memoOne((track: GpxTrack | null, boxW: number, boxH: number, top: number, bottom: number, hoop: number | null, tremble: number) => {
  const fit = trackFit(track, boxW, boxH, top, bottom, hoop)
  if (!track || !fit) return null
  const flat = projectWithFit(track.points, fit)
  return tremble ? wobble(flat, routeSeed(track.points) + 5000, tremble, tremble * 150) : flat
})

// Whether the range has any ground heights; a flight alone has none, so it shows no elevation profile.
export const selectGroundInRange = (s: SourceState & { range: RouteRange }): boolean =>
  selectRouteParts(s).some((p) => p.groundElevation !== false && p.startIdx <= s.range.end && p.endIdx >= s.range.start)

// Parts whose heights aren't the ground's (flights): stats and the profile count no climbing there.
export const flatSpans = memoOne((parts: RoutePart[]): Span[] => parts.filter((p) => p.groundElevation === false).map((p) => [p.startIdx, p.endIdx]))

export const rangeStats = memoOne((track: GpxTrack | null, range: RouteRange, breaks: readonly number[], parts: RoutePart[]) => {
  const cum = trackCumKm(track, breaks)
  if (!track || !cum) return null
  return {
    ...computeRangeStats(track.points, cum, range.start, range.end, breaks, flatSpans(parts)),
    estimatedTime: parts.some((p) => p.estimatedTime && p.startIdx <= range.end && p.endIdx >= range.start),
  }
})
