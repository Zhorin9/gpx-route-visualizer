import { canvasElement } from '../core/canvas/registry'
import type { CarouselKind, Selection, Slide } from '../types'

// The stats, the profile or the legend may stand on any slide; their settings live in Trasa.
const routeElement = (selection: Selection | null) => selection?.kind === 'element' && canvasElement(selection.element)?.tab === 'route'

// In a series the route is drawn on the first slide only, so on the others its tab would change nothing they show.
export const hidesRouteTab = (s: { carouselKind: CarouselKind; slides: Slide[]; activeSlide: number; selection: Selection | null }): boolean =>
  s.carouselKind === 'slides' && s.slides.length > 1 && s.activeSlide > 0 && !routeElement(s.selection)
