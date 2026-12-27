import { create } from 'zustand'
import { FORMATS } from '../../core/formats/registry'
import { isTorn, tornSlots, type TornLine } from '../../core/torn/model'
import { useAppStore } from '../../store/useAppStore'
import type { SlotRect } from '../../utils/layouts'

// The tears while one is being dragged: only the paper follows the pointer, the map and the undo step wait for the release.
export const useTornDrag = create<{ slide: number; lines: TornLine[] } | { slide: null; lines: null }>(() => ({ slide: null, lines: null }))

export function useDraggedSlot(slide: number, slot: SlotRect): SlotRect {
  const lines = useTornDrag((d) => (d.slide === slide ? d.lines : null))
  const own = useAppStore((s) => s.slides[slide])
  const { w, h } = FORMATS[useAppStore((s) => s.aspectKey)]
  if (!lines || !slot.edges || !isTorn(own.layoutKey)) return slot
  return tornSlots(own.layoutKey, 'torn' in own ? own.torn : undefined, w, h, lines).find((s) => s.index === slot.index) ?? slot
}
