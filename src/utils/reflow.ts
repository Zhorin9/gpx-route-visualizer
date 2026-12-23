import type { LayoutContext } from '../core/formats/layouts'
import { FORMATS } from '../core/formats/registry'
import { DEFAULT_SLOT_CROP } from '../store/defaults'
import type { DocumentState } from '../store/types'
import { rescaleArrows } from '../core/model/arrowPlacement'
import { rescaleMarkers } from '../core/model/markerPlacement'
import { isExported } from './series'
import { slideIndex } from '../core/model/place'
import type { AspectKey, ElementPlacement, FormatLayout, FormatOverrides, Slide } from '../types'

// The layout authored in this format is the reference; the others are derived from it.
export const SOURCE_ASPECT: AspectKey = '4:5'

const TOLERANCE = 1

type LayoutState = Pick<DocumentState, 'texts' | 'placements' | 'routeTransform' | 'slides' | 'parkedSlides'>
type BaseState = LayoutState & Pick<DocumentState, 'aspectKey' | 'sourceLayout'>
type ReflowState = BaseState & Pick<DocumentState, 'layoutOverrides' | 'arrows' | 'markers'>

function readLayout(s: LayoutState): FormatLayout {
  return {
    texts: Object.fromEntries(s.texts.map((t) => [t.id, { slide: t.slide, x: t.x, y: t.y }])),
    elements: { ...s.placements },
    route: s.routeTransform,
  }
}

const context = (s: LayoutState, key: AspectKey): LayoutContext => ({ source: FORMATS[SOURCE_ASPECT], format: FORMATS[key], texts: s.texts, first: s.slides[0].id })

const autoLayout = (base: FormatLayout, s: LayoutState, key: AspectKey) => FORMATS[key].layout.fromSource(base, context(s, key))
const toSource = (live: FormatLayout, s: BaseState) => FORMATS[s.aspectKey].layout.toSource(live, context(s, s.aspectKey))

// A place kept for another format is no good once its slide is gone.
function standing<T extends ElementPlacement>(s: LayoutState, places: Record<string | number, T> | undefined): Record<string | number, T> {
  const all = [...s.slides, ...s.parkedSlides]
  return Object.fromEntries(Object.entries(places ?? {}).filter(([, p]) => slideIndex(all, p.slide) >= 0))
}

const near = (a: number | null, b: number | null) => (a === null || b === null ? a === b : Math.abs(a - b) <= TOLERANCE)

const samePlace = (a: ElementPlacement, b: ElementPlacement) => a.slide === b.slide && near(a.x, b.x) && near(a.y, b.y)

function routeDiffers(a: FormatLayout['route'], b: FormatLayout['route']) {
  return !near(a.x, b.x) || !near(a.y, b.y) || a.rotation !== b.rotation || Math.abs(a.scaleX - b.scaleX) > 0.001 || Math.abs(a.scaleY - b.scaleY) > 0.001
}

function referenceLayout(s: BaseState): FormatLayout {
  const live = readLayout(s)
  if (s.aspectKey === SOURCE_ASPECT) return live
  const inferred = toSource(live, s)
  const texts = standing(s, s.sourceLayout?.texts)
  const elements = standing(s, s.sourceLayout?.elements)
  return {
    texts: Object.fromEntries(Object.keys(live.texts).map((id) => [id, texts[id] ?? inferred.texts[Number(id)]])),
    elements: Object.fromEntries(Object.keys(live.elements).map((kind) => [kind, elements[kind] ?? inferred.elements[kind]])),
    route: s.sourceLayout?.route ?? inferred.route,
  }
}

function manualOverrides(live: FormatLayout, auto: FormatLayout): FormatOverrides {
  const texts: FormatOverrides['texts'] = {}
  for (const [id, p] of Object.entries(live.texts)) {
    const a = auto.texts[Number(id)]
    if (!a || !samePlace(p, a)) texts[Number(id)] = p
  }
  const elements: FormatOverrides['elements'] = {}
  for (const [kind, p] of Object.entries(live.elements)) {
    const a = auto.elements[kind]
    if (!a || !samePlace(p, a)) elements[kind] = p
  }
  const overrides: FormatOverrides = { texts, elements }
  if (routeDiffers(live.route, auto.route)) overrides.route = live.route
  return overrides
}

export interface ManualFlags {
  elements: Record<string, boolean>
  route: boolean
  texts: Record<number, boolean>
}

export function manualFlags(s: BaseState): ManualFlags {
  if (s.aspectKey === SOURCE_ASPECT) return { elements: {}, route: false, texts: {} }
  const ov = manualOverrides(readLayout(s), autoLayout(referenceLayout(s), s, s.aspectKey))
  const flagged = (record: object) => Object.fromEntries(Object.keys(record).map((key) => [key, true]))
  return { elements: flagged(ov.elements), route: Boolean(ov.route), texts: flagged(ov.texts) }
}

export function hasManualLayout(flags: ManualFlags) {
  return flags.route || Object.keys(flags.elements).length > 0 || Object.keys(flags.texts).length > 0
}

function applyLayout(s: Pick<DocumentState, 'texts' | 'placements'>, layout: FormatLayout) {
  return {
    texts: s.texts.map((t) => (layout.texts[t.id] ? { ...t, ...layout.texts[t.id] } : t)),
    placements: { ...s.placements, ...layout.elements },
    routeTransform: layout.route,
  }
}

// Remembers what was placed by hand here, restores the target's; the rest is recomputed.
export function reflowTo(s: ReflowState, key: AspectKey): Partial<DocumentState> {
  if (s.aspectKey === key) return {}
  const base = referenceLayout(s)
  const layoutOverrides = { ...s.layoutOverrides }
  if (s.aspectKey !== SOURCE_ASPECT) layoutOverrides[s.aspectKey] = manualOverrides(readLayout(s), autoLayout(base, s, s.aspectKey))

  let next = key === SOURCE_ASPECT ? base : autoLayout(base, s, key)
  const ov = layoutOverrides[key]
  if (key !== SOURCE_ASPECT && ov) {
    next = {
      texts: { ...next.texts, ...Object.fromEntries(Object.entries(standing(s, ov.texts)).filter(([id]) => next.texts[Number(id)])) },
      elements: { ...next.elements, ...standing(s, ov.elements) },
      route: ov.route ?? next.route,
    }
  }

  return {
    aspectKey: key,
    ...applyLayout(s, next),
    sourceLayout: key === SOURCE_ASPECT ? null : base,
    layoutOverrides,
    // Arrows have two ends and no placement; they scale with the frame instead.
    arrows: rescaleArrows(s.arrows, FORMATS[s.aspectKey], FORMATS[key]),
    markers: rescaleMarkers(s.markers, FORMATS[s.aspectKey], FORMATS[key]),
    // Crops were framed for the old shape.
    ...carouselSlides(
      s.slides.map((slide) => ({
        ...slide,
        slots: Object.fromEntries(Object.entries(slide.slots).map(([i, a]) => [i, { ...a, ...DEFAULT_SLOT_CROP }])),
      })),
      s.parkedSlides,
      FORMATS[key].carousel,
    ),
  }
}

// Without a carousel only the first slide shows; the others wait parked.
function carouselSlides(slides: Slide[], parked: Slide[], carousel: boolean): Pick<DocumentState, 'slides' | 'parkedSlides'> {
  return carousel ? { slides: [...slides, ...parked], parkedSlides: [] } : { slides: slides.slice(0, 1), parkedSlides: [...slides.slice(1), ...parked] }
}

export function slideCountIn(s: Pick<DocumentState, 'slides' | 'parkedSlides'>, key: AspectKey): number {
  return FORMATS[key].carousel ? [...s.slides, ...s.parkedSlides].filter(isExported).length : 1
}

export function resetToAuto(s: ReflowState): Partial<DocumentState> {
  if (s.aspectKey === SOURCE_ASPECT) return {}
  const base = referenceLayout(s)
  const layoutOverrides = { ...s.layoutOverrides }
  delete layoutOverrides[s.aspectKey]
  return { ...applyLayout(s, autoLayout(base, s, s.aspectKey)), sourceLayout: base, layoutOverrides }
}
