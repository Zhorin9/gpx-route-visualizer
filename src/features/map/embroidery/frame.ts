import { FORMATS } from '../../../core/formats/registry'
import { EMBROIDERY_LOOKS, hoopAround, hoopClearance, strandWidth, type Circle, type EmbroideryLook } from '../../../core/model/embroidery'
import { embroideryOf } from '../../../core/model/map'
import { routeCircle, selectSeed, selectTrack } from '../../../store/derived'
import type { AppState } from '../../../store/types'
import type { RouteTransform } from '../../../types'
import { applyTransform } from '../../../utils/geometry'
import type { MercatorFit } from '../../../utils/gpx'
import { memoOne } from '../../../utils/memo'
import type { Pt } from '../../../utils/pen'
import { routeIn, sceneOf, shapeOf } from '../sketch/frame'
import type { SketchScene } from '../sketch/scatter'
import { embroideryLayout, type Motif } from './layout'

export type EmbroideryState = Pick<AppState, 'routeSource' | 'trackCache' | 'aspectKey' | 'slides' | 'map' | 'sketchLayers' | 'sketchExtras' | 'routeStyle' | 'routeTransform' | 'camera' | 'animation'>

export interface EmbroideryFrame {
  // null while the ground is being fetched, or when it couldn't be: bare cloth.
  motifs: Motif[] | null
  // Where the motifs are measured from, and the hoop, both on the card at rest.
  origin: Pt
  hoop: Circle | null
  // The card at rest, and as the camera shows it: the cloth comes nearer with everything on it.
  rest: RouteTransform
  view: RouteTransform
  width: number
  height: number
  look: EmbroideryLook
}

// Sewn anew only when the route has moved this far, so most moves only carry the stitches along.
const STEP = 240

const layoutOf = memoOne((scene: SketchScene, rivers: Pt[][] | undefined, route: Pt[], scaleX: number, scaleY: number, rotation: number, x0: number, y0: number, x1: number, y1: number, routeHalf: number, seed: number) =>
  embroideryLayout({ scene, rivers: rivers ?? [], route, turn: { scaleX, scaleY, rotation }, area: { x0, y0, x1, y1 }, routeHalf, seed }),
)

export function embroideryFrame(s: EmbroideryState, fit: MercatorFit | null, view: RouteTransform): EmbroideryFrame {
  const { w, h } = FORMATS[s.aspectKey]
  const width = w * s.slides.length
  const { palette, hoop } = embroideryOf(s.map)
  const points = selectTrack(s)?.points
  const seed = selectSeed(s)
  const route = points && fit ? routeIn(points, fit) : null
  const scene = sceneOf(s.sketchLayers[seed] && s.sketchExtras[seed], route, fit, Math.min(w, h), seed)
  const layers = s.sketchLayers[seed]
  const rest = s.routeTransform
  // A moving camera looks past the card, by at most half of it.
  const camera = s.slides.length === 1 && s.animation.enabled && s.camera.mode !== 'static'
  const past = camera ? Math.max(w, h) / 2 : 40
  const down = (v: number) => Math.floor(v / STEP) * STEP
  const up = (v: number) => Math.ceil(v / STEP) * STEP
  const motifs =
    scene && route && fit && layers
      ? layoutOf(scene, shapeOf(layers, route, fit, w, h)?.rivers, route, rest.scaleX, rest.scaleY, rest.rotation, down(-past - rest.x), down(-past - rest.y), up(width + past - rest.x), up(h + past - rest.y), strandWidth(s.routeStyle.coreWidth), seed)
      : null
  return {
    motifs,
    origin: [rest.x, rest.y],
    hoop: hoop && points && fit ? hoopOf(routeCircle(points, fit), rest, s.routeStyle.coreWidth) : null,
    rest,
    view,
    width,
    height: h,
    look: EMBROIDERY_LOOKS[palette],
  }
}

export function hoopOf(route: Circle, rest: RouteTransform, coreWidth: number): Circle {
  return hoopAround({ ...applyTransform(route, rest), r: route.r * Math.max(Math.abs(rest.scaleX), Math.abs(rest.scaleY)) }, hoopClearance(coreWidth))
}
