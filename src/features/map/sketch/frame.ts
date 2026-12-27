import { FORMATS } from '../../../core/formats/registry'
import { dayBreaks, rangeStats, selectRouteDays, selectRouteParts, selectSeed, selectTrack } from '../../../store/derived'
import { headerBottom } from '../../../core/stats/header'
import { memoOne } from '../../../utils/memo'
import { projectWithFit, type MercatorFit } from '../../../utils/gpx'
import type { AppState } from '../../../store/types'
import type { GpxPoint, RouteTransform } from '../../../types'
import { sketchPalette, type SketchFrame } from './draw'
import type { SketchLayers } from './tiles'
import type { Pt } from '../../../utils/pen'
import { sketchShape, type SketchShape } from './shape'
import { sketchScene, type SketchScene } from './scatter'
import type { SketchExtras } from './extras'

const routeIn = memoOne((points: GpxPoint[], fit: MercatorFit): Pt[] => {
  const flat = projectWithFit(points, fit)
  return Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]])
})

const shapeOf = memoOne((layers: SketchLayers | null | undefined, route: Pt[], fit: MercatorFit, w: number, h: number) =>
  layers ? sketchShape(layers, fit, route, w, h) : null,
)

const sceneOf = memoOne((extras: SketchExtras | null | undefined, layers: SketchLayers | null | undefined, route: Pt[] | null, fit: MercatorFit | null, short: number, seed: number) =>
  extras && layers && route && fit ? sketchScene(extras, layers.bbox, fit, route, short, seed) : null,
)

// With the detailed water on, the sea takes its closer outline and the lakes are drawn with the rest of the scene.
const watered = memoOne((shape: SketchShape | null, scene: SketchScene | null, on: boolean): SketchShape | null =>
  shape && scene && on ? { ...shape, water: scene.sea.water, shores: scene.sea.shores } : shape,
)

export function sketchFrame(s: Pick<AppState, 'routeSource' | 'trackCache' | 'aspectKey' | 'slides' | 'map' | 'sketchLayers' | 'sketchExtras' | 'range' | 'routeStyle' | 'routeTransform' | 'texts' | 'statsContent' | 'statsStyle' | 'statsLayout' | 'fontsVersion'>, fit: MercatorFit | null, transform: RouteTransform): SketchFrame {
  const { w, h } = FORMATS[s.aspectKey]
  const points = selectTrack(s)?.points
  const route = points && fit ? routeIn(points, fit) : null
  const seed = selectSeed(s)
  const shape = route && fit ? shapeOf(s.sketchLayers[seed], route, fit, w, h) : null
  const { safeZone } = FORMATS[s.aspectKey]
  const scene = sceneOf(s.sketchExtras[seed], s.sketchLayers[seed], route, fit, Math.min(w, h), seed)
  return {
    shape: watered(shape, scene, !!s.map.sketch.lakes),
    scene,
    route,
    // The part of the route the card draws: the flag stands where the line stops.
    ends: route?.length ? [route[s.map.sketch.ends ? Math.min(route.length - 1, s.range.start) : 0], route[s.map.sketch.ends ? Math.min(route.length - 1, s.range.end) : route.length - 1]] : null,
    accent: s.routeStyle.color,
    // Room the compass leaves at the bottom: the credit and a story's own buttons.
    bottom: safeZone?.bottom ?? 0,
    // The route as it rests, without the film's camera: what stands clear of it then stays put.
    rest: s.routeTransform,
    header: headerBottom(s.aspectKey, s.texts.find((t) => t.role === 'title'), rangeStats(selectTrack(s), s.range, dayBreaks(selectRouteDays(s)), selectRouteParts(s)), s.statsContent, s.statsStyle, s.statsLayout, s.fontsVersion) ?? 0,
    transform,
    width: w * s.slides.length,
    height: h,
    slideWidth: w,
    short: Math.min(w, h),
    palette: sketchPalette(s.map),
    settings: s.map.sketch,
    names: s.map.labels,
    seed,
  }
}
