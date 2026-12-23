import { useMemo } from 'react'
import { provideSheetTool } from '../../components/sheetTool'
import { registerPanelSection } from '../../core/panel/registry'
import { addRouteDecoration, addRouteLabels } from '../../core/route/providers'
import { useAppStore } from '../../store/useAppStore'
import { provideProfileBands, type ProfileBand } from '../elevation-profile/bands'
import SectionDecoration from './canvas/SectionDecoration'
import SectionLabels from './canvas/SectionLabel'
import { sectionStatsOf, useSectionData, useSectionsPageOpen, SECTIONS_PAGE, SECTIONS_HOST_PAGE } from './data'
import { sectionName } from './format'
import { gradeColor } from '../../core/model/sections'
import { osmGuess, topKey, useSummitNames } from './names'
import SectionsPanel from './panel/SectionsPanel'
import SectionProfile, { SECTION_PROFILE_HEIGHT } from './profile/SectionProfile'

// The sections on the card's elevation chart, in their colour and with the name the label shows.
function useSectionBands(): ProfileBand[] {
  const sections = useAppStore((s) => s.sections)
  const units = useAppStore((s) => s.statsContent.units)
  const names = useSummitNames((s) => s.byKey)
  const data = useSectionData()
  return useMemo(() => {
    if (!data || !sections.length) return NO_BANDS
    return sections.map((s, i): ProfileBand => {
      const key = topKey(data, s.startIdx, s.endIdx)
      const guess = osmGuess(s, key ? (names[key] ?? null) : null)
      return {
        key: String(s.id),
        startIdx: s.startIdx,
        endIdx: s.endIdx,
        color: s.color,
        colorAt: s.style === 'grade' ? gradeColor : undefined,
        name: guess?.name ?? sectionName(s, i, sectionStatsOf(data, s), data.cumKm[s.startIdx], units),
      }
    })
  }, [sections, units, names, data])
}

const NO_BANDS: ProfileBand[] = []

export function registerSections() {
  addRouteDecoration(SectionDecoration)
  addRouteLabels(SectionLabels)
  provideProfileBands(useSectionBands)
  provideSheetTool({ useActive: useSectionsPageOpen, height: SECTION_PROFILE_HEIGHT, Component: SectionProfile })
  registerPanelSection({ id: SECTIONS_PAGE, label: 'sections.page', tab: 'route', insidePage: SECTIONS_HOST_PAGE, order: 30, Component: SectionsPanel })
}
