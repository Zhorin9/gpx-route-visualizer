import { FORMATS, defaultTitlePlace, textColumn } from '../core/formats/registry'
import { isTorn } from '../core/torn/model'
import { averageColor } from '../utils/averageColor'
import { INK, PAPER, contrastRatio } from '../utils/color'
import { coverLayout } from '../utils/image'
import { isPanorama, slideSlots } from '../utils/layouts'
import { isPhotoSlide } from '../utils/series'
import type { SlideId } from '../types'
import type { AppState } from './types'

const READABLE = 4.5
// The title with the stats under it, in frame pixels.
const HEADER_HEIGHT = 175

// The colour of the torn photo where the title and the stats stand; null when there is no such photo under them.
function headerGround(s: AppState): string | null {
  const slide = s.slides[0]
  if (!isPhotoSlide(slide) || !isTorn(slide.layoutKey) || isPanorama(s.slides, s.carouselKind)) return null
  const own = slide.slots[0]
  const image = s.photos.find((p) => p.id === own?.photoId)?.image
  const { w, h } = FORMATS[s.aspectKey]
  const slot = slideSlots(s.collage, s, 0, w, h).find((x) => x.index === 0)
  if (!own || !image?.width || !slot) return null
  const drawn = coverLayout(image.width, image.height, slot.w, slot.h, own.zoom, own.offsetX, own.offsetY)
  const scale = drawn.width / image.width
  const column = textColumn(s.aspectKey)
  const top = defaultTitlePlace(s.aspectKey).y
  return averageColor(image, { x: (column.x - slot.x - drawn.x) / scale, y: (top - slot.y - drawn.y) / scale, w: column.w / scale, h: HEADER_HEIGHT / scale })
}

// With auto contrast the title and the stats are drawn light or dark to be read on a torn photo. Their own colours stay
// as they are, for the elements that share them off the photo. One picked meanwhile wins. `recoloured`: the change
// itself brings new colours.
export function withTornInk(s: AppState, patch: Partial<AppState>, recoloured = false): Partial<AppState> {
  const next = { ...s, ...patch }
  const first = next.slides[0]
  if (!isPhotoSlide(first)) return patch
  const had = recoloured ? undefined : first.torn?.ink
  const ground = next.collage.autoContrast ? headerGround(next) : null
  if (!ground && !first.torn?.ink) return patch

  const lost = (color: string) => ground !== null && contrastRatio(color, ground) < READABLE
  const now = { title: titleColor(next), stats: next.statsStyle.color }
  const over = (key: 'title' | 'stats') => (!had || had[key] === now[key] ? now[key] : null)
  const { ink: _ink, ...torn } = first.torn ?? {}
  const to = ground && contrastRatio(INK, ground) > contrastRatio(PAPER, ground) ? INK : PAPER
  const ink = ground && { to: { title: lost(now.title) ? to : now.title, stats: lost(now.stats) ? to : now.stats }, title: over('title'), stats: over('stats') }
  return { ...patch, slides: next.slides.map((slide, i) => (i === 0 ? { ...first, torn: ink ? { ...torn, ink } : torn } : slide)) }
}

const titleColor = (s: AppState) => s.texts.find((t) => t.role === 'title')?.color ?? s.titleStyle.color

function inkOf(s: AppState, slideId: SlideId | undefined) {
  const slide = s.slides[0]
  if (!s.collage.autoContrast || slide.id !== slideId || !isPhotoSlide(slide) || !isTorn(slide.layoutKey)) return undefined
  return slide.torn?.ink
}

// Whether the title and the stats of a slide stand on a torn photo rather than on the background.
export const onTornPhoto = (s: AppState, slideId: SlideId | undefined) => !!inkOf(s, slideId)

// The colour to draw the title or the stats of a slide in.
export function tornInk(s: AppState, key: 'title' | 'stats', color: string, slideId: SlideId | undefined): string {
  const ink = inkOf(s, slideId)
  return ink && ink[key] === color ? ink.to[key] : color
}
