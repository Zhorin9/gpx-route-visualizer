import { fitMercator, projectWithFit, type MercatorFit } from '../../utils/gpx'
import { clippedToBox, convexHull, frameOutline, grown } from './shape'
import type { WindowFrame } from '../../core/model/mapSticker'
import type { LonLat } from './countries'
import type { GpxPoint, RoutePart } from '../../types'

export const BORDER = 0.022

export interface StickerLeg {
  id: number
  points: number[]
  dashed: boolean
  inFocus: boolean
}

export interface StickerLayout {
  H: number
  fit: MercatorFit
  outlines: number[][]
  // Lines between the regions of an area shape, drawn over the land (not part of the fit).
  innerBorders: number[][]
  legs: StickerLeg[]
  clip: 'none' | 'box' | 'outline'
  start: number[]
  focusLo: number
  focusHi: number
  at: (index: number) => number[]
}

interface LayoutInput {
  points: GpxPoint[]
  lo: number
  hi: number
  day: RoutePart | undefined
  parts: RoutePart[]
  W: number
  margin: number
  areaRings: LonLat[][] | null
  innerBorders?: LonLat[][] | null
  zoom: number
  window: { frame: WindowFrame; pan: { x: number; y: number } } | null
}

export const WINDOW_PAN_LIMIT = 0.5
const CIRCLE_CORNER = (1 - Math.SQRT1_2) / 2
export const MARGIN_LIMIT = 0.4
// Shares of the box's short side: padding is as asked up to the first, and never passes the second.
const PADDING_AS_ASKED = 0.25
const PADDING_LIMIT = 0.4

// A wide margin is eased into the room the box has: padding on both sides must leave the route some.
function marginRoom(W: number, side: number, margin: number): { padding: number; grow: number } {
  const asked = (m: number) => W * (m + BORDER) * 1.4
  const raw = asked(margin)
  const knee = side * PADDING_AS_ASKED
  if (raw <= knee) return { padding: raw, grow: W * margin }
  const share = Math.min(1, (raw - knee) / (asked(MARGIN_LIMIT) - knee))
  const padding = knee + (side * PADDING_LIMIT - knee) * share
  return { padding, grow: (W * margin * padding) / raw }
}

function zoomedAround(fit: MercatorFit, W: number, H: number, zoom: number, centre: { x: number; y: number }): MercatorFit {
  return { scale: fit.scale * zoom, x0: fit.x0 + centre.x / fit.scale - W / (2 * fit.scale * zoom), y0: fit.y0 + centre.y / fit.scale - H / (2 * fit.scale * zoom) }
}

function zoomedInside(fit: MercatorFit, W: number, H: number, zoom: number, centre: { x: number; y: number }): MercatorFit {
  if (zoom <= 1) return fit
  const zoomed = zoomedAround(fit, W, H, zoom, centre)
  const viewW = W / zoomed.scale
  const viewH = H / zoomed.scale
  return {
    scale: zoomed.scale,
    x0: Math.min(fit.x0 + W / fit.scale - viewW, Math.max(fit.x0, zoomed.x0)),
    y0: Math.min(fit.y0 + H / fit.scale - viewH, Math.max(fit.y0, zoomed.y0)),
  }
}

function centreOf(flat: ArrayLike<number>): { x: number; y: number } {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (let i = 0; i < flat.length; i += 2) {
    minX = Math.min(minX, flat[i]); maxX = Math.max(maxX, flat[i])
    minY = Math.min(minY, flat[i + 1]); maxY = Math.max(maxY, flat[i + 1])
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }
}

const asPoints = (ring: LonLat[]): GpxPoint[] => ring.map(([lon, lat]) => ({ lat, lon, ele: 0, time: null }))

function boxHeight(shapePoints: GpxPoint[], W: number): number {
  const unit = projectWithFit(shapePoints, { scale: 1, x0: 0, y0: 0 })
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (let i = 0; i < unit.length; i += 2) {
    minX = Math.min(minX, unit[i]); maxX = Math.max(maxX, unit[i])
    minY = Math.min(minY, unit[i + 1]); maxY = Math.max(maxY, unit[i + 1])
  }
  return Math.round(W * Math.min(1.5, Math.max(0.6, (maxY - minY) / (maxX - minX || 1))))
}

export function stickerLayout({ points, lo, hi, day, parts, W, margin, areaRings, innerBorders, zoom, window }: LayoutInput): StickerLayout | null {
  const route = points.slice(lo, hi + 1)
  if (route.length < 2) return null
  const dayLo = day ? Math.max(lo, day.startIdx) : lo
  const dayHi = day ? Math.min(hi, day.endIdx) : hi
  const [focusLo, focusHi] = dayHi > dayLo ? [dayLo, dayHi] : [lo, hi]
  const rings = areaRings?.length ? areaRings : null
  const country = rings?.flatMap(asPoints) ?? null
  const shapePoints = country ?? points.slice(focusLo, focusHi + 1)
  const H = window?.frame === 'circle' ? W : boxHeight(shapePoints, W)
  const corner = window?.frame === 'circle' ? W * CIRCLE_CORNER : 0
  const room = marginRoom(W, Math.min(W, H) - corner * 2, margin)
  const padding = country ? W * BORDER * 1.4 : room.padding + corner
  const wholeShape = fitMercator(shapePoints, W, H, padding)
  const aim = day ? centreOf(projectWithFit(points.slice(focusLo, focusHi + 1), wholeShape)) : { x: W / 2, y: H / 2 }
  const fit = window
    ? zoomedAround(wholeShape, W, H, zoom, { x: aim.x + window.pan.x * W, y: aim.y + window.pan.y * H })
    : zoomedInside(wholeShape, W, H, zoom, aim)
  const flat = Array.from(projectWithFit(route, fit))
  const between = (a: number, b: number) => flat.slice((a - lo) * 2, (b - lo + 1) * 2)
  const fittedShapes = () =>
    rings ? rings.map((ring) => Array.from(projectWithFit(asPoints(ring), fit))) : [grown(convexHull(between(focusLo, focusHi)), room.grow * zoom).flat()]
  const outlines = window
    ? [frameOutline(window.frame, W, H)]
    : zoom > 1
      ? fittedShapes().map((outline) => clippedToBox(outline, W, H)).filter((outline) => outline.length >= 6)
      : fittedShapes()
  const clip = window ? 'outline' : zoom > 1 ? 'box' : 'none'
  const borders = innerBorders?.map((line) => Array.from(projectWithFit(asPoints(line), fit))) ?? []
  const legs = parts
    .map((part) => {
      const inFocus = !day || (part.startIdx >= day.startIdx && part.endIdx <= day.endIdx)
      const joinedToPrevious = !day || !inFocus
      return { part, inFocus, a: Math.max(lo, joinedToPrevious ? part.startIdx - 1 : part.startIdx), b: Math.min(hi, part.endIdx) }
    })
    .filter(({ a, b }) => b > a)
    .map(({ a, b, part, inFocus }) => ({ id: part.id, points: between(a, b), dashed: part.dashed, inFocus }))
  return { H, fit, outlines, innerBorders: borders, legs, clip, start: between(focusLo, focusLo), focusLo, focusHi, at: (index) => between(index, index) }
}
