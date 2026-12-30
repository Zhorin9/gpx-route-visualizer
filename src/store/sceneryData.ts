import { FORMATS } from '../core/formats/registry'
import { sceneryOf } from '../core/model/scenery'
import { TERRAIN_BACKGROUND, terrainKind, terrainScene, type TerrainSettings } from '../core/model/terrainModel'
import { slideIndex } from '../core/model/place'
import { standsOn } from './elements'
import { sceneryBands, type SceneryData } from '../core/model/sceneryBands'
import { isPanorama, slideCovered } from '../utils/layouts'
import { memoOne } from '../utils/memo'
import { isTerrainSlide, seriesRoute } from '../utils/series'
import { dayBreaks, selectRouteDays, selectRouteParts, selectTrack, trackDays } from './derived'
import type { SlideId } from '../types'
import type { AppState } from './types'

const bandsOf = memoOne(sceneryBands)

export function selectSceneryData(s: AppState): SceneryData | null {
  const track = selectTrack(s)
  return bandsOf(seriesRoute(track?.points ?? null, dayBreaks(selectRouteDays(s))), selectRouteParts(s), trackDays(track), s.range)
}

// The mountains stand for the route, so its line steps aside unless asked for: only while they are drawn
// (there are heights to draw them from) and in sight (no photo over the slide that carries them).
const sceneryInSight = (s: AppState): boolean => s.collage.bgKind === 'scenery' && !!selectSceneryData(s) && backgroundInSight(s)
export const sceneryHidesRoute = (s: AppState): boolean => !sceneryOf(s.collage).showRoute && sceneryInSight(s)

function backgroundInSight(s: AppState): boolean {
  if (isPanorama(s.slides, s.carouselKind)) return !s.slides[0]?.slots[0]
  const { w, h } = FORMATS[s.aspectKey]
  return !slideCovered(s.collage, s, 0, w, h)
}

// The land in 3D filling the first slide draws the route itself.
export const terrainInSight = (s: AppState): boolean => s.collage.bgKind === 'terrain' && !!selectTrack(s) && backgroundInSight(s)
export const terrainHidesRoute = (s: AppState): boolean => terrainInSight(s) && !s.collage.terrain?.showRoute

export const backgroundHidesRoute = (s: AppState): boolean => sceneryHidesRoute(s) || terrainHidesRoute(s)
// The background would stand for the route, whether its line was asked for too or not.
export const backgroundCarriesRoute = (s: AppState): boolean => sceneryInSight(s) || terrainInSight(s)

// The models that carry the route in its place: those on its own slide, the first.
const modelsByRoute = (s: AppState, outside: boolean): number[] =>
  s.terrainModels.filter((m) => !!m.routeOutside === outside && slideIndex(s.slides, standsOn(s, terrainKind(m.id), m.slide)) === 0).map((m) => m.id)
export const modelsHidingRoute = (s: AppState): number[] => modelsByRoute(s, false)
export const modelsBesideRoute = (s: AppState): number[] => modelsByRoute(s, true)

// The model that carries the route on the first slide: in the film the line runs on it. The land filling the slide comes first.
export function filmModel(s: AppState): string | null {
  if (terrainInSight(s)) return TERRAIN_BACKGROUND
  const [model] = selectTrack(s) ? modelsHidingRoute(s) : []
  return model === undefined ? null : terrainKind(model)
}

// The line isn't on the frame: the mountains stand for it, or a map sticker or a model of the land carries it.
export const routeHidden = (s: AppState): boolean => backgroundHidesRoute(s) || s.mapStickers.some((m) => !m.routeOutside) || modelsHidingRoute(s).length > 0

// A place is put on the route by a click on its line, so the line comes back for as long as one is being put there.
export const routeOnCard = (s: AppState): boolean => (s.addingWaypoint && !s.exporting) || !routeHidden(s)

const settingsOf = (s: AppState, key: string): TerrainSettings =>
  terrainScene(key === TERRAIN_BACKGROUND ? s.collage.terrain : s.terrainModels.find((m) => terrainKind(m.id) === key)).settings

export function filmLook(s: AppState): TerrainSettings['look'] | null {
  const key = filmModel(s)
  return key ? settingsOf(s, key).look : null
}

// What the model that draws the route instead of the card shows of the places; null when the card draws it.
export function placesOnModel(s: AppState): { key: string; boards: TerrainSettings['boards'] } | null {
  const key = routeHidden(s) ? filmModel(s) : null
  return key ? { key, boards: settingsOf(s, key).boards } : null
}

export const landShown = (s: AppState): boolean => s.terrainModels.length > 0 || s.collage.bgKind === 'terrain' || s.slides.some(isTerrainSlide)

// Some of it is painted from satellite photos, which have a source of their own.
export const landPhotos = (s: AppState): boolean =>
  [...s.terrainModels, ...(s.collage.bgKind === 'terrain' ? [s.collage.terrain] : []), ...s.slides.filter(isTerrainSlide).map((sl) => sl.terrain)].some((scene) => terrainScene(scene).settings.look === 'real')

// The first slide with the land in 3D on it, where its sources are named.
export function landSlide(s: AppState): SlideId | undefined {
  if (s.collage.bgKind === 'terrain') return s.slides[0].id
  const [model] = s.terrainModels
  return model ? standsOn(s, terrainKind(model.id), model.slide) : s.slides.find(isTerrainSlide)?.id
}
