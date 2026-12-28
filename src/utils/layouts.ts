import { rotate } from './geometry'
import { isTorn, onPaper, tornSlots, type TornEdge } from '../core/torn/model'
import type { CarouselKind, CollageStyle, FrameKind, LayoutGroup, LayoutKey, ProjectMode, Slide, SlideCollageOverride } from '../types'
import type { TKey } from '../i18n'

// torn: a photo with a torn edge; its frames come from the tears, `cells` only stand for them in a symbol.
export type SlotKind = 'cell' | 'backdrop' | 'framed' | 'torn'

// Fractions of the frame.
interface LayoutCell {
  x: number
  y: number
  w: number
  h: number
  rotation?: number
  kind?: SlotKind
}

export interface LayoutDef {
  key: LayoutKey
  label: TKey
  group: LayoutGroup
  cells: LayoutCell[]
  orientation?: 'portrait' | 'landscape'
  // The same frames with (or without) the backdrop: the panel's "photo in background" switch moves between the two.
  backdropPair?: LayoutKey
}

const T = 1 / 3

const cell = (x: number, y: number, w: number, h: number): LayoutCell => ({ x, y, w, h })
const framed = (x: number, y: number, w: number, h: number, rotation?: number): LayoutCell =>
  ({ x, y, w, h, ...(rotation !== undefined && { rotation }), kind: 'framed' })
const BACKDROP: LayoutCell = { x: 0, y: 0, w: 1, h: 1, kind: 'backdrop' }

const grid = (key: LayoutKey, label: TKey, cells: LayoutCell[], orientation?: LayoutDef['orientation']): LayoutDef =>
  ({ key, label, group: 'grid', cells, ...(orientation && { orientation }) })
const creative = (key: LayoutKey, label: TKey, cells: LayoutCell[], backdropPair?: LayoutKey): LayoutDef =>
  ({ key, label, group: 'creative', cells, ...(backdropPair && { backdropPair }) })
const torn = (key: LayoutKey, label: TKey, ...heights: number[]): LayoutDef => ({ key, label, group: 'torn', cells: heights.map((h, i) => ({ x: 0, y: i * T, w: 1, h, kind: 'torn' })) })

export const LAYOUTS: LayoutDef[] = [
  // No photo: the slide shows its own background (a map, a colour), the route and the texts.
  grid('g0', 'layouts.g0', []),
  grid('g1', 'layouts.g1', [cell(0, 0, 1, 1)]),
  grid('g2h', 'layouts.g2h', [cell(0, 0, 1, 0.5), cell(0, 0.5, 1, 0.5)]),
  grid('g2v', 'layouts.g2v', [cell(0, 0, 0.5, 1), cell(0.5, 0, 0.5, 1)]),
  grid('g2v1h', 'layouts.g2v1h', [cell(0, 0, 0.5, 0.5), cell(0.5, 0, 0.5, 0.5), cell(0, 0.5, 1, 0.5)]),
  grid('g22', 'layouts.g22', [cell(0, 0, 0.5, 0.5), cell(0.5, 0, 0.5, 0.5), cell(0, 0.5, 0.5, 0.5), cell(0.5, 0.5, 0.5, 0.5)]),
  grid('g1b2s', 'layouts.g1b2s', [cell(0, 0, 1, 0.62), cell(0, 0.62, 0.5, 0.38), cell(0.5, 0.62, 0.5, 0.38)]),
  grid('g2s1b', 'layouts.g2s1b', [cell(0, 0, 0.5, 0.38), cell(0.5, 0, 0.5, 0.38), cell(0, 0.38, 1, 0.62)]),
  grid('g3h', 'layouts.g3h', [cell(0, 0, 1, T), cell(0, T, 1, T), cell(0, 2 * T, 1, T)], 'portrait'),
  grid('g3v', 'layouts.g3v', [cell(0, 0, T, 1), cell(T, 0, T, 1), cell(2 * T, 0, T, 1)]),
  grid('g4v', 'layouts.g4v', [0, 0.25, 0.5, 0.75].map((x) => cell(x, 0, 0.25, 1))),
  grid('g23', 'layouts.g23', [0, T, 2 * T].flatMap((y) => [cell(0, y, 0.5, T), cell(0.5, y, 0.5, T)]), 'portrait'),
  grid('g1b3s', 'layouts.g1b3s', [cell(0, 0, 1, 0.6), cell(0, 0.6, T, 0.4), cell(T, 0.6, T, 0.4), cell(2 * T, 0.6, T, 0.4)]),
  grid('g3s1b', 'layouts.g3s1b', [cell(0, 0, T, 0.4), cell(T, 0, T, 0.4), cell(2 * T, 0, T, 0.4), cell(0, 0.4, 1, 0.6)]),
  grid('w1b2s', 'layouts.w1b2s', [cell(0, 0, 2 * T, 1), cell(2 * T, 0, T, 0.5), cell(2 * T, 0.5, T, 0.5)], 'landscape'),
  // Leaves the side column of the landscape layout to the title and stats.
  grid('w1p', 'layouts.w1p', [cell(0, 0, 0.6, 1)], 'landscape'),
  creative('c11', 'layouts.c11', [framed(0.18, 0.26, 0.64, 0.48)], 'c1'),
  creative('c1', 'layouts.c1', [BACKDROP, framed(0.18, 0.26, 0.64, 0.48)], 'c11'),
  creative('c2', 'layouts.c2', [BACKDROP, ...[framed(0.5, 0.55, 0.42, 0.36)]], 'c2n'),
  creative('c2n', 'layouts.c2', [framed(0.5, 0.55, 0.42, 0.36)], 'c2'),
  creative('c3', 'layouts.c3', [BACKDROP, ...[framed(0.08, 0.36, 0.84, 0.56)]], 'c3n'),
  creative('c3n', 'layouts.c3', [framed(0.08, 0.36, 0.84, 0.56)], 'c3'),
  creative('c8', 'layouts.c8', [BACKDROP, ...[framed(0.4, 0.5, 0.34, 0.3, -6), framed(0.58, 0.62, 0.34, 0.3, 4)]], 'c8n'),
  creative('c8n', 'layouts.c8', [framed(0.4, 0.5, 0.34, 0.3, -6), framed(0.58, 0.62, 0.34, 0.3, 4)], 'c8'),
  creative('c4', 'layouts.c4', [framed(0.08, 0.06, 0.56, 0.46, -2), framed(0.4, 0.3, 0.52, 0.4, 2.5), framed(0.14, 0.58, 0.58, 0.36, -1.5)], 'c4b'),
  creative('c4b', 'layouts.c4', [BACKDROP, ...[framed(0.06, 0.4, 0.46, 0.3, -3), framed(0.48, 0.46, 0.46, 0.3, 3), framed(0.2, 0.66, 0.5, 0.28, -1.5)]], 'c4'),
  creative('c5', 'layouts.c5', [framed(0.05, 0.42, 0.42, 0.4, -10), framed(0.53, 0.42, 0.42, 0.4, 10), framed(0.29, 0.34, 0.42, 0.44, 0)], 'c5b'),
  creative('c5b', 'layouts.c5', [BACKDROP, ...[framed(0.06, 0.56, 0.36, 0.32, -10), framed(0.58, 0.56, 0.36, 0.32, 10), framed(0.32, 0.5, 0.36, 0.36, 0)]], 'c5'),
  creative('c6', 'layouts.c6', [framed(0.1, 0.12, 0.52, 0.42, -8), framed(0.4, 0.2, 0.5, 0.4, 5), framed(0.14, 0.46, 0.5, 0.4, -3), framed(0.3, 0.3, 0.54, 0.44, 2)], 'c6b'),
  creative('c6b', 'layouts.c6', [BACKDROP, ...[framed(0.36, 0.46, 0.42, 0.32, -8), framed(0.52, 0.5, 0.4, 0.3, 5), framed(0.4, 0.58, 0.4, 0.3, -3), framed(0.46, 0.54, 0.44, 0.34, 2)]], 'c6'),
  creative('c7', 'layouts.c7', [framed(0.06, 0.05, 0.4, 0.3, -3), framed(0.22, 0.26, 0.4, 0.3, 3), framed(0.38, 0.47, 0.4, 0.3, -3), framed(0.54, 0.66, 0.4, 0.3, 3)], 'c7b'),
  creative('c7b', 'layouts.c7', [BACKDROP, ...[framed(0.06, 0.34, 0.32, 0.22, -3), framed(0.24, 0.46, 0.32, 0.22, 3), framed(0.42, 0.58, 0.32, 0.22, -3), framed(0.6, 0.7, 0.32, 0.22, 3)]], 'c7'),
  creative('c9', 'layouts.c9', [framed(0.14, 0.16, 0.72, 0.62, -1), framed(0.04, 0.06, 0.32, 0.26, -8), framed(0.6, 0.66, 0.34, 0.28, 7)], 'c9b'),
  creative('c9b', 'layouts.c9', [BACKDROP, ...[framed(0.2, 0.3, 0.6, 0.46, -1), framed(0.08, 0.22, 0.28, 0.22, -8), framed(0.62, 0.66, 0.3, 0.24, 7)]], 'c9'),
  creative('c10', 'layouts.c10', [framed(0.14, 0.5, 0.72, 0.42, -3)], 'c10b'),
  creative('c10b', 'layouts.c10', [BACKDROP, ...[framed(0.14, 0.56, 0.72, 0.36, -3)]], 'c10'),
  creative('n1', 'layouts.n1', [framed(0.06, 0.62, 0.3, 0.24, -4), framed(0.35, 0.5, 0.3, 0.24, -4), framed(0.64, 0.38, 0.3, 0.24, -4)], 'n1b'),
  creative('n1b', 'layouts.n1', [BACKDROP, ...[framed(0.06, 0.62, 0.3, 0.24, -4), framed(0.35, 0.5, 0.3, 0.24, -4), framed(0.64, 0.38, 0.3, 0.24, -4)]], 'n1'),
  creative('n2', 'layouts.n2', [framed(0.08, 0.44, 0.26, 0.44, -5), framed(0.37, 0.4, 0.26, 0.44, 2), framed(0.66, 0.46, 0.26, 0.44, 6)], 'n2b'),
  creative('n2b', 'layouts.n2', [BACKDROP, ...[framed(0.08, 0.44, 0.26, 0.44, -5), framed(0.37, 0.4, 0.26, 0.44, 2), framed(0.66, 0.46, 0.26, 0.44, 6)]], 'n2'),
  creative('n3', 'layouts.n3', [framed(0.1, 0.3, 0.8, 0.5, 0), framed(0.64, 0.2, 0.26, 0.2, 8)], 'n3b'),
  creative('n3b', 'layouts.n3', [BACKDROP, ...[framed(0.1, 0.3, 0.8, 0.5, 0), framed(0.64, 0.2, 0.26, 0.2, 8)]], 'n3'),
  creative('n4', 'layouts.n4', [framed(0.04, 0.08, 0.34, 0.26, -9), framed(0.6, 0.06, 0.34, 0.26, 7), framed(0.32, 0.38, 0.36, 0.28, -2), framed(0.04, 0.68, 0.34, 0.26, 6), framed(0.6, 0.66, 0.34, 0.26, -7)], 'n4b'),
  creative('n4b', 'layouts.n4', [BACKDROP, ...[framed(0.04, 0.08, 0.34, 0.26, -9), framed(0.6, 0.06, 0.34, 0.26, 7), framed(0.32, 0.38, 0.36, 0.28, -2), framed(0.04, 0.68, 0.34, 0.26, 6), framed(0.6, 0.66, 0.34, 0.26, -7)]], 'n4'),
  creative('n5', 'layouts.n5', [framed(0.06, 0.06, 0.58, 0.5, -2), framed(0.56, 0.5, 0.36, 0.24, 5), framed(0.3, 0.7, 0.36, 0.24, -4)], 'n5b'),
  creative('n5b', 'layouts.n5', [BACKDROP, ...[framed(0.06, 0.06, 0.58, 0.5, -2), framed(0.56, 0.5, 0.36, 0.24, 5), framed(0.3, 0.7, 0.36, 0.24, -4)]], 'n5'),
  creative('n6', 'layouts.n6', [framed(0.04, 0.52, 0.48, 0.34, -5), framed(0.48, 0.5, 0.48, 0.34, 4)], 'n6b'),
  creative('n6b', 'layouts.n6', [BACKDROP, ...[framed(0.04, 0.52, 0.48, 0.34, -5), framed(0.48, 0.5, 0.48, 0.34, 4)]], 'n6'),
  creative('n7', 'layouts.n7', [framed(0.04, 0.72, 0.22, 0.2, 0), framed(0.275, 0.72, 0.22, 0.2, 0), framed(0.51, 0.72, 0.22, 0.2, 0), framed(0.745, 0.72, 0.22, 0.2, 0)], 'n7b'),
  creative('n7b', 'layouts.n7', [BACKDROP, ...[framed(0.04, 0.72, 0.22, 0.2, 0), framed(0.275, 0.72, 0.22, 0.2, 0), framed(0.51, 0.72, 0.22, 0.2, 0), framed(0.745, 0.72, 0.22, 0.2, 0)]], 'n7'),
  creative('n8', 'layouts.n8', [framed(0.56, 0.05, 0.38, 0.27, 3), framed(0.56, 0.37, 0.38, 0.27, -3), framed(0.56, 0.68, 0.38, 0.27, 3)], 'n8b'),
  creative('n8b', 'layouts.n8', [BACKDROP, ...[framed(0.56, 0.05, 0.38, 0.27, 3), framed(0.56, 0.37, 0.38, 0.27, -3), framed(0.56, 0.68, 0.38, 0.27, 3)]], 'n8'),
  torn('t1', 'layouts.t1', 0.46),
  torn('t2', 'layouts.t2', 1),
  torn('t3', 'layouts.t3', T, T, T),
]

const LAYOUT_BY_KEY = new Map(LAYOUTS.map((l) => [l.key, l]))

export const DEFAULT_LAYOUT: LayoutKey = 'g1'

export function layoutFits(def: LayoutDef, w: number, h: number): boolean {
  return !def.orientation || (def.orientation === 'landscape') === w > h
}

export const hasBackdrop = (def: LayoutDef) => def.cells[0]?.kind === 'backdrop'

// The twin with the backdrop switched the other way; the layout itself when it has none (grid layouts).
export const backdropPairOf = (key: LayoutKey): LayoutKey => LAYOUT_BY_KEY.get(key)?.backdropPair ?? key

export function layoutDef(key: LayoutKey): LayoutDef {
  // An unknown key keeps its photos on one full slide, never the empty layout.
  return LAYOUT_BY_KEY.get(key) ?? LAYOUT_BY_KEY.get('g1')!
}

export interface SlotRect {
  index: number
  x: number
  y: number
  w: number
  h: number
  rotation: number
  kind: SlotKind
  edges?: TornEdge[]
}

export function computeSlots(def: LayoutDef, W: number, H: number, gap: number, margin: number): SlotRect[] {
  const innerW = W - 2 * margin
  const innerH = H - 2 * margin
  return def.cells.map((c, index) => {
    const kind = c.kind ?? 'cell'
    if (kind === 'backdrop') return { index, x: 0, y: 0, w: W, h: H, rotation: 0, kind }
    if (kind === 'framed') return { index, x: c.x * W, y: c.y * H, w: c.w * W, h: c.h * H, rotation: c.rotation ?? 0, kind }
    const x = margin + c.x * innerW + (c.x > 0.001 ? gap / 2 : 0)
    const y = margin + c.y * innerH + (c.y > 0.001 ? gap / 2 : 0)
    const right = margin + (c.x + c.w) * innerW - (c.x + c.w < 0.999 ? gap / 2 : 0)
    const bottom = margin + (c.y + c.h) * innerH - (c.y + c.h < 0.999 ? gap / 2 : 0)
    return { index, x, y, w: right - x, h: bottom - y, rotation: 0, kind }
  })
}

export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

export function frameInsets(slot: SlotRect, thickness: number, style: 'equal' | 'polaroid', framed: boolean): Insets {
  if (!framed) return { top: 0, right: 0, bottom: 0, left: 0 }
  const t = Math.max(0, Math.min(thickness, slot.w / 2 - 2, slot.h / 2 - 2))
  const bottom = style === 'polaroid' ? Math.min(thickness * 2.6, slot.h / 2 - 4) : t
  return { top: t, right: t, bottom: Math.max(t, bottom), left: t }
}

export function ribbonSlot(w: number, h: number, count: number): SlotRect {
  return { index: 0, x: 0, y: 0, w: w * count, h, rotation: 0, kind: 'cell' }
}

// Later slots are drawn on top.
export function slotAt(slots: SlotRect[], px: number, py: number): SlotRect | null {
  for (let i = slots.length - 1; i >= 0; i--) {
    const s = slots[i]
    const local = rotate(px - s.x - s.w / 2, py - s.y - s.h / 2, -s.rotation)
    if (Math.abs(local.x) <= s.w / 2 && Math.abs(local.y) <= s.h / 2 && (!s.edges || onPaper(s.edges, px, py, s.w))) return s
  }
  return null
}

export function frameStyleFor(key: LayoutKey): FrameKind {
  return layoutDef(key).group === 'creative' ? 'polaroid' : 'equal'
}

export const slotCount = (slide: Slide) => ((slide.kind ?? 'photos') === 'photos' ? layoutDef(slide.layoutKey).cells.length : 0)

// One wide photo cut into the slides.
export function isPanorama(slides: Slide[], kind: CarouselKind) {
  return kind === 'panorama' && slides.length > 1
}

// The slides read as one picture: the background, the route and the texts run across them (a panorama, or a ribbon of photos).
export function isRibbon(slides: Slide[], kind: CarouselKind) {
  return kind !== 'slides' && slides.length > 1
}

// Offered in every group of the picker.
export const NO_PHOTO_LAYOUT: LayoutKey = 'g0'

// A ribbon's slide starts with a photo pinned over the shared map, so the map stays in sight.
export const RIBBON_LAYOUT: LayoutKey = 'c10'

// A panorama hides the other slides' slots.
export function hasVisiblePhotos(slides: Slide[], kind: CarouselKind) {
  if (isPanorama(slides, kind)) return Boolean(slides[0].slots[0])
  return slides.some((slide) => Object.keys(slide.slots).length > 0)
}

// Which slides there are and how they are shown: enough to tell whether a slide's exception applies.
export interface OverrideScope {
  slides: Slide[]
  carouselKind: CarouselKind
  mode: ProjectMode | null
}

// The first slide of a map project with a lone full frame and no photo in it: the plain "no photo" state, so the
// background and the route stay in sight instead of an empty frame.
export function showsBareBackground(scope: OverrideScope, index: number, key = scope.slides[index]?.layoutKey): boolean {
  const slide = scope.slides[index]
  if (index !== 0 || scope.mode !== 'map' || !slide || Object.keys(slide.slots).length) return false
  const { cells } = layoutDef(key)
  return cells.length === 1 && (cells[0].kind ?? 'cell') === 'cell'
}

// A photo fills this slide's frame (with its own spacing), so nothing under it shows.
export function slideCovered(collage: CollageStyle, scope: OverrideScope, index: number, W: number, H: number): boolean {
  const slide = scope.slides[index]
  if (!slide) return false
  return slideSlots(collage, scope, index, W, H).some(
    (slot) => slide.slots[slot.index] && (slot.kind === 'backdrop' || (slot.kind !== 'torn' && slot.rotation === 0 && slot.x <= 0.5 && slot.y <= 0.5 && slot.w >= W - 1 && slot.h >= H - 1)),
  )
}

export function photoCoversFrame(scope: OverrideScope, W: number, H: number, collage: CollageStyle): boolean {
  const { slides, carouselKind } = scope
  if (isPanorama(slides, carouselKind)) return Boolean(slides[0].slots[0])
  // A profile or a summary paints its own paper; a photo slide without frames shows the background whole.
  return slides.every((slide, i) => (slide.kind ?? 'photos') !== 'photos' || slideCovered(collage, scope, i, W, H))
}

// Does this slide take its own exception: a photo slide in a series of slides (never a panorama, nor a map project's map slide).
// An exception left on a slide that takes none (a lone slide, a format without a carousel) is kept, just not applied.
export function takesOverride(scope: OverrideScope, index: number): boolean {
  const slide = scope.slides[index]
  if (!slide) return false
  if (index === 0 && scope.mode === 'map') return false
  return scope.carouselKind === 'slides' && scope.slides.length > 1 && slotCount(slide) > 0
}

export function slideException(scope: OverrideScope, index: number): SlideCollageOverride | undefined {
  const slide = scope.slides[index]
  return takesOverride(scope, index) && 'collageOverride' in slide ? slide.collageOverride : undefined
}

// The project's collage style with this slide's exception laid over it. Returns the same object when none applies.
export function slideCollage(collage: CollageStyle, scope: OverrideScope, index: number): CollageStyle {
  const o = slideException(scope, index)
  if (!o) return collage
  const bg = o.background
  return {
    ...collage,
    ...(bg && { bgKind: bg.bgKind, bgColor: bg.bgColor, gradient: bg.gradient }),
    frame: o.frame ?? collage.frame,
    gap: o.spacing?.gap ?? collage.gap,
    margin: o.spacing?.margin ?? collage.margin,
  }
}

// Slot rectangles of a slide, with its own gap and margin. layoutKey lets a preview use another layout.
export function slideSlots(collage: CollageStyle, scope: OverrideScope, index: number, W: number, H: number, layoutKey = scope.slides[index]?.layoutKey ?? 'g1'): SlotRect[] {
  const slide = scope.slides[index]
  if (isTorn(layoutKey)) return tornSlots(layoutKey, slide && 'torn' in slide ? slide.torn : undefined, W, H)
  const c = slideCollage(collage, scope, index)
  return computeSlots(layoutDef(layoutKey), W, H, c.gap, c.margin)
}
