import { useAppStore } from '../../store/useAppStore'
import type { SectionData } from './data'
import { topKey, useSummitNames } from './names'

// Adds a range as a section, named after the map's best guess for its top when one is known.
export function addSectionFrom(data: SectionData, startIdx: number, endIdx: number): number | null {
  const key = topKey(data, startIdx, endIdx)
  const lookup = key ? useSummitNames.getState().byKey[key] : undefined
  const found = lookup?.status === 'done' ? lookup.candidates[0] : undefined
  return useAppStore
    .getState()
    .addSection(startIdx, endIdx, found ? { name: found.name, nameSource: 'osm', osm: { kind: found.kind } } : undefined)
}
