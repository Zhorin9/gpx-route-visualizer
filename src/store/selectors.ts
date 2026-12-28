import { sceneryGround } from '../core/model/sceneryColors'
import { terrainGround } from '../core/model/terrainModel'
import { useDeferredValue, useMemo } from 'react'
import { workspaceFor } from '../core/canvas/chrome'
import { FORMATS, bottomInset } from '../core/formats/registry'
import { profileBand } from '../core/model/profile'
import { headerBottom } from '../core/stats/header'
import { tornOpening } from '../core/torn/edge'
import { onTornPhoto } from './tornInk'
import { embroideryOf, mapIsSeeThrough } from '../core/model/map'
import { EMBROIDERY_LOOKS, hoopClearance } from '../core/model/embroidery'
import { manualFlags } from '../utils/reflow'
import { slideBox } from '../utils/wrappers'
import { hasVisiblePhotos, isPanorama, isRibbon, photoCoversFrame, ribbonSlot, slideCollage, slideCovered, slideSlots, slideException } from '../utils/layouts'
import { isExported, slideKind } from '../utils/series'
import { dayBreaks, projectTrack, trackFit, rangeStats, selectRouteDays, selectRouteParts, selectTrack, trackCumKm, trackDays } from './derived'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from './useAppStore'
import { mixHex, toneOf } from '../utils/color'
import { stickerColor } from '../utils/sticker'
import { slideIndex } from '../core/model/place'
import { usePreferences } from './preferences'
import { appliedTemplate } from './slices/templatesSlice'
import type { SlideId, StyleTemplate, TextNode } from '../types'
import type { AppState } from './types'
import { mapColors } from '../core/model/mapColors'

// The projection's padding lets the route come this close to what sits under it.
const ROUTE_PAD_OVERLAP = 50
const EDGE_GAP = 60

// Box the route is fitted to: the first slide (a panorama's whole ribbon, so it can cross slide
// borders), or in a landscape format the area left of the side column and above the profile.
export function selectHeaderBottom(s: AppState): number {
  const stats = rangeStats(selectTrack(s), s.range, dayBreaks(selectRouteDays(s)), selectRouteParts(s))
  return headerBottom(s.aspectKey, s.texts.find((t) => t.role === 'title'), stats, s.statsContent, s.statsStyle, s.statsLayout, s.fontsVersion)
}

// The last number is the room to leave around it for an embroidery hoop, null without one.
function routeBox(s: AppState): [number, number, number, number, number | null] {
  const { w, h, columns, safeZone } = FORMATS[s.aspectKey]
  const hoop = onEmbroidery(s) && embroideryOf(s.map).hoop ? hoopClearance(s.routeStyle.coreWidth) : null
  const open = isRibbon(s.slides, s.carouselKind) ? null : tornOpening(s.slides[0], w, h)
  if (open) return [columns?.routeW ?? w, h, open.top + EDGE_GAP, Math.max(h - open.bottom, bottomInset(s.aspectKey) + profileBand(s)) + EDGE_GAP, hoop]
  if (columns) return [columns.routeW, h - bottomInset(s.aspectKey) + ROUTE_PAD_OVERLAP - profileBand(s), 0, 0, hoop]
  const header = selectHeaderBottom(s)
  return [isRibbon(s.slides, s.carouselKind) ? w * s.slides.length : w, h, header ? header + EDGE_GAP : 0, safeZone ? safeZone.bottom + EDGE_GAP : 0, hoop]
}

export function useRouteBox() {
  return useAppStore(useShallow(routeBox))
}

const onEmbroidery = (s: AppState) => s.collage.bgKind === 'map' && s.map.kind === 'embroidery'
export const useOnEmbroidery = () => useAppStore(onEmbroidery)

// The route's thread: as set, else on with the paper mountains and the embroidery, where it is a chain stitch.
export const useThread = () => useAppStore((s) => s.routeStyle.thread ?? (s.collage.bgKind === 'map' && (s.map.kind === 'paper' || s.map.kind === 'embroidery')))

export const useEmbroideryLook = () => useAppStore((s) => (onEmbroidery(s) ? EMBROIDERY_LOOKS[embroideryOf(s.map).palette] : null))

// The cloth a cross-stitched title is sewn on; null when it is an ordinary one: another background, a torn photo under it, a bent text or letters filled with a photo.
export const useCrossStitchCloth = (node: TextNode) =>
  useAppStore((s) => {
    if (!onEmbroidery(s) || node.role !== 'title' || node.warp || node.photoFill || onTornPhoto(s, node.slide)) return null
    const { palette, hoop, crossTitle } = embroideryOf(s.map)
    const look = EMBROIDERY_LOOKS[palette]
    return crossTitle ? (hoop ? look.loose : look.cloth) : null
  })

export interface ClothHalo {
  color: string
  // Of the stroke, to a letter's size: without a hoop texts stand in the sewn country itself and need a clearing.
  width: number
}

// What rings a text's letters on cloth, or null on any other ground.
export function useClothHalo(textColor: string, offCloth = false): ClothHalo | null {
  const palette = useAppStore((s) => (onEmbroidery(s) && !offCloth ? embroideryOf(s.map).palette : null))
  const hoop = useAppStore((s) => embroideryOf(s.map).hoop)
  return useMemo(() => {
    if (!palette) return null
    const { cloth, loose, ink, tone } = EMBROIDERY_LOOKS[palette]
    const unlike = toneOf(textColor) !== tone
    return { color: unlike ? (hoop ? loose : cloth) : ink, width: unlike && !hoop ? 1 : 0.36 }
  }, [palette, hoop, textColor])
}

export function useProjectedTrack() {
  const track = useAppStore(selectTrack)
  const [boxW, boxH, top, bottom, hoop] = useAppStore(useShallow(routeBox))
  // On the sketch map the route trembles like its pen: 0.32% of the shorter side at roughness 1.
  const tremble = useAppStore((s) => {
    const { w, h } = FORMATS[s.aspectKey]
    const roughness = s.collage.bgKind === 'map' && s.map.kind === 'sketch' ? s.map.sketch.roughness : (s.routeStyle.pen ?? 0)
    return Math.min(w, h) * 0.0032 * roughness
  })
  return projectTrack(track, boxW, boxH, top, bottom, hoop, tremble)
}

// Where the projection placed the route, in Web Mercator: the map and the camera follow it.
export function useTrackFit() {
  const track = useAppStore(selectTrack)
  const [boxW, boxH, top, bottom, hoop] = useAppStore(useShallow(routeBox))
  return trackFit(track, boxW, boxH, top, bottom, hoop)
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
  if (bgKind === 'terrain') return terrainGround(s.collage.terrain)
  return null
}

export const useBackgroundColor = () => useAppStore(backgroundColor)

// A sticker style's colour for the element on this slide; null outside the sticker styles.
export function useStickerColor(slide: number): string | null {
  return useAppStore((s) => (s.sticker ? stickerColor(s.sticker, slide, backgroundColor(s)) : null))
}

// Anything opaque under the route: photos, a gradient or a map, or a slide's own colour. Otherwise the export is transparent.
export function useHasBackground() {
  return useAppStore((s) => hasBackgroundOf(s) || s.slides.some((_, i) => (slideException(s, i)?.background?.bgKind ?? 'transparent') !== 'transparent'))
}

// A slide is opaque when the export of it can be a JPG: its own paper (a profile or summary), a background it paints, or a photo over all of it.
export function slideIsOpaque(s: AppState, index: number): boolean {
  const slide = s.slides[index]
  if (!slide) return true
  if (slideKind(slide) !== 'photos') return true
  const collage = slideCollage(s.collage, s, index)
  if (collage.bgKind === 'color' || collage.bgKind === 'gradient' || collage.bgKind === 'scenery' || collage.bgKind === 'terrain') return true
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

// The project's own background or photos, without the slides' exceptions.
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
  const slides = useAppStore((s) => s.slides)
  const parkedSlides = useAppStore((s) => s.parkedSlides)
  return useMemo(
    () => manualFlags({ aspectKey, texts, placements, routeTransform, sourceLayout, slides, parkedSlides }),
    [aspectKey, texts, placements, routeTransform, sourceLayout, slides, parkedSlides],
  )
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

export interface SlideRange {
  from: number
  count: number
}

// What the editor shows: one slide of a series, or the whole carousel (a panorama or a ribbon is one picture).
function slidesInView(s: AppState): SlideRange {
  const count = s.slides.length
  const whole = s.wholeCarousel || isRibbon(s.slides, s.carouselKind) || (s.centerView === 'map' && workspaceFor(s))
  return whole ? { from: 0, count } : { from: Math.min(s.activeSlide, count - 1), count: 1 }
}

export function useSlidesInView() {
  return useAppStore(useShallow(slidesInView))
}

// What the stage draws: the same, or the one slide a file is being made of.
export function useSlidesOnStage() {
  return useAppStore(useShallow((s) => (s.frameSlide == null ? slidesInView(s) : { from: s.frameSlide, count: 1 })))
}

// A slide's own drawing (photos, charts) is made for the slides on the stage and their neighbours, whose shadow or
// turned photo reaches over the border.
export function useSlideDrawn(): (index: number) => boolean {
  const { from, count } = useSlidesOnStage()
  return (index) => index >= from - 1 && index <= from + count
}

export function useHasRoute() {
  return useAppStore((s) => selectTrack(s) !== null)
}

// -1 when the slide isn't shown (parked by a format without a carousel).
export function useSlideIndex(id: SlideId | undefined): number {
  return useAppStore((s) => slideIndex(s.slides, id))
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

export function useAppliedTemplate(): StyleTemplate | undefined {
  const custom = usePreferences((p) => p.customTemplates)
  return useAppStore((s) => appliedTemplate(s, custom))
}
