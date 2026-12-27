import { FORMATS } from '../../../core/formats/registry'
import { selectTrack } from '../../../store/derived'
import type { AppState } from '../../../store/types'
import { mercatorX, mercatorY, type MercatorFit } from '../../../utils/gpx'
import { boundsUnder } from '../paper/area'
import { sketchBbox, toLat, toLon, type Bbox } from './tiles'

// What is scattered past the area anyway.
export const SCENE_PAD = 0.15
// The area grows by whole steps, so most moves of the route fetch nothing and leave every tree where it stood.
const STEP = 0.25

// The ground a sketch needs: the route's surroundings, and more once the route is moved or shrunk so far that the
// card shows past them. It follows from the document alone, so a reopened project draws the same country.
export function sketchArea(s: Pick<AppState, 'routeSource' | 'trackCache' | 'aspectKey' | 'slides' | 'routeTransform'>, fit: MercatorFit | null): Bbox | null {
  const points = selectTrack(s)?.points
  if (!points || !fit) return null
  const own = sketchBbox(points)
  const [south, west, north, east] = own
  const [x0, y0, x1, y1] = [mercatorX(west), mercatorY(north), mercatorX(east), mercatorY(south)]
  const { w, h } = FORMATS[s.aspectKey]
  const view = boundsUnder(fit, s.routeTransform, 0, 0, w * s.slides.length, h)
  const side = Math.max(x1 - x0, y1 - y0)
  const past = [x0 - view.x0, y0 - view.y0, view.x1 - x1, view.y1 - y1]
  if (past.every((d) => d <= side * SCENE_PAD)) return own
  const [left, up, right, down] = past.map((d) => Math.max(0, Math.ceil(d / (side * STEP))) * side * STEP)
  // The world ends there.
  const END = 1 - 1e-9
  return [toLat(Math.max(y1, Math.min(END, y1 + down))), toLon(Math.min(x0, Math.max(0, x0 - left))), toLat(Math.min(y0, Math.max(0, y0 - up))), toLon(Math.max(x1, Math.min(END, x1 + right)))]
}
