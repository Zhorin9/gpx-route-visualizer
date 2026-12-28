import { FORMATS } from '../core/formats/registry'
import { elementLayer } from '../core/canvas/layers'
import { moveArrow } from '../core/model/arrowPlacement'
import { chatKind } from '../core/model/chat'
import { stickerKind } from '../core/model/mapSticker'
import { drawingCentre, moveDrawing } from '../core/model/marker'
import { gathered, gatheredX, settledX, slideIndex } from '../core/model/place'
import { boardingKind } from '../core/model/boarding'
import { terrainKind } from '../core/model/terrainModel'
import { nextId } from './defaults'
import type { ElementKind, Slide, SlideId } from '../types'
import type { AppState, DocumentState } from './types'

// How far a copy lands from its original.
export const DUPLICATE_SHIFT = 40

type ElementTraces = Pick<DocumentState, 'placements' | 'layerOrder' | 'layoutOverrides'>

function withoutElement(s: ElementTraces, kind: string): ElementTraces {
  const { [kind]: _placed, ...placements } = s.placements
  const layoutOverrides = Object.fromEntries(
    Object.entries(s.layoutOverrides).map(([format, overrides]) => {
      if (!overrides) return [format, overrides]
      const { [kind]: _overridden, ...elements } = overrides.elements
      return [format, { ...overrides, elements }]
    }),
  )
  return { placements, layerOrder: s.layerOrder.filter((key) => key !== elementLayer(kind)), layoutOverrides }
}

// An element's traces gone, and the selection with it if it was selected.
export function dropElement(s: AppState, kind: string): Partial<AppState> {
  return { ...withoutElement(s, kind), ...(s.selection?.kind === 'element' && s.selection.element === kind ? { selection: null } : null) }
}

// The slide in view, where new elements go.
export const slideInView = (s: Pick<AppState, 'activeSlide' | 'slides'>): Slide => s.slides[Math.min(s.activeSlide, s.slides.length - 1)]

// A copy of a hand-placed element goes a little off the original's spot.
export function placedBeside(s: Pick<DocumentState, 'placements' | 'slides' | 'aspectKey'>, from: string, to: string): DocumentState['placements'] {
  const { slide, x, y } = s.placements[from] ?? {}
  if (x == null || y == null) return s.placements
  return { ...s.placements, [to]: settledX({ slide, x: x + DUPLICATE_SHIFT, y: y + DUPLICATE_SHIFT }, s.slides, FORMATS[s.aspectKey].w) }
}

// A copy of an element that keeps its own slide and spot, a little off the original's and selected.
export function duplicated<T extends { id: number; slide: SlideId; x: number; y: number }>(s: AppState, items: T[], id: number, kindOf: (id: number) => ElementKind) {
  const source = items.find((item) => item.id === id)
  if (!source) return null
  const copy = settledX({ ...structuredClone(source), id: nextId(items), x: source.x + DUPLICATE_SHIFT, y: source.y + DUPLICATE_SHIFT }, s.slides, FORMATS[s.aspectKey].w)
  return { id: copy.id, items: [...items, copy], beside: { placements: placedBeside(s, kindOf(id), kindOf(copy.id)), ...selected(kindOf(copy.id)) } }
}

// The slide an element is on: where it was placed by hand, else its own.
export function standsOn(s: Pick<DocumentState, 'placements'>, kind: ElementKind, own?: SlideId): SlideId | undefined {
  const placed = s.placements[kind]
  return placed?.x != null ? placed.slide : own
}

type OnSlides = Pick<DocumentState, 'texts' | 'arrows' | 'markers' | 'chatStickers' | 'boardingPasses' | 'terrainModels' | 'mapStickers' | 'placements'>

// The document's elements once only `slides` are left: those of the others go with them.
export function elementsOf(s: OnSlides, slides: Slide[]): OnSlides {
  const here = (id: SlideId | undefined) => slideIndex(slides, id) >= 0
  const own = (item: { slide: SlideId }) => here(item.slide)
  // Placed by hand on another slide, one may outlive the slide it was made on.
  const placed = <T extends { id: number; slide: SlideId }>(items: T[], kindOf: (id: number) => ElementKind): T[] =>
    items.flatMap((item) => {
      const on = standsOn(s, kindOf(item.id), item.slide)
      return !here(on) ? [] : own(item) ? [item] : [{ ...item, slide: on ?? slides[0].id }]
    })
  return {
    texts: s.texts.filter(own),
    arrows: s.arrows.filter(own),
    markers: s.markers.filter(own),
    chatStickers: placed(s.chatStickers, chatKind),
    boardingPasses: placed(s.boardingPasses, boardingKind),
    terrainModels: placed(s.terrainModels, terrainKind),
    mapStickers: s.mapStickers.filter((m) => here(standsOn(s, stickerKind(m.id)))),
    placements: Object.fromEntries(Object.entries(s.placements).filter(([, p]) => p.x == null || here(p.slide))),
  }
}

// The same when a carousel gets shorter: they are kept, at the edge of its last slide.
export function elementsOnto(s: OnSlides, slides: Slide[], w: number): Omit<OnSlides, 'mapStickers'> {
  return {
    texts: s.texts.map((t) => gatheredX(t, slides, w)),
    arrows: s.arrows.map((a) => gathered(a, a.x1, slides, w, (arrow, dx) => moveArrow(arrow, dx, 0))),
    markers: s.markers.map((d) => gathered(d, drawingCentre(d)?.x ?? 0, slides, w, (drawing, dx) => moveDrawing(drawing, dx, 0))),
    chatStickers: s.chatStickers.map((c) => gatheredX(c, slides, w)),
    boardingPasses: s.boardingPasses.map((p) => gatheredX(p, slides, w)),
    terrainModels: s.terrainModels.map((m) => gatheredX(m, slides, w)),
    placements: Object.fromEntries(Object.entries(s.placements).map(([kind, { slide, x, y }]) => [kind, x == null ? { slide, x, y } : gatheredX({ slide, x, y }, slides, w)])),
  }
}

export const selected = (kind: string) => ({ selection: { kind: 'element' as const, element: kind } })
