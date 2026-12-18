import { applyTransform, pointAt, type Point2D } from '../../utils/geometry'
import type { RouteTransform, Waypoint } from '../../types'
import type { TrackRange } from './hit'

// What the drawn route is right now: its projected track, the transform it is drawn with (camera
// included) and the visible range. RouteGroup publishes it, so a drop or "spread the photos" works
// on exactly the route the user sees instead of deriving it a second time.
export interface RouteScene {
  projected: ArrayLike<number>
  transform: RouteTransform
  range: TrackRange
}

export const routeScene: { current: RouteScene | null } = { current: null }

export const isVisiblePlace = (wp: Waypoint, range: TrackRange) => wp.trackPos >= range.start && wp.trackPos <= range.end

// Where a place's dot sits, in the coordinates its label is drawn in (the first slide's content).
export function waypointAnchor(wp: Waypoint, scene: RouteScene): Point2D {
  return applyTransform(pointAt(scene.projected, wp.trackPos), scene.transform)
}

export function waypointAnchors(waypoints: Waypoint[], scene: RouteScene): { waypoint: Waypoint; anchor: Point2D }[] {
  return waypoints.filter((wp) => isVisiblePlace(wp, scene.range)).map((waypoint) => ({ waypoint, anchor: waypointAnchor(waypoint, scene) }))
}
