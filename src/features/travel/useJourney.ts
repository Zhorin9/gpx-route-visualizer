import { useAppStore } from '../../store/useAppStore'
import { memoOne } from '../../utils/memo'
import { journeyOf } from './model/journey'
import type { TrackPart } from '../../types'

const NO_PARTS: TrackPart[] = []
const journeyFor = memoOne(journeyOf)

// The newest trip, for handlers that may run before the next render.
export function journeyNow() {
  const s = useAppStore.getState()
  return s.travelPending ?? journeyFor(s.routeSource?.parts ?? NO_PARTS, s.draftStop)
}

export function useJourney() {
  const parts = useAppStore((s) => s.routeSource?.parts ?? NO_PARTS)
  const draft = useAppStore((s) => s.draftStop)
  const pending = useAppStore((s) => s.travelPending)
  return pending ?? journeyFor(parts, draft)
}
