import { FORMATS } from '../../../core/formats/registry'
import type { SlideRange } from '../../../store/selectors'
import type { AppState } from '../../../store/types'
import { fromBox, slideBox } from '../../../utils/wrappers'

export interface MapWindow {
  x: number
  width: number
}

// The part of the carousel's map drawn under these slides, in its own pixels. Under a wrapper the map shrinks into the
// first slide's box, so more of it shows; a blur also needs what lies just past the border.
export function mapWindow(s: Pick<AppState, 'aspectKey' | 'slides' | 'carouselKind' | 'wrapper' | 'map'>, { from, count }: SlideRange): MapWindow {
  const { w, h } = FORMATS[s.aspectKey]
  const box = slideBox(s, 0, w, h)
  const ends = [from * w, (from + count) * w]
  const xs = box ? ends.flatMap((x) => [fromBox(box, w, h, x, 0).x, fromBox(box, w, h, x, h).x]) : ends
  const reach = s.map.kind === 'tiles' ? s.map.blur * 3 : 0
  const x = Math.max(0, Math.floor(Math.min(...xs) - reach))
  return { x, width: Math.max(0, Math.min(s.slides.length * w, Math.ceil(Math.max(...xs) + reach)) - x) }
}
