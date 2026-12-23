import { useShallow } from 'zustand/react/shallow'
import { useSlidesInView } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import { mapWindow } from '../model/window'

export function useMapWindow() {
  const slides = useSlidesInView()
  return useAppStore(useShallow((s) => mapWindow(s, slides)))
}
