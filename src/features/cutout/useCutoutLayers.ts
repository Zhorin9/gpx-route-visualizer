import { cutoutLayer, type LayerKey } from '../../core/canvas/layers'
import { useAppStore } from '../../store/useAppStore'
import type { SlotRect } from '../../utils/layouts'
import { useMaskedPhotoIds } from './store'

// The slots whose cutout is on and ready, in slide order.
export function useCutoutLayers(shown: SlotRect[][] | null, panorama: boolean): LayerKey[] {
  const slides = useAppStore((s) => s.slides)
  const masks = useMaskedPhotoIds()
  if (!shown || panorama) return []
  return shown.flatMap((slots, slide) =>
    slots.flatMap((slot) => {
      const a = slides[slide]?.slots[slot.index]
      return a?.cutout && masks.has(a.photoId) ? [cutoutLayer(slide, slot.index)] : []
    }),
  )
}
