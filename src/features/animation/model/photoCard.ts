import type { PlaceLayout } from '../../../components/place/placeLayout'
import { turn } from '../../../components/place/markers/tilt'
import type { PhotoCrop } from '../../../components/place/markers'
import type { Point2D } from '../../../utils/geometry'
import { clamp01 } from '../../../utils/math'
import { STOP_IN, STOP_OUT } from './stops'

// A photo on its way: a sheet turned about its middle, with the picture inside its edges. Numbers only, so any two blend.
export interface PhotoCard {
  x: number
  y: number
  rotation: number
  // The picture's box and the paper around it.
  w: number
  h: number
  left: number
  top: number
  right: number
  bottom: number
  // The picture's rounded corners: half its width makes a circle.
  corner: number
  // The crop, as at a place: offsets are shares of the picture's box.
  zoom: number
  offsetX: number
  offsetY: number
  shadowBlur: number
  shadowY: number
}

export const easeInOutCubic = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)

const PLAIN = { left: 0, top: 0, right: 0, bottom: 0, corner: 0, zoom: 1, offsetX: 0, offsetY: 0, shadowBlur: 0, shadowY: 0 }

const DOT_SIZE = 24
const PRINT_W = 0.76
const PRINT_H = 0.56
const PRINT_EDGE = 0.033
const PRINT_TILT = 3
const PRINT_ROOM = 14
// The photo grows by this much over the whole stop.
const DRIFT = 0.05
// The last part of the way back, where a card of another shape gives way to the marker.
const CROSSFADE_FROM = 0.7

export function dotCard(at: Point2D, photo: { width: number; height: number }): PhotoCard {
  const k = DOT_SIZE / Math.max(photo.width, photo.height)
  return { ...PLAIN, x: at.x, y: at.y, rotation: 0, w: photo.width * k, h: photo.height * k }
}

// The whole photo as a print, in the middle of what is free above `floor`; a tall one goes up under the app's own bar.
export function printCard(frame: { w: number; h: number; top: number; floor: number }, photo: { width: number; height: number }, index: number): PhotoCard {
  const edge = Math.min(frame.w, frame.h) * PRINT_EDGE
  const cos = Math.cos((PRINT_TILT * Math.PI) / 180)
  const sin = Math.sin((PRINT_TILT * Math.PI) / 180)
  // The leaning paper's height is the picture's share of it plus the edges'.
  const edges = edge * 2 * (cos + sin)
  const k = Math.min((frame.w * PRINT_W) / photo.width, (frame.h * PRINT_H) / photo.height, (frame.floor - PRINT_ROOM * 2 - edges) / (photo.height * cos + photo.width * sin))
  const w = photo.width * k
  const h = photo.height * k
  const half = (h * cos + w * sin + edges) / 2
  const y = Math.min((frame.top + frame.floor) / 2, frame.floor - PRINT_ROOM - half)
  return { ...PLAIN, x: frame.w / 2, y, rotation: index % 2 ? PRINT_TILT : -PRINT_TILT, w, h, left: edge, top: edge, right: edge, bottom: edge, shadowBlur: 36, shadowY: 14 }
}

// The photo over the whole frame, in the place's own crop; a pixel over each edge, so none of the map shows along it.
export function fullCard(frame: { w: number; h: number }, crop: PhotoCrop): PhotoCard {
  return { ...PLAIN, ...crop, x: frame.w / 2, y: frame.h / 2, rotation: 0, w: frame.w + 2, h: frame.h + 2 }
}

// Exactly where the place's own marker draws its photo; null for a place that shows none.
export function markerCard(at: Point2D, offset: { dx: number; dy: number }, marker: PlaceLayout['marker'], crop: PhotoCrop): PhotoCard | null {
  if (!marker) return null
  const { Marker, width, top, tilt } = marker
  const size = Marker.size(width)
  const picture = Marker.picture(width)
  const middle = turn({ x: size.w / 2, y: size.h / 2 }, Marker.defaultTilt ?? 0)
  return {
    x: at.x + offset.dx + middle.x,
    y: at.y + offset.dy + top + middle.y,
    rotation: Marker.defaultTilt === undefined ? 0 : tilt,
    w: picture.w,
    h: picture.h,
    left: picture.x,
    top: picture.y,
    right: size.w - picture.x - picture.w,
    bottom: size.h - picture.y - picture.h,
    corner: Marker.defaultTilt === undefined ? picture.w / 2 : 0,
    ...crop,
    shadowBlur: 10,
    shadowY: 3,
  }
}

function between(a: PhotoCard, b: PhotoCard, k: number): PhotoCard {
  const out = { ...a }
  for (const key of Object.keys(a) as (keyof PhotoCard)[]) out[key] = a[key] + (b[key] - a[key]) * k
  return out
}

const wayBack = (dt: number, seconds: number) => clamp01((dt - (seconds - STOP_OUT)) / STOP_OUT)

// 0-1: how far the photo is out on the frame; the rest of the design steps back by as much.
export function presence(dt: number, seconds: number): number {
  const back = wayBack(dt, seconds)
  return back > 0 ? 1 - easeInOutCubic(back) : easeInOutCubic(clamp01(dt / STOP_IN))
}

export function cardAt(dt: number, seconds: number, { from, shown, home }: { from: PhotoCard; shown: PhotoCard; home: PhotoCard }): PhotoCard {
  const out = presence(dt, seconds)
  const card = between(wayBack(dt, seconds) > 0 ? home : from, shown, out)
  const drift = 1 + DRIFT * (dt / seconds) * (wayBack(dt, seconds) > 0 ? out : 1)
  return { ...card, zoom: card.zoom * drift }
}

export type Landing = 'exact' | 'crossfade' | 'dot'

// Both are seen whole halfway through the crossfade, so the photo never turns see-through.
export function landingOpacity(dt: number, seconds: number, landing: Landing): { card: number; marker: number } {
  const appearing = clamp01(dt / 0.1)
  if (landing === 'exact') return { card: appearing, marker: 0 }
  if (landing === 'dot') return { card: Math.min(appearing, clamp01((seconds - dt) / 0.1)), marker: 0 }
  const k = clamp01((wayBack(dt, seconds) - CROSSFADE_FROM) / (1 - CROSSFADE_FROM))
  return { card: Math.min(appearing, clamp01((1 - k) * 2)), marker: clamp01(k * 2) }
}

export function captionOpacity(dt: number, seconds: number): number {
  return clamp01((dt - STOP_IN * 0.8) / 0.35) * (1 - clamp01((dt - (seconds - STOP_OUT) + 0.1) / 0.2))
}

export interface CaptionName {
  lines: string[]
  size: number
}

const MIN_NAME = 48

// One line as large as fits, down to 48 px; then two lines, which may shrink as far as they have to.
export function captionName(text: string, base: number, maxWidth: number, widthAt: (line: string, size: number) => number): CaptionName {
  const name = text.replace(/\s+/g, ' ').trim()
  if (!name) return { lines: [], size: 0 }
  const fitted = (line: string, size: number) => Math.min(size, Math.floor((size * maxWidth) / Math.max(1, widthAt(line, size))))
  const single = fitted(name, base)
  const words = name.split(' ')
  if (single >= Math.min(MIN_NAME, base) || words.length < 2) return { lines: [name], size: single }
  const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')])
  const widest = (lines: string[]) => Math.max(...lines.map((l) => widthAt(l, MIN_NAME)))
  const lines = splits.reduce((best, s) => (widest(s) < widest(best) ? s : best))
  return { lines, size: Math.min(...lines.map((l) => fitted(l, MIN_NAME))) }
}
