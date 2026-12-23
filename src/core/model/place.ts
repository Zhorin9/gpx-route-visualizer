import { clamp } from '../../utils/math'
import type { Slide, SlideId } from '../../types'

// Random at the start, so slides of a saved project never share an id with new ones.
const RUN = Math.random().toString(36).slice(2, 8)
let made = 0
export const newSlideId = (): SlideId => `${RUN}-${++made}`

// How near the right edge an element may be left when the slides after it go.
export const EDGE = 60

type Owned = { slide?: SlideId }
type Move<T> = (item: T, dx: number) => T
type Slides = readonly Pick<Slide, 'id'>[]

export const shiftX = <T extends { x: number }>(item: T, dx: number): T => ({ ...item, x: item.x + dx })

// An element without a slide stands on the first one; -1 when its slide isn't shown.
export const slideIndex = (slides: Slides, id: SlideId | undefined): number => (id == null ? 0 : slides.findIndex((s) => s.id === id))

// `x` decides which slide an element is on: over a border it goes to the neighbour, past either end of the series it stays.
export function settled<T extends Owned>(item: T, x: number, slides: Slides, w: number, move: Move<T>): T {
  const from = slideIndex(slides, item.slide)
  if (from < 0) return item
  const to = clamp(from + Math.floor(x / w), 0, slides.length - 1)
  return to === from ? item : { ...move(item, (from - to) * w), slide: slides[to].id }
}

// With the last slides gone, what stood on them waits at the right edge of the last one left, where it can be reached.
export function gathered<T extends Owned>(item: T, x: number, slides: Slides, w: number, move: Move<T>): T {
  const last = slides.length - 1
  const at = slideIndex(slides, item.slide)
  if (at >= 0 && (at < last || x <= w - EDGE)) return item
  return { ...move(item, w - EDGE - x), slide: slides[last].id }
}

export const settledX = <T extends Owned & { x: number }>(item: T, slides: Slides, w: number): T => settled(item, item.x, slides, w, shiftX)
export const gatheredX = <T extends Owned & { x: number }>(item: T, slides: Slides, w: number): T => gathered(item, item.x, slides, w, shiftX)
