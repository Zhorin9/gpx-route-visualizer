import { useAppStore } from '../store/useAppStore'
import type { AppState } from '../store/types'

let atRest = useAppStore.getState()
// Kept outside of React: what opens while frames are being drawn needs the format from before them.
useAppStore.subscribe((s) => {
  if (!s.exporting) atRest = s
})

export const storeAtRest = (s: AppState): AppState => (s.exporting ? atRest : s)

// The store as it was before frames started running the document through other formats.
export default function useStoreAtRest(): AppState {
  return useAppStore(storeAtRest)
}
