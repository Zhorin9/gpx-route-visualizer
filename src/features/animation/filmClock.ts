import { routeHidden } from '../../store/sceneryData'
import { dayBreaks, selectRouteDays, selectRouteParts, selectTrack, trackCumKm } from '../../store/derived'
import type { AppState } from '../../store/types'
import type { GpxTrack, Photo, RoutePart, RouteRange, Waypoint } from '../../types'
import { memoOne } from '../../utils/memo'
import { headFor } from './model/pacing'
import { tripSchedule } from './model/schedule'
import { photoStops, stopSeconds, type PhotoStop } from './model/stops'
import { clipProgress, selectRideDuration } from './model/timeline'
import type { AnimationSettings, PacingId, TrackClip } from './types'

type HeadAt = (t: number) => number | null

const headAtFor = memoOne((track: GpxTrack | null, cumKm: Float64Array | null, range: RouteRange, breaks: readonly number[], parts: RoutePart[], pacing: PacingId, clip: TrackClip): HeadAt => {
  if (!track || !cumKm || range.end <= range.start) return () => null
  const ctx = { track, cumKm, range, breaks, schedule: tripSchedule(parts) }
  return (t) => headFor(pacing, clipProgress(clip, t), ctx)
})

// Where the line's head is at a riding time.
export function selectHeadAt(s: AppState): HeadAt {
  const track = selectTrack(s)
  const breaks = dayBreaks(selectRouteDays(s))
  return headAtFor(track, trackCumKm(track, breaks), s.range, breaks, selectRouteParts(s), s.animation.pacing, s.animation.clips.route)
}

const NO_STOPS: PhotoStop[] = []

const stopsFor = memoOne((settings: AnimationSettings, waypoints: Waypoint[], photos: Photo[], range: RouteRange, total: number, headAt: HeadAt) =>
  photoStops({ settings, waypoints, photos, range, total, headAt }),
)

// None in a carousel, as with the camera: the photo would cover one slide while the line runs on another.
export function selectPhotoStops(s: AppState): PhotoStop[] {
  if (!s.animation.photoStops || s.mode === 'collage' || s.slides.length > 1 || !selectTrack(s) || routeHidden(s)) return NO_STOPS
  return stopsFor(s.animation, s.waypoints, s.photos, s.range, selectRideDuration(s), selectHeadAt(s))
}

// Length of the film, stops included.
export const selectDuration = (s: AppState): number => selectRideDuration(s) + stopSeconds(selectPhotoStops(s))
