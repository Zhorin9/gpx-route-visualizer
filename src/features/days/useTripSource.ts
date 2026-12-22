import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '../../store/useAppStore'
import type { TripSource } from './model'
import { selectTripSource } from './source'

export default function useTripSource(): TripSource {
  return useAppStore(useShallow(selectTripSource))
}
