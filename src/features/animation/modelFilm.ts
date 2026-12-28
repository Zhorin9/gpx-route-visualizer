import { filmModel } from '../../store/sceneryData'
import type { AppState } from '../../store/types'
import { DEFAULT_CAMERA, type CameraSettings } from '../camera/model/camera'
import { DEFAULT_MODEL_ZOOM } from '../camera/model/modelCamera'
import { DEFAULT_ANIMATION, type AnimationSettings, type TrackClip } from './types'

type Clips = AnimationSettings['clips']

const RIDE: TrackClip = { start: 4, duration: 9 }
const TEXTS_AFTER_S = 1.2
const TEXTS_S = 0.9

const endOf = ({ start, duration }: TrackClip) => start + duration

export const textsLast = ({ header, stats, route }: Clips) => Math.min(header.start, stats.start) >= endOf(route) - 0.001

export function withTextsLast(clips: Clips, last: boolean): Clips {
  const { header, stats } = DEFAULT_ANIMATION.clips
  if (!last) return { ...clips, header, stats }
  const texts = { start: endOf(clips.route) + TEXTS_AFTER_S, duration: TEXTS_S }
  return { ...clips, header: texts, stats: texts }
}

// Texts that come after the ride keep their distance from it when the ride's bar changes.
export function keepTextsLast(before: Clips, after: Clips): Clips {
  if (!textsLast(before)) return after
  const by = endOf(after.route) - endOf(before.route)
  const moved = (clip: TrackClip) => ({ ...clip, start: clip.start + by })
  return { ...after, header: moved(after.header), stats: moved(after.stats) }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const FILM_CLIPS = withTextsLast({ ...DEFAULT_ANIMATION.clips, route: RIDE, waypoints: RIDE }, true)
const FILM_CAMERA: Partial<CameraSettings> = { mode: 'flyover', zoom: DEFAULT_MODEL_ZOOM }

type Film = Pick<AppState, 'animation' | 'camera'>

// The timing and the camera a model looks best in; whatever the person has already set stays.
export function withModelFilm({ animation, camera }: Film): Film {
  const untouched = same(animation.clips, DEFAULT_ANIMATION.clips) && animation.endHold === DEFAULT_ANIMATION.endHold
  const fresh = Object.entries(FILM_CAMERA).filter(([key]) => same(camera[key as keyof CameraSettings], DEFAULT_CAMERA[key as keyof CameraSettings]))
  return {
    animation: untouched ? { ...animation, clips: FILM_CLIPS } : animation,
    camera: { ...camera, ...Object.fromEntries(fresh) },
  }
}

// The camera has room over a model only in a single picture.
export const filmsModel = (s: AppState) => s.slides.length === 1 && filmModel(s) !== null

// A film that gains or loses its model gets the timing of the other kind, unless the person has set their own:
// on a flat map the model's opening would be seconds of a picture standing still.
export function followModel(s: AppState, patch: Partial<AppState>): Partial<AppState> {
  if (!s.animation.enabled || patch.animation || patch.camera) return patch
  const next = { ...s, ...patch }
  const has = filmModel(next) !== null
  if (has === (filmModel(s) !== null)) return patch
  if (has) return next.slides.length === 1 ? { ...patch, ...withModelFilm(next) } : patch
  return same(s.animation.clips, FILM_CLIPS) ? { ...patch, animation: { ...s.animation, clips: DEFAULT_ANIMATION.clips } } : patch
}
