import { clamp01 } from '../../../utils/math'
import { STATIC_LAYER, type AnimationTrackId, type LayerState } from '../../../core/animation/layers'
import { tracksFor, type AnimationSettings, type Entrance, type TrackClip } from '../types'
import type { ProjectMode } from '../../../types'

export const easeInOut = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2)
const easeOut = (p: number) => 1 - (1 - p) ** 3

const SLIDE_PX = 40
export function totalDuration(settings: Pick<AnimationSettings, 'clips' | 'endHold'>, tracks: AnimationTrackId[] = tracksFor(null)): number {
  return Math.max(...tracks.map((track) => settings.clips[track]).map((c) => c.start + c.duration)) + settings.endHold
}

// Without the stops at photos; the length of the film is selectDuration (filmClock.ts).
export const selectRideDuration = (s: { animation: AnimationSettings; mode: ProjectMode | null }) => totalDuration(s.animation, tracksFor(s.mode))

export function clipProgress(clip: TrackClip, t: number): number {
  if (clip.duration <= 0) return t >= clip.start ? 1 : 0
  return clamp01((t - clip.start) / clip.duration)
}

export function entranceState(entrance: Entrance, p: number): LayerState {
  if (p >= 1) return STATIC_LAYER
  const e = easeOut(p)
  return { opacity: e, offsetY: entrance === 'slide' ? (1 - e) * SLIDE_PX : 0 }
}

// Typing starts with the texts' bar and goes on at its own pace, whatever the bar's length.
export function typedCount(clip: TrackClip, t: number, cps: number, length: number): number {
  return Math.max(0, Math.min(length, Math.floor((t - clip.start) * cps)))
}

const STRETCH_FADE_S = 0.35
// A short climb goes by faster than its label can be read.
const STRETCH_MIN_S = 1.5

// `from`, `to`: when the line enters and leaves the stretch. Whole on entering, gone soon after leaving.
export function stretchOpacity(from: number, to: number, t: number): number {
  const leaving = Math.max(to, from + STRETCH_MIN_S)
  return clamp01(Math.min((t - from) / STRETCH_FADE_S + 1, 1 - (t - leaving) / STRETCH_FADE_S))
}

// The header and stats appear over their whole bar; the route's own bar is about drawing.
export function layerAt(settings: AnimationSettings, track: AnimationTrackId, t: number): LayerState {
  if (track === 'route') return STATIC_LAYER
  return entranceState(settings.entrance, clipProgress(settings.clips[track], t))
}

// Photos share the photos bar: each takes half of it to appear (all of it when alone), and
// they start evenly spread, so the last one ends with the bar.
export function photoAt(settings: AnimationSettings, order: number, count: number, t: number): LayerState {
  const { start, duration } = settings.clips.photos
  const each = count > 1 ? duration / 2 : duration
  const step = count > 1 ? (duration - each) / (count - 1) : 0
  return entranceState(settings.entrance, clipProgress({ start: start + order * step, duration: each }, t))
}
