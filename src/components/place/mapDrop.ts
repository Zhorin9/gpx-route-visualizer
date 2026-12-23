import { routeHitAt } from '../../core/route/hit'
import { isVisiblePlace, routeScene, waypointAnchor, type RouteScene } from '../../core/route/scene'
import { fromBox } from '../../utils/wrappers'
import type { ContentBox } from '../../utils/wrappers/box'
import type { Box, Point2D } from '../../utils/geometry'
import type { Photo, PointStyle, Waypoint } from '../../types'
import { labelBox, placeLayout } from './placeLayout'
import { pointLook } from '../../utils/pointLook'

// Screen pixels: how near the route a photo must be let go of, and the slack around a place's photo.
export const ROUTE_DROP_RADIUS = 24
const PLACE_DROP_PAD = 8
// A place with neither photo nor name is its dot alone.
const DOT_RADIUS = 14

// In the first slide's content coordinates, where the route and the place labels are drawn.
export type MapDropTarget = { kind: 'place'; id: number; box: Box } | { kind: 'route'; pos: number; at: Point2D }

export function sameTarget(a: MapDropTarget | null, b: MapDropTarget | null): boolean {
  if (!a || !b) return a === b
  if (a.kind === 'place' && b.kind === 'place') return a.id === b.id && a.box.x === b.box.x && a.box.y === b.box.y && a.box.w === b.box.w && a.box.h === b.box.h
  if (a.kind === 'route' && b.kind === 'route') return a.pos === b.pos
  return false
}

// The label's box on the first slide's content: the dot plus dx/dy plus the photo and name.
export function placeBox(waypoint: Waypoint, anchor: Point2D, photo: Photo | undefined, style: PointStyle): Box {
  const box = labelBox(placeLayout(waypoint, photo, pointLook(waypoint, style)), waypoint)
  if (!box) return { x: anchor.x - DOT_RADIUS, y: anchor.y - DOT_RADIUS, w: DOT_RADIUS * 2, h: DOT_RADIUS * 2 }
  return { x: anchor.x + waypoint.dx + box.x, y: anchor.y + waypoint.dy + box.y, w: box.w, h: box.h }
}

interface DropState {
  waypoints: Waypoint[]
  photos: Photo[]
  pointStyle: PointStyle
}

// What a photo let go of at a stage point lands on: a place (its photo is swapped) before the route
// (a new place there). Slides' photo frames are checked before this, by the caller.
export function dropOnMap(s: DropState, at: Point2D, box: ContentBox | null, w: number, h: number, previewScale: number, scene: RouteScene | null = routeScene.current): MapDropTarget | null {
  if (!scene) return null
  const p = box ? fromBox(box, w, h, at.x, at.y) : at
  // Content is shrunk into the wrapper's box: screen pixels count for more in its coordinates.
  const unit = 1 / previewScale / (box ? box.w / w : 1)
  const pad = PLACE_DROP_PAD * unit
  // The last place is drawn on top, so it is the one a drop lands on.
  for (let i = s.waypoints.length - 1; i >= 0; i--) {
    const wp = s.waypoints[i]
    if (!isVisiblePlace(wp, scene.range)) continue
    const b = placeBox(wp, waypointAnchor(wp, scene), s.photos.find((ph) => ph.id === wp.photoId), s.pointStyle)
    if (p.x >= b.x - pad && p.x <= b.x + b.w + pad && p.y >= b.y - pad && p.y <= b.y + b.h + pad) return { kind: 'place', id: wp.id, box: b }
  }
  const hit = routeHitAt(p, scene.projected, scene.transform, scene.range, ROUTE_DROP_RADIUS * unit)
  return hit ? { kind: 'route', pos: hit.pos, at: { x: hit.x, y: hit.y } } : null
}
