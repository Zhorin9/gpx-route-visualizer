import { FORMATS } from '../../core/formats/registry'
import { routeScene, waypointAnchors, type RouteScene } from '../../core/route/scene'
import i18n from '../../i18n'
import { useAppStore } from '../../store/useAppStore'
import { applyTransform, decimateIndexed, type Box } from '../../utils/geometry'
import { isRibbon } from '../../utils/layouts'
import { clamp } from '../../utils/math'
import type { AspectKey, CarouselKind, Photo, PointStyle, Slide, Waypoint } from '../../types'
import { iconLabel, labelBox, placeLayout } from './placeLayout'
import { pointLook } from '../../utils/pointLook'
import { spreadLabels, type SpreadItem } from './spread'

// Kept clear of the slide's edge even where the format has no safe zone.
const EDGE = 24

interface SpreadScope {
  photos: Photo[]
  pointStyle: PointStyle
  aspectKey: AspectKey
  slides: Slide[]
  carouselKind: CarouselKind
}

// A place has something to move when it shows a photo or a name.
export function hasLabel(wp: Waypoint, photos: Photo[]): boolean {
  return Boolean(iconLabel(wp)) || wp.text.trim() !== '' || photos.some((p) => p.id === wp.photoId)
}

// The slide a dot is on, less the safe zone: its label stays on that slide.
function slideBounds(s: SpreadScope, x: number): Box {
  const { w, h, safeZone } = FORMATS[s.aspectKey]
  const count = isRibbon(s.slides, s.carouselKind) ? s.slides.length : 1
  const i = clamp(Math.floor(x / w), 0, count - 1)
  const top = Math.max(EDGE, safeZone?.top ?? 0)
  const bottom = Math.max(EDGE, safeZone?.bottom ?? 0)
  const left = Math.max(EDGE, safeZone?.left ?? 0)
  const right = Math.max(EDGE, safeZone?.right ?? 0)
  return { x: i * w + left, y: top, w: w - left - right, h: h - top - bottom }
}

// The visible route in the labels' coordinates, thinned to what a label can tell apart.
function routeLine(scene: RouteScene): number[] {
  const { points } = decimateIndexed(scene.projected, Math.max(0, Math.floor(scene.range.start)), Math.ceil(scene.range.end), 2)
  const out: number[] = []
  for (let i = 0; i < points.length; i += 2) {
    const p = applyTransform({ x: points[i], y: points[i + 1] }, scene.transform)
    out.push(p.x, p.y)
  }
  return out
}

// The layout "spread the photos" gives the places: new label offsets, and how many still overlap.
export function spreadLayout(s: SpreadScope, scene: RouteScene, waypoints: Waypoint[]) {
  const items: SpreadItem[] = []
  for (const { waypoint, anchor } of waypointAnchors(waypoints, scene)) {
    if (!hasLabel(waypoint, s.photos)) continue
    const box = labelBox(placeLayout(waypoint, s.photos.find((p) => p.id === waypoint.photoId), pointLook(waypoint, s.pointStyle)), waypoint)
    if (box) items.push({ id: waypoint.id, anchor, box, dx: waypoint.dx, dy: waypoint.dy, bounds: slideBounds(s, anchor.x) })
  }
  return spreadLabels(items, routeLine(scene))
}

// Run on a click: one undo step (none when nothing moves), a toast saying what happened.
export function spreadPlaces() {
  const scene = routeScene.current
  if (!scene) return
  const store = useAppStore.getState()
  const { offsets, crowded } = spreadLayout(store, scene, store.waypoints)
  const moved = store.waypoints.filter((w) => {
    const o = offsets.get(w.id)
    return o && (o.dx !== w.dx || o.dy !== w.dy)
  }).length
  if (moved) store.spreadWaypointLabels(() => offsets)
  const message = crowded ? i18n.t('photosOnMap.spreadCrowded') : moved ? i18n.t('photosOnMap.spreadDone', { count: moved }) : i18n.t('photosOnMap.spreadNothing')
  store.showToast(message, moved ? 'undo' : undefined)
}
