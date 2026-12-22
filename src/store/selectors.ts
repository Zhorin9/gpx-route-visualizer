import { sceneryGround } from '../features/scenery/model/colors'
import { selectSceneryData } from '../features/scenery/model/select'
import { sceneryOf } from '../features/scenery/types'
import { useDeferredValue, useMemo } from 'react'
import { FORMATS, bottomInset } from '../core/formats/registry'
import { profileBand } from '../features/elevation-profile/types'
import { headerBottom } from '../features/stats/model/header'
import { mapIsSeeThrough } from '../features/map/types'
import { manualFlags } from '../utils/reflow'
import { slideBox } from '../utils/wrappers'
import { hasVisiblePhotos, isPanorama, isRibbon, photoCoversFrame, ribbonSlot, slideCollage, slideCovered, slideSlots, takesOverride } from '../utils/layouts'
import { isExported, slideKind } from '../utils/series'
import { dayBreaks, projectTrack, trackFit, rangeStats, selectRouteDays, selectRouteParts, selectTrack, trackCumKm, trackDays } from './derived'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from './useAppStore'
import { clamp } from '../utils/math'
import { mixHex, toneOf } from '../utils/color'
import { stickerColor } from '../utils/sticker'
import type { AppState } from './types'
import { mapColors } from '../features/map/model/styles'

// The projection's padding lets the route come this close to what sits under it.
const ROUTE_PAD_OVERLAP = 50
const EDGE_GAP = 60

// Box the route is fitted to: the first slide (a panorama's whole ribbon, so it can cross slide
// borders), or in a landscape format the area left of the side column and above the profile.
function routeBox(s: AppState): [number, number, number, number] {
  const { w, h, columns, safeZone } = FORMATS[s.aspectKey]
  if (columns) return [columns.routeW, h - bottomInset(s.aspectKey) + ROUTE_PAD_OVERLAP - profileBand(s), 0, 0]
  const stats = rangeStats(selectTrack(s), s.range, dayBreaks(selectRouteDays(s)), selectRouteParts(s))
  const title = s.texts.find((t) => t.role === 'title')
  const header = headerBottom(s.aspectKey, title, stats, s.statsContent, s.statsStyle, s.statsLayout, s.fontsVersion)
  return [isRibbon(s.slides, s.carouselKind) ? w * s.slides.length : w, h, header ? header + EDGE_GAP : 0, safeZone ? safeZone.bottom + EDGE_GAP : 0]
}

export function useRouteBox() {
  return useAppStore(useShallow(routeBox))
}

export function useProjectedTrack() {
  const track = useAppStore(selectTrack)
  const [boxW, boxH, top, bottom] = useAppStore(useShallow(routeBox))
  // On the sketch map the route trembles like its pen: 0.32% of the shorter side at roughness 1.
  const tremble = useAppStore((s) => {
    const { w, h } = FORMATS[s.aspectKey]
    const roughness = s.collage.bgKind === 'map' && s.map.kind === 'sketch' ? s.map.sketch.roughness : (s.routeStyle.pen ?? 0)
    return Math.min(w, h) * 0.0032 * roughness
  })
  return projectTrack(track, boxW, boxH, top, bottom, tremble)
}

// Where the projection placed the route, in Web Mercator: the map and the camera follow it.
export function useTrackFit() {
  const track = useAppStore(selectTrack)
  const [boxW, boxH, top, bottom] = useAppStore(useShallow(routeBox))
  return trackFit(track, boxW, boxH, top, bottom)
}

export function useDayBreaks() {
  return dayBreaks(useAppStore(selectRouteDays))
}

export function useTrackCumKm() {
  return trackCumKm(
    useAppStore(selectTrack),
    useDayBreaks(),
  )
}

export function useTrackDays() {
  return trackDays(useAppStore(selectTrack))
}

export function useRangeStats() {
  const track = useAppStore(selectTrack)
  const range = useAppStore((s) => s.range)
  return rangeStats(track, range, useDayBreaks(), useAppStore(selectRouteParts))
}

// A photo fills the whole frame, so the background colour or gradient is hidden.
export function usePhotoBackground() {
  return useAppStore((s) => {
    const { w, h } = FORMATS[s.aspectKey]
    return photoCoversFrame(s, w, h, s.collage)
  })
}

// The colour the elements sit on, when one colour can stand for it; null over photos or nothing.
function backgroundColor(s: AppState): string | null {
  if (hasVisiblePhotos(s.slides, s.carouselKind)) return null
  const { bgKind, gradient, bgColor } = s.collage
  if (bgKind === 'gradient') return mixHex(gradient.from, gradient.to)
  if (bgKind === 'color') return bgColor
  if (bgKind === 'map') return mapColors(s.map)?.land ?? null
  if (bgKind === 'scenery') return sceneryGround(s.collage)
  return null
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

export const useBackgroundColor = () => useAppStore(backgroundColor)

// A sticker style's colour for the element on this slide; null outside the sticker styles.
export function useStickerColor(slide: number): string | null {
  return useAppStore((s) => (s.sticker ? stickerColor(s.sticker, slide, backgroundColor(s)) : null))
}

// Anything opaque under the route: photos, a gradient or a map, or a slide's own colour. Otherwise the export is transparent.
export function useHasBackground() {
  return useAppStore(
    (s) =>
      (s.collage.bgKind !== 'transparent' && !(s.collage.bgKind === 'map' && mapIsSeeThrough(s.map))) ||
      hasVisiblePhotos(s.slides, s.carouselKind) ||
      s.slides.some((sl, i) => takesOverride(s, i) && sl.collageOverride?.background && sl.collageOverride.background.bgKind !== 'transparent'),
  )
}

// A slide is opaque when the export of it can be a JPG: its own paper (a profile or summary), a background it paints, or a photo over all of it.
export function slideIsOpaque(s: AppState, index: number): boolean {
  const slide = s.slides[index]
  if (!slide) return true
  if (slideKind(slide) !== 'photos') return true
  const collage = slideCollage(s.collage, s, index)
  if (collage.bgKind === 'color' || collage.bgKind === 'gradient' || collage.bgKind === 'scenery') return true
  if (collage.bgKind === 'map' && !mapIsSeeThrough(s.map)) return true
  // Over a see-through background only a photo filling the whole slide (margin and gaps included) keeps it opaque.
  const { w, h } = FORMATS[s.aspectKey]
  return slideCovered(s.collage, s, index, w, h)
}

// Every slide that goes to the export is opaque, so the file can be a JPG. A panorama is one photo, judged as before.
export function allSlidesOpaque(s: AppState): boolean {
  if (isPanorama(s.slides, s.carouselKind)) return hasBackgroundOf(s)
  return s.slides.every((slide, i) => !isExported(slide) || slideIsOpaque(s, i))
}

export function useAllSlidesOpaque() {
  return useAppStore(allSlidesOpaque)
}

// Whether a frame would be opaque anywhere, as useHasBackground decides it.
function hasBackgroundOf(s: AppState): boolean {
  return (s.collage.bgKind !== 'transparent' && !(s.collage.bgKind === 'map' && mapIsSeeThrough(s.map))) || hasVisiblePhotos(s.slides, s.carouselKind)
}

// Text takes the background's contrast, so dark text means dark ink overall (a sketch without paper):
// the checkerboard under a see-through frame then turns light.
export function useInkIsDark() {
  return useAppStore((s) => toneOf(s.statsStyle.color) === 'dark')
}

// Nothing in the source format.
export function useManualFlags() {
  const aspectKey = useAppStore((s) => s.aspectKey)
  const texts = useAppStore((s) => s.texts)
  const placements = useAppStore((s) => s.placements)
  // Deferred and memoised: a zoom or a pan changes the transform every frame, and laying the format out
  // again to compare it is work the toolbar's "moved by hand" tag can do a moment later.
  const routeTransform = useDeferredValue(useAppStore((s) => s.routeTransform))
  const sourceLayout = useAppStore((s) => s.sourceLayout)
  return useMemo(() => manualFlags({ aspectKey, texts, placements, routeTransform, sourceLayout }), [aspectKey, texts, placements, routeTransform, sourceLayout])
}

export function usePanorama() {
  return useAppStore((s) => isPanorama(s.slides, s.carouselKind))
}

export function useRibbon() {
  return useAppStore((s) => isRibbon(s.slides, s.carouselKind))
}

export function useHasPhotos() {
  return useAppStore((s) => hasVisiblePhotos(s.slides, s.carouselKind))
}

export function useActiveSlide() {
  return useAppStore((s) => Math.min(s.activeSlide, s.slides.length - 1))
}

export function useHasRoute() {
  return useAppStore((s) => selectTrack(s) !== null)
}

export function useSlideAt(x: number): number {
  return useAppStore((s) => clamp(Math.floor(x / FORMATS[s.aspectKey].w), 0, s.slides.length - 1))
}

// The box a slide's content is drawn in under the project's wrapper; null when it fills the slide.
export function useSlideBox(index: number) {
  return useAppStore(useShallow((s) => slideBox(s, index, FORMATS[s.aspectKey].w, FORMATS[s.aspectKey].h)))
}

// Slot rectangles of a slide in frame pixels, for the layout actually applied (not a hover preview).
export function useSlideSlots(slideIndex: number) {
  const aspectKey = useAppStore((s) => s.aspectKey)
  const slides = useAppStore((s) => s.slides)
  const carouselKind = useAppStore((s) => s.carouselKind)
  const mode = useAppStore((s) => s.mode)
  const collage = useAppStore((s) => s.collage)
  const panorama = usePanorama()
  const { w, h } = FORMATS[aspectKey]
  if (panorama) return [ribbonSlot(w, h, slides.length)]
  return slideSlots(collage, { slides, carouselKind, mode }, slideIndex, w, h)
}
