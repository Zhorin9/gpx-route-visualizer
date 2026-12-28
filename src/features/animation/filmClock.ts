import { filmModel, routeHidden } from '../../store/sceneryData'
import { dayBreaks, selectRouteDays, selectRouteParts, selectTrack, trackCumKm } from '../../store/derived'
import type { AppState } from '../../store/types'
import type { GpxTrack, Photo, RoutePart, RouteRange, Waypoint } from '../../types'
import { memoOne } from '../../utils/memo'
import { headFor, type Pace } from './model/pacing'
import { tripSchedule } from './model/schedule'
import { MODEL_STOP_EASE, STOP_EASE, photoStops, stopSeconds, type PhotoStop } from './model/stops'
import { clipProgress, selectRideDuration } from './model/timeline'
import type { AnimationSettings, TrackClip } from './types'

type HeadAt = (t: number) => number | null

const headAtFor = memoOne((track: GpxTrack | null, cumKm: Float64Array | null, range: RouteRange, breaks: readonly number[], parts: RoutePart[], pacing: Pace, clip: TrackClip): HeadAt => {
  if (!track || !cumKm || range.end <= range.start) return () => null
  const ctx = { track, cumKm, range, breaks, schedule: tripSchedule(parts) }
  return (t) => headFor(pacing, clipProgress(clip, t), ctx)
})

// Up close over a model an even ride with soft ends is calmer than one that speeds up half way.
const paceOf = (s: AppState): Pace => (s.animation.pacing === 'eased' && filmModel(s) ? 'steady' : s.animation.pacing)

// Where the line's head is at a riding time.
export function selectHeadAt(s: AppState): HeadAt {
  const track = selectTrack(s)
  const breaks = dayBreaks(selectRouteDays(s))
  return headAtFor(track, trackCumKm(track, breaks), s.range, breaks, selectRouteParts(s), paceOf(s), s.animation.clips.route)
}

const NO_STOPS: PhotoStop[] = []

const stopsFor = memoOne((settings: AnimationSettings, waypoints: Waypoint[], photos: Photo[], range: RouteRange, total: number, headAt: HeadAt, ease: number) =>
  photoStops({ settings, waypoints, photos, range, total, headAt, ease }),
)

// None in a carousel, as with the camera: the photo would cover one slide while the line runs on another.
export function selectPhotoStops(s: AppState): PhotoStop[] {
  if (!s.animation.photoStops || s.mode === 'collage' || s.slides.length > 1 || !selectTrack(s) || (routeHidden(s) && !filmModel(s))) return NO_STOPS
  return stopsFor(s.animation, s.waypoints, s.photos, s.range, selectRideDuration(s), selectHeadAt(s), filmModel(s) && s.camera.mode !== 'static' ? MODEL_STOP_EASE : STOP_EASE)
}

// Length of the film, stops included.
export const selectDuration = (s: AppState): number => selectRideDuration(s) + stopSeconds(selectPhotoStops(s))
