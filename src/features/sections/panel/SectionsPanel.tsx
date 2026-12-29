import { useTranslation } from 'react-i18next'
import ColorField from '../../../components/fields/ColorField'
import CheckboxField from '../../../components/fields/CheckboxField'
import SliderField from '../../../components/fields/SliderField'
import Section from '../../../components/ui/Section'
import Segmented from '../../../components/ui/Segmented'
import { IconChevron, IconPlus, IconSearch, IconTrash } from '../../../components/icons'
import { useViewZoom } from '../../../components/viewZoom'
import { useProjectedTrack } from '../../../store/selectors'
import { sectionCardBox } from '../canvas/geometry'
import { formatDistance, formatGain, formatHeight } from '../../../core/units'
import { useAppStore } from '../../../store/useAppStore'
import { useActiveDataColor } from '../../data-color/useDataColoring'
import { climbCategory, type ClimbCategory } from '../../../utils/climbs'
import { addSectionFrom } from '../actions'
import { sectionStatsOf, statsOf, useSectionData, useSectionsUi, type DetectedClimb, type SectionData } from '../data'
import { categoryLabel, fallbackName, formatGrade, formatSplit, formatVam } from '../format'
import { GRADE_COLORS, MAX_SECTIONS, SCALE_MAX, SCALE_MIN, clipToRange, gradeColor, type SectionLabelField, type SectionLabelVariant, type SectionStyle, type SectionStats, type TrackSection } from '../../../core/model/sections'
import { useSummitLookup, useTopLookup } from '../names'
import type { SummitCandidate } from '../providers/summits'
import type { TKey } from '../../../i18n'
import '../sections.css'
import './SectionsPanel.css'

const STYLES: { value: SectionStyle; label: TKey }[] = [
  { value: 'color', label: 'sections.style.color' },
  { value: 'glow', label: 'sections.style.glow' },
  { value: 'thick', label: 'sections.style.thick' },
  { value: 'grade', label: 'sections.style.grade' },
]

const VARIANTS: { value: SectionLabelVariant; label: TKey }[] = [
  { value: 'plate', label: 'sections.variant.plate' },
  { value: 'legend', label: 'sections.variant.legend' },
  { value: 'minimal', label: 'sections.variant.minimal' },
]

const FIELDS: { value: SectionLabelField; label: TKey }[] = [
  { value: 'distance', label: 'sections.field.distance' },
  { value: 'gain', label: 'sections.field.gain' },
  { value: 'grade', label: 'sections.field.grade' },
  { value: 'category', label: 'sections.field.category' },
  { value: 'summit', label: 'sections.field.summit' },
  { value: 'time', label: 'sections.field.time' },
  { value: 'vam', label: 'sections.field.vam' },
]

const KIND_LABEL: Record<SummitCandidate['kind'], TKey> = {
  pass: 'sections.kind.pass',
  saddle: 'sections.kind.saddle',
  peak: 'sections.kind.peak',
  hut: 'sections.kind.hut',
  viewpoint: 'sections.kind.viewpoint',
}

// HC reads darkest, category 4 lightest, on the same scale as the gradient.
const CATEGORY_BAND: Record<ClimbCategory, number> = { HC: 4, '1': 3, '2': 2, '3': 1, '4': 0 }

function CategoryBadge({ category }: { category: ClimbCategory | null }) {
  if (!category) return <span className="section-cat none" aria-hidden="true" />
  const band = CATEGORY_BAND[category]
  return (
    <span className="section-cat" style={{ background: GRADE_COLORS[band], color: band >= 3 ? '#ffffff' : '#1c1e1c' }}>
      {category}
    </span>
  )
}

// The shape of a climb, coloured by its gradient: a small picture of what the row is.
function ClimbShape({ data, startIdx, endIdx }: { data: SectionData; startIdx: number; endIdx: number }) {
  const W = 64
  const H = 30
  const n = 24
  const km0 = data.cumKm[startIdx]
  const span = data.cumKm[endIdx] - km0 || 1
  let i = startIdx
  const xs: number[] = []
  const vs: number[] = []
  const gs: number[] = []
  for (let k = 0; k <= n; k++) {
    const km = km0 + (span * k) / n
    while (i < endIdx && data.cumKm[i] < km) i++
    xs.push((W * k) / n)
    vs.push(data.ele[i])
    gs.push(data.grade[i] ?? 0)
  }
  const finite = vs.filter(Number.isFinite)
  const lo = Math.min(...finite)
  const hi = Math.max(...finite)
  const y = (v: number) => H - 2 - ((v - lo) / (hi - lo || 1)) * (H - 4)
  return (
    <svg className="section-shape" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {xs.slice(0, -1).map((x, k) =>
        Number.isFinite(vs[k]) && Number.isFinite(vs[k + 1]) ? (
          <path key={k} d={`M${x} ${H}L${x} ${y(vs[k])}L${xs[k + 1]} ${y(vs[k + 1])}L${xs[k + 1]} ${H}Z`} fill={gradeColor(gs[k])} />
        ) : null,
      )}
    </svg>
  )
}

function useFigures() {
  const units = useAppStore((s) => s.statsContent.units)
  return (stats: SectionStats) => {
    const parts = [formatDistance(stats.lengthKm, units, 1), stats.gainM > 0 ? formatGain(stats.gainM, units) : formatHeight(stats.gainM, units), formatGrade(stats.avgGrade)]
    if (stats.timeS != null) parts.push(formatSplit(stats.timeS))
    if (stats.vam != null) parts.push(formatVam(stats.vam, units))
    return parts
  }
}

function NameStatus({ lookup, fallback }: { lookup: ReturnType<typeof useTopLookup>; fallback: string }) {
  const { t } = useTranslation()
  if (lookup?.status === 'loading') return <span className="section-name pending">{t('sections.searching')}</span>
  const found = lookup?.status === 'done' ? lookup.candidates[0] : undefined
  if (!found) return <span className="section-name">{fallback}</span>
  return (
    <span className="section-name">
      {found.name}
      <span className="section-source">{t('sections.fromOsm', { kind: t(KIND_LABEL[found.kind]) })}</span>
    </span>
  )
}

function ClimbRow({ climb, index, data, full }: { climb: DetectedClimb; index: number; data: SectionData; full: boolean }) {
  const { t } = useTranslation()
  const units = useAppStore((s) => s.statsContent.units)
  const range = useAppStore((s) => s.range)
  const figures = useFigures()
  const lookup = useTopLookup(data, climb.startIdx, climb.endIdx)
  const stats = statsOf(data, climb.startIdx, climb.endIdx)
  const { setHover, setOpenId, setDraft } = useSectionsUi.getState()
  if (!stats) return null
  const outside = !clipToRange(climb.startIdx, climb.endIdx, range)
  const lit = { startIdx: climb.startIdx, endIdx: climb.endIdx }
  const add = () => {
    const id = addSectionFrom(data, climb.startIdx, climb.endIdx)
    if (id != null) {
      setDraft(null)
      setHover(null)
      setOpenId(id)
    }
  }
  return (
    <li
      className={outside ? 'section-row climb is-outside' : 'section-row climb'}
      onPointerEnter={() => setHover(lit)}
      onPointerLeave={() => setHover(null)}
      onFocus={() => setHover(lit)}
      onBlur={() => setHover(null)}
    >
      <ClimbShape data={data} startIdx={climb.startIdx} endIdx={climb.endIdx} />
      <CategoryBadge category={climb.category} />
      <div className="section-row-main">
        <NameStatus lookup={lookup} fallback={fallbackName(index, data.cumKm[climb.startIdx], true, units)} />
        <span className="section-figures">{outside ? t('sections.outside') : figures(stats).join(' · ')}</span>
      </div>
      <button
        type="button"
        className="icon-btn section-add"
        onClick={add}
        disabled={full}
        aria-label={t('sections.addClimb')}
        title={full ? t('sections.full', { max: MAX_SECTIONS }) : t('sections.addClimb')}
      >
        <IconPlus />
      </button>
    </li>
  )
}

// Brings a section into the view: with zoomIn the view zooms to it; otherwise a view already zoomed only moves to it.
function useFocusSection() {
  const projected = useProjectedTrack()
  return (section: TrackSection, zoomIn: boolean) => {
    const view = useViewZoom.getState()
    if (!projected || (!zoomIn && view.zoom <= 1)) return
    const box = sectionCardBox(projected, section.startIdx, section.endIdx, useAppStore.getState().routeTransform)
    if (!box) return
    const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
    view.focusOn(zoomIn ? { ...centre, box: { w: box.w, h: box.h } } : centre)
  }
}

function SectionSettings({ section, data, lookup }: { section: TrackSection; data: SectionData; lookup: ReturnType<typeof useTopLookup> }) {
  const { t } = useTranslation()
  const update = useAppStore((s) => s.updateSection)
  const remove = useAppStore((s) => s.removeSection)
  const routeColored = useActiveDataColor() != null
  const candidates = lookup?.status === 'done' ? lookup.candidates : []
  const set = (patch: Partial<TrackSection>) => update(section.id, patch)
  // Read from the store, not the render: two quick clicks both count.
  const toggleField = (field: SectionLabelField) => {
    const current = useAppStore.getState().sections.find((s) => s.id === section.id)?.labelFields ?? section.labelFields
    set({ labelFields: current.includes(field) ? current.filter((f) => f !== field) : FIELDS.map((f) => f.value).filter((f) => f === field || current.includes(f)) })
  }
  const hasTime = sectionStatsOf(data, section)?.timeS != null
  const focus = useFocusSection()

  return (
    <div className="section-settings">
      {candidates.length > 0 && (
        <div className="field">
          <span className="field-label">{t('sections.namesFromMap')}</span>
          <div className="filter-chips" role="radiogroup" aria-label={t('sections.namesFromMap')}>
            {candidates.slice(0, 4).map((c) => (
              <button
                key={c.name}
                type="button"
                role="radio"
                aria-checked={section.nameSource === 'osm' && section.name === c.name}
                className="filter-chip"
                onClick={() => set({ name: c.name, nameSource: 'osm', osm: { kind: c.kind } })}
              >
                {c.name} · {Math.round(c.distanceM)} m
              </button>
            ))}
          </div>
        </div>
      )}
      <Segmented label={t('sections.styleLabel')} showLabel value={section.style} options={STYLES.map((o) => ({ ...o, label: t(o.label) }))} onChange={(style) => set({ style })} />
      {section.style !== 'grade' && <ColorField label={t('sections.color')} value={section.color} onChange={(color) => set({ color })} />}
      {section.style === 'grade' && (
        <div className="section-grade-scale" aria-label={t('sections.gradeScale')}>
          {GRADE_COLORS.map((c, i) => (
            <span key={c} style={{ background: c }}>
              {['0', '3', '6', '9', '12+'][i]}
            </span>
          ))}
        </div>
      )}
      <SliderField
        label={t('sections.lineScale')}
        unit="%"
        min={SCALE_MIN * 100}
        max={SCALE_MAX * 100}
        step={5}
        value={Math.round((section.lineScale ?? 1) * 100)}
        defaultValue={100}
        onChange={(pct) => set({ lineScale: pct / 100 })}
      />
      {routeColored && section.style !== 'grade' && <p className="hint">{t('sections.coversDataColor')}</p>}
      <CheckboxField label={t('sections.showLabel')} checked={section.label} onChange={(label) => set({ label })} />
      {section.label && (
        <>
          <Segmented label={t('sections.variantLabel')} showLabel value={section.labelVariant} options={VARIANTS.map((o) => ({ ...o, label: t(o.label) }))} onChange={(labelVariant) => set({ labelVariant })} />
          <SliderField
            label={t('sections.labelScale')}
            unit="%"
            min={SCALE_MIN * 100}
            max={SCALE_MAX * 100}
            step={5}
            value={Math.round((section.labelScale ?? 1) * 100)}
            defaultValue={100}
            onChange={(pct) => set({ labelScale: pct / 100 })}
          />
          <div className="field">
            <span className="field-label">{t('sections.fieldsLabel')}</span>
            <div className="filter-chips" role="group" aria-label={t('sections.fieldsLabel')}>
              {FIELDS.filter((f) => hasTime || (f.value !== 'time' && f.value !== 'vam')).map((f) => (
                <button key={f.value} type="button" role="checkbox" aria-checked={section.labelFields.includes(f.value)} className="filter-chip" onClick={() => toggleField(f.value)}>
                  {t(f.label)}
                </button>
              ))}
            </div>
            {!hasTime && <p className="hint">{t('sections.noTime')}</p>}
          </div>
        </>
      )}
      <div className="section-actions">
        <button type="button" className="section-zoom" onClick={() => focus(section, true)}>
          <IconSearch />
          {t('sections.zoomTo')}
        </button>
        {section.labelOffset && section.label && (
          <button type="button" className="section-zoom" onClick={() => set({ labelOffset: undefined })}>
            {t('sections.labelReset')}
          </button>
        )}
      </div>
      <button type="button" className="section-remove" onClick={() => remove(section.id)}>
        <IconTrash />
        {t('sections.remove')}
      </button>
    </div>
  )
}

function SectionRow({ section, index, data }: { section: TrackSection; index: number; data: SectionData }) {
  const { t } = useTranslation()
  const units = useAppStore((s) => s.statsContent.units)
  const range = useAppStore((s) => s.range)
  const update = useAppStore((s) => s.updateSection)
  const openId = useSectionsUi((s) => s.openId)
  const { setOpenId, setHover } = useSectionsUi.getState()
  const focus = useFocusSection()
  const figures = useFigures()
  const lookup = useTopLookup(data, section.startIdx, section.endIdx)
  const stats = sectionStatsOf(data, section)
  const open = openId === section.id
  const outside = !clipToRange(section.startIdx, section.endIdx, range)
  const guess = section.nameSource === 'auto' && lookup?.status === 'done' ? lookup.candidates[0] : undefined
  const fallback = fallbackName(index, data.cumKm[section.startIdx], (stats?.gainM ?? 0) > 0, units)
  const placeholder = lookup?.status === 'loading' ? t('sections.searching') : (guess?.name ?? fallback)
  const category = stats ? climbCategory(stats) : null
  const lit = { startIdx: section.startIdx, endIdx: section.endIdx }
  const swatch = section.style === 'grade' ? `linear-gradient(90deg, ${GRADE_COLORS.join(', ')})` : section.color

  return (
    <li className={open ? 'section-row own open' : 'section-row own'} onPointerEnter={() => setHover(lit)} onPointerLeave={() => setHover(null)}>
      <div className="section-row-head">
        <span className="section-swatch" style={{ background: swatch }} aria-hidden="true" />
        <div className="section-row-main">
          <div className="section-name-field">
            <input
              type="text"
              value={section.name}
              placeholder={placeholder}
              aria-label={t('sections.name')}
              onChange={(e) => update(section.id, e.target.value.trim() ? { name: e.target.value, nameSource: 'user' } : { name: '', nameSource: 'auto', osm: undefined })}
            />
            {section.nameSource === 'user' && (
              <button type="button" className="section-name-reset" onClick={() => update(section.id, { name: '', nameSource: 'auto', osm: undefined })} title={t('sections.nameFromMap')}>
                {t('sections.nameFromMapShort')}
              </button>
            )}
          </div>
          <span className="section-figures">
            {category && <span className="section-cat-inline">{categoryLabel(category)}</span>}
            {outside ? t('sections.outside') : stats ? figures(stats).join(' · ') : ''}
          </span>
        </div>
        <button type="button" className="icon-btn" aria-expanded={open} aria-label={t('sections.settings')} onClick={() => {
            setOpenId(open ? null : section.id)
            // Going from one section to the next, a zoomed view follows.
            if (!open) focus(section, false)
          }}>
          <IconChevron className={open ? 'chevron' : 'chevron collapsed'} />
        </button>
      </div>
      {open && <SectionSettings section={section} data={data} lookup={lookup} />}
    </li>
  )
}

export default function SectionsPanel() {
  const { t } = useTranslation()
  const data = useSectionData()
  const sections = useAppStore((s) => s.sections)
  const ranges = data ? [...data.climbs, ...sections] : []
  useSummitLookup(data, ranges, true)

  if (!data) return <p className="hint">{t('sections.noRoute')}</p>
  // Without heights there is no profile to mark a range on either.
  if (!data.hasElevation && !sections.length) return <p className="hint">{t('sections.profile.noElevation')}</p>
  const full = sections.length >= MAX_SECTIONS
  const climbs = data.climbs.filter((c) => !sections.some((s) => s.startIdx === c.startIdx && s.endIdx === c.endIdx))

  return (
    <div className="sections-panel">
      {climbs.length > 0 && <p className="hint">{t('sections.intro')}</p>}
      <Section title={t('sections.yours', { count: sections.length, max: MAX_SECTIONS })}>
        {sections.length ? (
          <ul className="section-list">
            {sections.map((s, i) => (
              <SectionRow key={s.id} section={s} index={i} data={data} />
            ))}
          </ul>
        ) : (
          <p className="hint">{t(climbs.length ? 'sections.empty' : 'sections.emptyNoClimbs')}</p>
        )}
      </Section>
      {climbs.length > 0 && (
        <Section title={t('sections.climbs')}>
          <ul className="section-list">
            {climbs.map((c) => (
              <ClimbRow key={`${c.startIdx}-${c.endIdx}`} climb={c} index={data.climbs.indexOf(c)} data={data} full={full} />
            ))}
          </ul>
        </Section>
      )}
      {ranges.length > 0 && <p className="section-attribution">{t('sections.attribution')}</p>}
    </div>
  )
}
