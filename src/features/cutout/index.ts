import { useAppStore } from '../../store/useAppStore'
import { dropMasksExcept } from './store'

// A removed photo takes its mask with it.
export function registerCutout() {
  useAppStore.subscribe((s, prev) => {
    if (s.photos !== prev.photos) dropMasksExcept(new Set(s.photos.map((p) => p.id)))
  })
}
