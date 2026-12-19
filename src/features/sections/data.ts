import { create } from 'zustand'
import { dataSeries } from '../../core/data/sources'
import { useDayBreaks, useTrackCumKm } from '../../store/selectors'
import { selectTrack } from '../../store/derived'
import { useAppStore } from '../../store/useAppStore'
import { memoOne } from '../../utils/memo'
import { climbCategory, DEFAULT_CLIMB_THRESHOLDS, detectClimbs, type Climb, type ClimbCategory } from '../elevation-profile/model/climbs'
import { sectionStats, type SectionStats, type TrackSection } from './model'
import type { GpxPoint, GpxTrack } from '../../types'

export interface DetectedClimb extends Climb {
  category: ClimbCategory | null
}

export interface SectionData {
  points: GpxPoint[]
  ele: Float32Array
  grade: Float32Array
  cumKm: Float64Array
  breaks: readonly number[]
  hasElevation: boolean
  // On the whole track, as the sections are.
  climbs: DetectedClimb[]
}

// Same heights as the elevation chart, so a climb added here keeps the chart's figures.
const sectionData = memoOne((track: GpxTrack, cumKm: Float64Array, breaks: readonly number[]): SectionData => {
  const ele = dataSeries(track, cumKm, 'elevation')
  const hasElevation = track.points.some((p) => Number.isFinite(p.ele) && p.ele !== 0)
  const climbs = hasElevation ? detectClimbs(ele, cumKm, 0, track.points.length - 1, DEFAULT_CLIMB_THRESHOLDS) : []
  return {
    points: track.points,
    ele,
    grade: dataSeries(track, cumKm, 'grade'),
    cumKm,
    breaks,
    hasElevation,
    climbs: climbs.map((c) => ({ ...c, category: climbCategory(c) })),
  }
})

export function useSectionData(): SectionData | null {
  const track = useAppStore(selectTrack)
  const cumKm = useTrackCumKm()
  const breaks = useDayBreaks()
  if (!track || !cumKm || track.points.length < 2) return null
  return sectionData(track, cumKm, breaks)
}

const statsCache = new WeakMap<SectionData, Map<string, SectionStats | null>>()

export function statsOf(data: SectionData, startIdx: number, endIdx: number): SectionStats | null {
  let byRange = statsCache.get(data)
  if (!byRange) statsCache.set(data, (byRange = new Map()))
  const key = `${startIdx}:${endIdx}`
  if (!byRange.has(key)) byRange.set(key, sectionStats(data.ele, data.cumKm, data.points, startIdx, endIdx))
  return byRange.get(key) ?? null
}

export const sectionStatsOf = (data: SectionData, section: Pick<TrackSection, 'startIdx' | 'endIdx'>) => statsOf(data, section.startIdx, section.endIdx)

// What the editor shows for a moment and never saves: the range being picked, the row under the pointer.
interface SectionsUi {
  // Whole-track indices of the range dragged out on the cross-section, before it is added.
  draft: { startIdx: number; endIdx: number } | null
  // A climb or section lit up on the map while its row or band is hovered.
  hover: { startIdx: number; endIdx: number } | null
  // The section whose settings are open.
  openId: number | null
  setDraft: (draft: SectionsUi['draft']) => void
  setHover: (hover: SectionsUi['hover']) => void
  setOpenId: (id: number | null) => void
}

export const useSectionsUi = create<SectionsUi>((set) => ({
  draft: null,
  hover: null,
  openId: null,
  setDraft: (draft) => set({ draft }),
  setHover: (hover) => set({ hover }),
  setOpenId: (openId) => set({ openId }),
}))

export const SECTIONS_PAGE = 'sections'
// Odcinki sit on Trasa's "Na trasie" page, with the places and the km markers.
export const SECTIONS_HOST_PAGE = 'onRoute'

// The cross-section under the sheet grows into a tool while the page holding Odcinki is open.
export const useSectionsPageOpen = () => useAppStore((s) => s.activeTab === 'route' && s.subTabs.route === SECTIONS_HOST_PAGE)
