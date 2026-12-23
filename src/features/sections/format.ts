import i18n from '../../i18n'
import { formatDistance, formatGain, formatHeight, heightIn, heightUnit, type Units } from '../../core/units'
import { formatNumber } from '../../utils/format'
import type { ClimbCategory } from '../../utils/climbs'
import type { SectionLabelField, SectionStats, TrackSection } from '../../core/model/sections'

// 42:10 under an hour, 1:12:05 over it: a split time, as a sports watch shows it.
export function formatSplit(seconds: number): string {
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`
}

export const formatGrade = (pct: number) => `${formatNumber(pct, 1)}%`

export const formatVam = (mPerH: number, units: Units) => `${formatNumber(Math.round(heightIn(mPerH, units) / 10) * 10)} ${heightUnit(units)}/h`

export const categoryLabel = (category: ClimbCategory) => (category === 'HC' ? 'HC' : i18n.t('sections.category', { n: category }))

// "Podjazd 2 · km 6,2": until the map or the user names it.
export function fallbackName(index: number, startKm: number, climb: boolean, units: Units): string {
  const km = formatDistance(startKm, units, 1)
  return i18n.t(climb ? 'sections.fallbackClimb' : 'sections.fallbackSection', { n: index + 1, km })
}

export function sectionName(section: TrackSection, index: number, stats: SectionStats | null, startKm: number, units: Units): string {
  if (section.name.trim()) return section.name.trim()
  return fallbackName(index, startKm, (stats?.gainM ?? 0) > 0, units)
}

// The figures a label shows, in the order the fields are listed; missing ones (no clock, no height) drop out.
export function labelFigures(fields: SectionLabelField[], stats: SectionStats, category: ClimbCategory | null, summitEle: number | undefined, units: Units): { field: SectionLabelField; text: string }[] {
  const out: { field: SectionLabelField; text: string }[] = []
  for (const field of fields) {
    let text: string | null = null
    if (field === 'distance') text = formatDistance(stats.lengthKm, units, 1)
    else if (field === 'gain') text = stats.gainM > 0 ? formatGain(stats.gainM, units) : formatHeight(stats.gainM, units)
    else if (field === 'grade') text = formatGrade(stats.avgGrade)
    else if (field === 'category') text = category ? categoryLabel(category) : null
    else if (field === 'summit') text = summitEle != null && Number.isFinite(summitEle) ? formatHeight(summitEle, units) : null
    else if (field === 'time') text = stats.timeS != null ? formatSplit(stats.timeS) : null
    else if (field === 'vam') text = stats.vam != null ? formatVam(stats.vam, units) : null
    if (text) out.push({ field, text })
  }
  return out
}
