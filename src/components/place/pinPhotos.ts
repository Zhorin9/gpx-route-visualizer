import { hasTrackTimes, type CameraClocks } from '../../utils/photoClock'
import { photoPlace } from '../../utils/series'
import type { GpxPoint, Photo, Slide, Waypoint } from '../../types'
import type { PhotoPin } from '../../store/types'

export type PinMiss = 'noTime' | 'noTrackTimes' | 'offRoute'

export interface PinPlan {
  pins: PhotoPin[]
  // Photos a place already shows: they are left where they are.
  already: number
  missed: Record<PinMiss, number>
  // Of the pins, the photos used on slides (past the first, which is the map itself).
  onSlides: Set<number>
}

// Which photos "pin the photos to the route" would put where, and why the others can't go.
export function planPins(photos: readonly Photo[], waypoints: readonly Waypoint[], slides: readonly Slide[], points: GpxPoint[] | null, clocks: CameraClocks): PinPlan {
  const placed = new Set(waypoints.flatMap((w) => (w.photoId == null ? [] : [w.photoId])))
  const onSlide = new Set(slides.slice(1).flatMap((s) => Object.values(s.slots).map((a) => a.photoId)))
  const timed = hasTrackTimes(points)
  const plan: PinPlan = { pins: [], already: 0, missed: { noTime: 0, noTrackTimes: 0, offRoute: 0 }, onSlides: new Set() }
  for (const photo of photos) {
    if (placed.has(photo.id)) {
      plan.already++
      continue
    }
    const geo = photo.geo
    const place = points ? photoPlace(points, geo, clocks) : null
    if (place && place.source !== 'manual') {
      plan.pins.push({ photoId: photo.id, trackPos: place.index, pinnedBy: place.source })
      if (onSlide.has(photo.id)) plan.onSlides.add(photo.id)
      continue
    }
    const gps = geo?.lat !== undefined && geo?.lon !== undefined
    if (geo?.time === undefined && !gps) plan.missed.noTime++
    else if (!gps && !timed) plan.missed.noTrackTimes++
    else plan.missed.offRoute++
  }
  // Along the route, so the new places come in the order of the trip.
  plan.pins.sort((a, b) => a.trackPos - b.trackPos)
  return plan
}
