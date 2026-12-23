import { nextId } from '../../store/defaults'
import { useAppStore } from '../../store/useAppStore'
import { addStop, insertStop, type Journey } from './model/journey'
import { journeyNow, useJourney } from './useJourney'
import type { Stop } from '../../types'

const change = (j: Journey, label: string) => useAppStore.getState().setJourney(j, label)

// `into`: the leg the stop splits; by default the one picked for it, if any. `name`: the place's name, when it is still being looked up.
export function addAt(stop: Omit<Stop, 'id'>, into = useAppStore.getState().travelInsert, name?: Promise<string>) {
  const { nextMode, selectTravel, setTravelInsert, nameStop } = useAppStore.getState()
  const journey = journeyNow()
  const added = { ...stop, id: nextId(journey.stops) }
  setTravelInsert(null)
  if (into != null && into < journey.legs.length) {
    selectTravel({ kind: 'stop', id: added.id })
    void change(insertStop(journey, added, into), 'insert')
  } else {
    const next = addStop(journey, added, nextMode)
    // The new leg is the one to look at next.
    if (next.legs.length) selectTravel({ kind: 'leg', index: next.legs.length - 1 })
    void change(next, 'add')
  }
  if (name) nameStop(added.id, name)
}

export const useTravelActions = () => ({ journey: useJourney(), change, addAt })

export const stopLetter = (index: number) => (index < 26 ? String.fromCharCode(65 + index) : String(index + 1))
