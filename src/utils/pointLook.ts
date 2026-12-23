import { seededRandom } from './math'
import type { PhotoMarker, PointStyle, Waypoint } from '../types'

// The look a place's photo is drawn with: the shared one, with this place's exception over it.
export const pointLook = (waypoint: Waypoint, shared: PointStyle): PointStyle => ({ ...shared, ...waypoint.look })

// How a marker leans until it is turned by hand; one left out cannot lean.
export const DEFAULT_TILT = { polaroid: -3, square: 0, film: 0 }

export const canTilt = (marker: PhotoMarker): marker is keyof typeof DEFAULT_TILT => marker in DEFAULT_TILT

export const markerTilt = (style: PointStyle) => (canTilt(style.marker) ? (style.tilt ?? DEFAULT_TILT[style.marker]) : 0)

// Sets fields of a place's own look. A field equal to what the place would show without it is dropped,
// an unset one too, and an empty look goes, so the place is again "as all the others".
export function withLook(waypoint: Waypoint, patch: Partial<PointStyle>, shared: PointStyle): Waypoint {
  const merged: Partial<PointStyle> = { ...waypoint.look, ...patch }
  const marker = merged.marker ?? shared.marker
  const look: Partial<PointStyle> = {}
  if (merged.marker !== undefined && merged.marker !== shared.marker) look.marker = merged.marker
  if (merged.size !== undefined && merged.size !== shared.size) look.size = merged.size
  if (merged.tilt !== undefined && merged.tilt !== markerTilt({ ...shared, marker })) look.tilt = merged.tilt
  const { look: _old, ...rest } = waypoint
  return Object.keys(look).length ? { ...rest, look } : rest
}

const SCATTER_MIN = 2
const SCATTER_MAX = 7

// Leans for the places with a photo, as if tossed on a table: 2–7° each, whole degrees,
// the neighbour along the route always the other way. Same seed, same leans.
export function scatterTilts(waypoints: Waypoint[], seed: number): Map<number, number> {
  const random = seededRandom(seed)
  const along = waypoints.filter((w) => w.photoId !== undefined).sort((a, b) => a.trackPos - b.trackPos)
  const firstSign = random() < 0.5 ? -1 : 1
  return new Map(along.map((w, i) => [w.id, (i % 2 ? -firstSign : firstSign) * Math.round(SCATTER_MIN + random() * (SCATTER_MAX - SCATTER_MIN))]))
}
