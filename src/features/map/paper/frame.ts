import { FORMATS } from '../../../core/formats/registry'
import { PAPER_LOOKS } from '../../../core/model/paper'
import { paperOf } from '../../../core/model/map'
import { selectSeed, selectTrack } from '../../../store/derived'
import type { AppState } from '../../../store/types'
import { projectWithFit, type MercatorFit } from '../../../utils/gpx'
import { applyTransform } from '../../../utils/geometry'
import { memoOne } from '../../../utils/memo'
import type { GpxPoint, RouteTransform } from '../../../types'
import { TILE } from '../terrain/heights'
import { paperArea, type PaperArea } from './area'
import { paperSheets, type PaperGround } from './cut'
import type { PaperFrame, PeakName } from './draw'
import { pickPeaks } from './names'

const SPARE = 200

export type PaperState = Pick<AppState, 'routeSource' | 'trackCache' | 'aspectKey' | 'slides' | 'map' | 'paperGrounds' | 'routeTransform' | 'camera' | 'animation'>

// The ground the whole carousel lies on. A moving camera looks past the frame, by at most half of it.
export function paperAreaOf(s: PaperState, fit: MercatorFit): PaperArea {
  const { w, h } = FORMATS[s.aspectKey]
  const camera = s.slides.length === 1 && s.animation.enabled && s.camera.mode !== 'static'
  return paperArea(fit, s.routeTransform, w * s.slides.length, h, camera ? Math.max(w, h) / 2 : SPARE)
}

const namesOf = memoOne((ground: PaperGround, points: GpxPoint[], fit: MercatorFit, still: RouteTransform, w: number, h: number, slides: number): PeakName[] => {
  const { rect } = ground.heights
  const n = 2 ** rect.z
  const flat = projectWithFit(points, fit)
  const step = Math.max(1, Math.floor(points.length / 1500))
  const route = Array.from({ length: Math.ceil(points.length / step) }, (_, i) => applyTransform({ x: flat[i * step * 2], y: flat[i * step * 2 + 1] }, still))
  const peaks = ground.peaks.map((p) => {
    const own = { x: ((rect.x0 + p.x / TILE) / n - fit.x0) * fit.scale, y: ((rect.y0 + p.y / TILE) / n - fit.y0) * fit.scale }
    return { name: p.name, ele: p.ele, own, ...applyTransform(own, still) }
  })
  return pickPeaks(peaks, route, w, slides, h, Math.min(w, h) / 1080).map((p) => ({ text: `${p.name} ${p.ele}`, ...p.own }))
})

export function paperFrame(s: PaperState, fit: MercatorFit | null, transform: RouteTransform, ground = s.paperGrounds[selectSeed(s)] ?? null): PaperFrame {
  const { w, h } = FORMATS[s.aspectKey]
  const points = selectTrack(s)?.points
  const { palette, layers, names } = paperOf(s.map)
  return {
    sheets: ground && paperSheets(ground, layers),
    rect: ground?.heights.rect ?? null,
    names: names && ground && points && fit ? namesOf(ground, points, fit, s.routeTransform, w, h, s.slides.length) : [],
    fit,
    transform,
    rest: s.routeTransform,
    zoom: Math.abs(transform.scaleX / s.routeTransform.scaleX) || 1,
    width: w * s.slides.length,
    height: h,
    slideWidth: w,
    short: Math.min(w, h),
    look: PAPER_LOOKS[palette],
    layers,
    seed: selectSeed(s),
  }
}
