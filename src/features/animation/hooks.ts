import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { STATIC_LAYER, type AnimationTrackId, type LayerState } from '../../core/animation/layers'
import { useHasPhotos, useHasRoute } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { iconLabel } from '../../components/place/placeLayout'
import { pointLook } from '../../utils/pointLook'
import type { PhotoMarker, Waypoint } from '../../types'
import { landingOpacity, presence, type Landing } from './model/photoCard'
import { selectHeadAt, selectPhotoStops } from './filmClock'
import { clamp01 } from '../../utils/math'
import { reachedAt, rideTime, type RideMoment } from './model/stops'
import { layerAt, photoAt, selectRideDuration, stretchOpacity, typedCount } from './model/timeline'
import { usePlayback } from './playback'

// The one place film time turns into riding time: whatever moves on the frame takes its moment from here.
export function useAtRideMoment<T>(animated: boolean, at: (moment: RideMoment) => T, still: T): T {
  const stops = useAppStore(selectPhotoStops)
  return usePlayback(useShallow((s) => (animated && s.previewing ? at(rideTime(stops, s.t)) : still)))
}

const useAtPreviewTime = <T,>(animated: boolean, at: (t: number) => T, still: T): T => useAtRideMoment(animated, (m) => at(m.t), still)

export function useAnimationHead(): number | null {
  const enabled = useAppStore((s) => s.animation.enabled)
  return useAtPreviewTime(enabled, useAppStore(selectHeadAt), null)
}

export function useAnimatedLayer(track: AnimationTrackId): LayerState {
  const settings = useAppStore((s) => s.animation)
  return useAtPreviewTime(settings.enabled, (t) => layerAt(settings, track, t), STATIC_LAYER)
}

// Only a collage animates its photos; next to a route they stay put.
export function useAnimatedPhoto(order: number, count: number): LayerState {
  const settings = useAppStore((s) => s.animation)
  const collage = useAppStore((s) => s.mode === 'collage')
  return useAtPreviewTime(settings.enabled && collage, (t) => photoAt(settings, order, count, t), STATIC_LAYER)
}

export function useTypedText(length: number, cps: number): number {
  const enabled = useAppStore((s) => s.animation.enabled)
  const clip = useAppStore((s) => s.animation.clips.header)
  return useAtPreviewTime(enabled, (t) => typedCount(clip, t, cps, length), length)
}

export function useCanAnimate(): boolean {
  const hasRoute = useHasRoute()
  const hasPhotos = useHasPhotos()
  const collage = useAppStore((s) => s.mode === 'collage')
  return collage ? hasPhotos : hasRoute
}

// Share of the visible range a place takes to fade in once the line has reached it.
const POINT_FADE_SHARE = 0.03

export function useAnimatedPoint(trackPos: number): LayerState {
  const settings = useAppStore((s) => s.animation)
  const range = useAppStore((s) => s.range)
  const headAt = useAppStore(selectHeadAt)
  return useAtPreviewTime(
    settings.enabled,
    (t) => {
      const head = headAt(t)
      if (head == null) return STATIC_LAYER
      if (!settings.syncWaypoints) return layerAt(settings, 'waypoints', t)
      const fade = Math.max(1, (range.end - range.start) * POINT_FADE_SHARE)
      // Places too near the end start earlier, so they are whole when the line stops.
      const opacity = clamp01((head - Math.min(trackPos, range.end - fade)) / fade)
      return opacity >= 1 ? STATIC_LAYER : { opacity, offsetY: 0 }
    },
    STATIC_LAYER,
  )
}

export function useAnimatedStretch(startIdx: number, endIdx: number): number {
  const settings = useAppStore((s) => s.animation)
  const range = useAppStore((s) => s.range)
  const headAt = useAppStore(selectHeadAt)
  const total = useAppStore(selectRideDuration)
  const [from, to] = useMemo(() => {
    const at = (pos: number) => reachedAt({ settings, total, headAt }, pos)
    return settings.enabled ? [at(Math.max(startIdx, range.start)), at(Math.min(endIdx, range.end))] : [0, 0]
  }, [settings, total, headAt, startIdx, endIdx, range])
  return useAtPreviewTime(settings.enabled, (t) => (headAt(t) == null ? 1 : stretchOpacity(from, to, t)), 1)
}

export function useCountingHead(): number | null {
  const head = useAnimationHead()
  const count = useAppStore((s) => s.animation.countStats)
  return count ? head : null
}

export function useAnimationGhost(): boolean {
  const previewing = usePlayback((s) => s.previewing)
  return useAppStore((s) => s.animation.enabled && s.animation.ghost) && previewing
}

// The stop under way on the frame.
export function usePhotoStop() {
  const enabled = useAppStore((s) => s.animation.enabled)
  const stops = useAppStore(selectPhotoStops)
  return useAtRideMoment(enabled, ({ done, dt }) => (dt == null ? null : { index: done, dt, waypointId: stops[done].waypointId, seconds: stops[done].seconds }), null)
}

// A polaroid is a print too, so the photo simply becomes it; a place without a photo marker takes it back into its dot.
export function landingOf(waypoint: Waypoint, marker: PhotoMarker): Landing {
  if (marker === 'label' || iconLabel(waypoint)) return 'dot'
  return marker === 'polaroid' ? 'exact' : 'crossfade'
}

export function usePlacePhoto(waypointId: number): number | null {
  const enabled = useAppStore((s) => s.animation.enabled)
  const stops = useAppStore(selectPhotoStops)
  const index = stops.findIndex((s) => s.waypointId === waypointId)
  const landing = useAppStore((s) => {
    const waypoint = index < 0 ? undefined : s.waypoints.find((w) => w.id === waypointId)
    return waypoint ? landingOf(waypoint, pointLook(waypoint, s.pointStyle).marker) : 'exact'
  })
  return useAtRideMoment(
    enabled && index >= 0,
    ({ done, dt }) => {
      if (done > index) return 1
      return done === index && dt != null ? landingOpacity(dt, stops[index].seconds, landing).marker : 0
    },
    null,
  )
}

export function useOthers(): number | null {
  const enabled = useAppStore((s) => s.animation.enabled)
  const stops = useAppStore(selectPhotoStops)
  const opacity = useAtRideMoment(enabled, ({ done, dt }) => (dt == null ? 1 : 1 - presence(dt, stops[done].seconds)), 1)
  return stops.length ? opacity : null
}
