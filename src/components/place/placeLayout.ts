import { seededRandom } from '../../utils/math'
import { konvaFontStyle } from '../../utils/fonts'
import { measureTextWidth } from '../../utils/measureText'
import type { Photo, PhotoMarker, PointStyle, Waypoint } from '../../types'
import type { Box } from '../../utils/geometry'
import type { LeaderElement } from './leader'
import { MARKER_WIDTHS, MARKERS, type Marker, type NameArea } from './markers'

export interface PinnedMarker {
  photo: Photo
  Marker: Marker
  width: number
  top: number
  tilt: number
}

export interface PlaceLayout {
  marker: PinnedMarker | null
  name: Box
  nameOnMarker: (NameArea & { top: number }) | null
  underlined: boolean
  leader: LeaderElement | null
}

const isNamed = (waypoint: Waypoint) => waypoint.text.trim() !== ''

function measureName(waypoint: Waypoint): Box {
  const lines = waypoint.text.split('\n')
  const widest = Math.max(...lines.map((line) => measureTextWidth(line, waypoint.fontFamily, waypoint.fontSize, konvaFontStyle(waypoint.fontFamily))))
  return { x: 0, y: 0, w: widest, h: lines.length * waypoint.fontSize }
}

export const DEFAULT_ICON_SIZE = 44

export const iconLabel = (waypoint: Waypoint) => (waypoint.kind === 'icon' && waypoint.iconAsLabel && waypoint.icon ? waypoint.icon : null)

// The look a place's photo is drawn with: the shared one, with this place's exception over it.
export const pointLook = (waypoint: Waypoint, shared: PointStyle): PointStyle => ({ ...shared, ...waypoint.look })

export const canTilt = (marker: PhotoMarker) => marker !== 'label' && MARKERS[marker].defaultTilt !== undefined

export const markerTilt = (style: PointStyle) => (canTilt(style.marker) ? (style.tilt ?? MARKERS[style.marker as Exclude<PhotoMarker, 'label'>].defaultTilt ?? 0) : 0)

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

export function placeLayout(waypoint: Waypoint, photo: Photo | undefined, style: PointStyle): PlaceLayout {
  const layout = layoutParts(waypoint, photo, style)
  return waypoint.leaderEnabled === false ? { ...layout, leader: null } : layout
}

// A box turned by `deg` around its centre, as the markers lean: the upright box around it.
function tilted(box: Box, deg: number): Box {
  if (!deg) return box
  const rad = (Math.abs(deg) * Math.PI) / 180
  const w = box.w * Math.cos(rad) + box.h * Math.sin(rad)
  const h = box.w * Math.sin(rad) + box.h * Math.cos(rad)
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }
}

// What the label covers, around its own origin (the dot plus dx/dy): the photo and the name beside it.
export function labelBox(layout: PlaceLayout, waypoint: Waypoint): Box | null {
  const parts: Box[] = []
  if (layout.marker) parts.push(tilted(layout.leader?.box ?? { x: 0, y: layout.marker.top, ...layout.marker.Marker.size(layout.marker.width) }, layout.marker.tilt))
  if (!layout.nameOnMarker && (iconLabel(waypoint) || isNamed(waypoint))) parts.push(layout.name)
  if (!parts.length) return null
  const minX = Math.min(...parts.map((b) => b.x))
  const minY = Math.min(...parts.map((b) => b.y))
  const maxX = Math.max(...parts.map((b) => b.x + b.w))
  const maxY = Math.max(...parts.map((b) => b.y + b.h))
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

function layoutParts(waypoint: Waypoint, photo: Photo | undefined, style: PointStyle): PlaceLayout {
  if (iconLabel(waypoint)) {
    const size = waypoint.iconSize ?? DEFAULT_ICON_SIZE
    const box = { x: 0, y: 0, w: size, h: size }
    return { marker: null, name: box, nameOnMarker: null, underlined: false, leader: { kind: 'text', box } }
  }
  const name = measureName(waypoint)
  if (!photo || style.marker === 'label') {
    return { marker: null, name, nameOnMarker: null, underlined: Boolean(photo) && isNamed(waypoint), leader: isNamed(waypoint) ? { kind: 'text', box: name } : null }
  }
  const Marker = MARKERS[style.marker]
  const width = MARKER_WIDTHS[style.size]
  const size = Marker.size(width)
  const top = -size.h - waypoint.fontSize * 0.4
  const tilt = markerTilt(style)
  const area = Marker.nameArea?.(width, tilt)
  return {
    marker: { photo, Marker, width, top, tilt },
    name,
    nameOnMarker: area ? { ...area, top } : null,
    underlined: false,
    leader: { kind: 'photo', box: { x: 0, y: top, ...size } },
  }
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
