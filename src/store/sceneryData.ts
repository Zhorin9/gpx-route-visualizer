import { FORMATS } from '../core/formats/registry'
import { sceneryOf } from '../core/model/scenery'
import { sceneryBands, type SceneryData } from '../core/model/sceneryBands'
import { isPanorama, slideCovered } from '../utils/layouts'
import { memoOne } from '../utils/memo'
import { seriesRoute } from '../utils/series'
import { dayBreaks, selectRouteDays, selectRouteParts, selectTrack, trackDays } from './derived'
import type { AppState } from './types'

const bandsOf = memoOne(sceneryBands)

export function selectSceneryData(s: AppState): SceneryData | null {
  const track = selectTrack(s)
  return bandsOf(seriesRoute(track?.points ?? null, dayBreaks(selectRouteDays(s))), selectRouteParts(s), trackDays(track), s.range)
}

// The mountains stand for the route, so its line steps aside unless asked for: only while they are drawn
// (there are heights to draw them from) and in sight (no photo over the slide that carries them).
export function sceneryHidesRoute(s: AppState): boolean {
  if (s.collage.bgKind !== 'scenery' || sceneryOf(s.collage).showRoute || !selectSceneryData(s)) return false
  if (isPanorama(s.slides, s.carouselKind)) return !s.slides[0]?.slots[0]
  const { w, h } = FORMATS[s.aspectKey]
  return !slideCovered(s.collage, s, 0, w, h)
}

// The line isn't on the frame: the mountains stand for it, or a map sticker carries it.
export const routeHidden = (s: AppState): boolean => sceneryHidesRoute(s) || s.mapStickers.some((m) => !m.routeOutside)
