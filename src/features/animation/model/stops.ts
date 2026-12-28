import { clamp01 } from '../../../utils/math'
import type { Photo, RouteRange, Waypoint } from '../../../types'
import type { AnimationSettings } from '../types'

export const STOP_IN = 0.5
export const STOP_OUT = 0.5
export const DEFAULT_PHOTO_SECONDS = 1.2
export const MIN_PHOTO_SECONDS = 0.8
export const MAX_PHOTO_SECONDS = 5
// Riding seconds the line spends braking before a stop, and picking up speed after it; on film they take twice as long.
export const STOP_EASE = 0.15
// A camera close over a 3D model stops with the line, so it needs longer.
export const MODEL_STOP_EASE = 0.4

// Film time is what plays and gets exported; riding time leaves the stops out, and the bars, pacing and camera live on it.
export interface PhotoStop {
  waypointId: number
  // Riding time.
  at: number
  // Film seconds the line stands still: the photo coming in, held and going back.
  seconds: number
  // Riding seconds, shorter than STOP_EASE next to another stop or an end of the film.
  brake: number
  release: number
}

export interface RideMoment {
  t: number
  // Stops already over.
  done: number
  // Seconds into the stop under way, `stops[done]`; null while riding.
  dt: number | null
}

interface StopSource {
  settings: Pick<AnimationSettings, 'clips' | 'photoStopSeconds'>
  waypoints: readonly Waypoint[]
  photos: readonly Pick<Photo, 'id'>[]
  range: RouteRange
  // Riding length of the whole animation.
  total: number
  headAt: (t: number) => number | null
  ease?: number
}

// Rounding may leave the head a hair short of a place it has reached, and past a rest in the ride it may jump over it.
const REACHED = 1e-6

export function reachedAt({ settings, total, headAt }: Pick<StopSource, 'total' | 'headAt'> & { settings: Pick<AnimationSettings, 'clips'> }, trackPos: number): number {
  const { start, duration } = settings.clips.route
  const reached = (t: number) => (headAt(t) ?? -Infinity) >= trackPos - REACHED
  let lo = start
  let hi = Math.min(total, start + duration)
  if (reached(lo)) return lo
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (reached(mid)) hi = mid
    else lo = mid
  }
  return hi
}

// Places with a photo the film can stop at, switched off by hand or not, in the order the line reaches them.
export function stopPlaces(waypoints: readonly Waypoint[], photos: readonly Pick<Photo, 'id'>[], range: RouteRange): Waypoint[] {
  const ids = new Set(photos.map((p) => p.id))
  return waypoints
    .filter((w) => w.photoId !== undefined && ids.has(w.photoId) && w.trackPos >= range.start && w.trackPos <= range.end)
    .sort((a, b) => a.trackPos - b.trackPos || a.id - b.id)
}

export function photoStops(source: StopSource): PhotoStop[] {
  const { settings, waypoints, photos, range, total, ease = STOP_EASE } = source
  const places = stopPlaces(waypoints, photos, range).filter((w) => !w.filmStop?.off)
  const ats = places.map((w) => reachedAt(source, w.trackPos))
  return places.map((w, i) => ({
    waypointId: w.id,
    at: ats[i],
    seconds: STOP_IN + (w.filmStop?.seconds ?? settings.photoStopSeconds ?? DEFAULT_PHOTO_SECONDS) + STOP_OUT,
    brake: Math.min(ease, i > 0 ? (ats[i] - ats[i - 1]) / 2 : ats[i]),
    release: Math.min(ease, i < ats.length - 1 ? (ats[i + 1] - ats[i]) / 2 : Math.max(0, total - ats[i])),
  }))
}

export const stopSeconds = (stops: readonly PhotoStop[]): number => stops.reduce((sum, s) => sum + s.brake + s.seconds + s.release, 0)

// Even braking from full speed to none covers `ride` seconds of the ride in twice as many.
const braked = (film: number, ride: number) => (ride > 0 ? ride * (1 - (1 - clamp01(film / (2 * ride))) ** 2) : 0)
const brakedInverse = (part: number, ride: number) => (ride > 0 ? 2 * ride * (1 - Math.sqrt(1 - clamp01(part / ride))) : 0)

export function rideTime(stops: readonly PhotoStop[], T: number): RideMoment {
  // Seconds the stops passed so far have added.
  let added = 0
  for (let i = 0; i < stops.length; i++) {
    const { at, seconds, brake, release } = stops[i]
    const braking = at - brake + added
    if (T < braking) return { t: T - added, done: i, dt: null }
    if (T < braking + 2 * brake) return { t: at - brake + braked(T - braking, brake), done: i, dt: null }
    const dt = T - braking - 2 * brake
    if (dt < seconds) return { t: at, done: i, dt }
    if (dt < seconds + 2 * release) return { t: at + release - braked(2 * release - (dt - seconds), release), done: i + 1, dt: null }
    added += brake + seconds + release
  }
  return { t: T - added, done: stops.length, dt: null }
}

// Film moments halfway through each photo's time on the frame.
export function photoMoments(stops: readonly PhotoStop[]): number[] {
  let added = 0
  return stops.map(({ at, seconds, brake, release }) => {
    const start = at + added + brake
    added += brake + seconds + release
    return start + (STOP_IN + seconds - STOP_OUT) / 2
  })
}

export function showsPhoto(stops: readonly PhotoStop[], T: number): boolean {
  const { done, dt } = rideTime(stops, T)
  return dt != null && dt >= STOP_IN && dt <= stops[done].seconds - STOP_OUT
}

// The first film moment that shows a riding moment.
export function filmTime(stops: readonly PhotoStop[], t: number): number {
  let added = 0
  for (const { at, seconds, brake, release } of stops) {
    if (t <= at - brake) return t + added
    if (t <= at) return at - brake + added + brakedInverse(t - (at - brake), brake)
    if (t < at + release) return at + brake + seconds + added + 2 * release - brakedInverse(at + release - t, release)
    added += brake + seconds + release
  }
  return t + added
}

// A place that stops like all the others carries nothing.
export function withFilmStop(waypoint: Waypoint, patch: { off?: true; seconds?: number }): Waypoint['filmStop'] {
  const { off, seconds } = { ...waypoint.filmStop, ...patch }
  return off || seconds !== undefined ? { ...(off ? { off } : null), ...(seconds !== undefined ? { seconds } : null) } : undefined
}
