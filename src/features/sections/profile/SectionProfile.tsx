import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { distanceIn, distanceUnit, formatDistance, formatGain, formatHeight } from '../../../core/units'
import { formatNumber } from '../../../utils/format'
import useElementSize from '../../../hooks/useElementSize'
import { useAppStore } from '../../../store/useAppStore'
import { posAtDistance } from '../../../utils/geometry'
import { clamp } from '../../../utils/math'
import { useAnimationHead } from '../../animation/hooks'
import { categoryLabel, formatGrade, sectionName } from '../format'
import { sampleByDistance } from '../../elevation-profile/model/profile'
import { MAX_SECTIONS, clipToBreaks, clipToRange, gradeColor, type TrackSection } from '../../../core/model/sections'
import { osmGuess, topKey, useSummitNames } from '../names'
import { sectionStatsOf, statsOf, useSectionData, useSectionsUi, type SectionData } from '../data'
import { addSectionFrom } from '../actions'
import '../sections.css'

export const SECTION_PROFILE_HEIGHT = 140
const TOP = 30
const BOTTOM = 20
const SNAP_PX = 10
// A tap that moves less than this picks what is under it instead of drawing a range.
const TAP_PX = 4
// The map's zoom buttons stand over the right end of the cross-section.
const ZOOM_ROOM = 56
const KM_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200]
const HEIGHT_STEPS = [10, 20, 50, 100, 200, 500, 1000]

type Range = { startIdx: number; endIdx: number }
type Drag = { mode: 'new' | 'start' | 'end'; fixed: number; downX: number; moved: boolean; lo: number; hi: number }

// The day the index lies in, so a range never crosses a night.
function dayBounds(idx: number, breaks: readonly number[], lo: number, hi: number): [number, number] {
  let from = lo
  let to = hi
  for (const b of breaks) {
    if (b <= idx) from = Math.max(from, b)
    else to = Math.min(to, b - 1)
  }
  return [from, to]
}

function niceStep(span: number, room: number, steps: number[]): number {
  return steps.find((s) => span / s <= room) ?? steps[steps.length - 1]
}

function useScale(data: SectionData, start: number, end: number, width: number) {
  const columns = clamp(Math.round(width / 3), 60, 600)
  const samples = useMemo(() => sampleByDistance(data.ele, data.cumKm, start, end, columns), [data, start, end, columns])
  const km0 = data.cumKm[start]
  const span = data.cumKm[end] - km0 || 1
  const lift = Math.max(20, (samples.max - samples.min) * 0.08)
  const low = samples.min - lift
  const high = samples.max + lift
  const plot = SECTION_PROFILE_HEIGHT - TOP - BOTTOM
  return {
    samples,
    km0,
    span,
    low,
    high,
    x: (idx: number) => ((data.cumKm[Math.round(idx)] - km0) / span) * width,
    xCol: (col: number) => (col / (samples.values.length - 1)) * width,
    y: (v: number) => TOP + (1 - (v - low) / (high - low || 1)) * plot,
    idxAt: (x: number) => Math.round(posAtDistance(data.cumKm, start, end, km0 + clamp(x / width, 0, 1) * span)),
    idxAtKm: (km: number) => Math.round(posAtDistance(data.cumKm, start, end, km)),
  }
}

type Scale = ReturnType<typeof useScale>

// The filled line between two columns, as an SVG path closed down to the axis.
function areaPath(scale: Scale, from: number, to: number): string {
  const { values } = scale.samples
  const base = SECTION_PROFILE_HEIGHT - BOTTOM
  let d = ''
  let open = false
  for (let i = from; i <= to; i++) {
    if (!Number.isFinite(values[i])) {
      if (open) d += `L${scale.xCol(i - 1).toFixed(1)} ${base}Z`
      open = false
      continue
    }
    const x = scale.xCol(i).toFixed(1)
    const y = scale.y(values[i]).toFixed(1)
    d += open ? `L${x} ${y}` : `M${x} ${base}L${x} ${y}`
    open = true
  }
  if (open) d += `L${scale.xCol(to).toFixed(1)} ${base}Z`
  return d
}

function linePath(scale: Scale, from: number, to: number): string {
  const { values } = scale.samples
  let d = ''
  let open = false
  for (let i = from; i <= to; i++) {
    if (!Number.isFinite(values[i])) {
      open = false
      continue
    }
    d += `${open ? 'L' : 'M'}${scale.xCol(i).toFixed(1)} ${scale.y(values[i]).toFixed(1)}`
    open = true
  }
  return d
}

// Column range covering whole-track indices, for drawing.
function colsOf(scale: Scale, startIdx: number, endIdx: number): [number, number] {
  const { positions } = scale.samples
  const n = positions.length
  let a = 0
  while (a < n - 1 && positions[a + 1] <= startIdx) a++
  let b = n - 1
  while (b > 0 && positions[b - 1] >= endIdx) b--
  return [a, Math.max(a, b)]
}

function SectionBand({ section, index, scale, data, name, onOpen, open }: { section: TrackSection; index: number; scale: Scale; data: SectionData; name: string; onOpen: () => void; open: boolean }) {
  const range = useAppStore((s) => s.range)
  const clipped = clipToRange(section.startIdx, section.endIdx, range)
  if (!clipped) return null
  const [a, b] = colsOf(scale, clipped[0], clipped[1])
  const x0 = scale.x(clipped[0])
  const x1 = scale.x(clipped[1])
  const grade = section.style === 'grade'
  return (
    <g className={open ? 'section-band open' : 'section-band'} data-index={index}>
      {grade ? (
        Array.from({ length: Math.max(0, b - a) }, (_, k) => {
          const i = a + k
          const g = data.grade[Math.round(scale.samples.positions[i])] ?? 0
          return <path key={i} d={areaPath(scale, i, i + 1)} fill={gradeColor(g)} opacity={0.45} />
        })
      ) : (
        <path d={areaPath(scale, a, b)} fill={section.color} opacity={0.35} />
      )}
      <path d={linePath(scale, a, b)} fill="none" stroke={grade ? gradeColor(9) : section.color} strokeWidth={2.5} strokeLinejoin="round" />
      <foreignObject x={x0} y={2} width={Math.max(0, x1 - x0)} height={TOP - 6}>
        <button type="button" className="section-band-name" style={{ borderColor: grade ? gradeColor(9) : section.color }} onClick={onOpen} title={name}>
          {name}
        </button>
      </foreignObject>
    </g>
  )
}

export default function SectionProfile() {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const { width } = useElementSize(ref)
  const data = useSectionData()
  const range = useAppStore((s) => s.range)
  const sections = useAppStore((s) => s.sections)
  const units = useAppStore((s) => s.statsContent.units)
  const updateSection = useAppStore((s) => s.updateSection)
  const head = useAnimationHead()
  const names = useSummitNames((s) => s.byKey)
  const draft = useSectionsUi((s) => s.draft)
  const openId = useSectionsUi((s) => s.openId)
  const { setDraft, setHover, setOpenId } = useSectionsUi.getState()
  const [drag, setDrag] = useState<Drag | null>(null)
  const [live, setLive] = useState<Range | null>(null)
  const [focusEnd, setFocusEnd] = useState<'start' | 'end'>('end')

  const start = range.start
  const end = range.end
  const ready = data && data.hasElevation && end > start && width > 40
  const scale = useScale(data ?? EMPTY_DATA, ready ? start : 0, ready ? end : 1, Math.max(1, width))

  if (!data || !data.hasElevation) {
    return (
      <div className="section-profile empty" ref={ref}>
        <p>{t('sections.profile.noElevation')}</p>
      </div>
    )
  }

  const openSection = sections.find((s) => s.id === openId) ?? null
  // What the handles hold: a range being dragged, the open section, or the draft.
  const editing: Range | null = live ?? (openSection ? clipRange(openSection, range) : draft)
  const snaps = ready
    ? [...data.climbs.flatMap((c) => [c.startIdx, c.endIdx]), ...sections.flatMap((s) => [s.startIdx, s.endIdx])].filter((i) => i >= start && i <= end)
    : []
  const snap = (idx: number) => {
    const x = scale.x(idx)
    let best = idx
    let bestPx = SNAP_PX
    for (const s of snaps) {
      const d = Math.abs(scale.x(s) - x)
      if (d < bestPx) {
        bestPx = d
        best = s
      }
    }
    return best
  }
  const localX = (e: PointerEvent) => e.clientX - (ref.current?.getBoundingClientRect().left ?? 0)

  function setEditing(next: Range) {
    setLive(next)
    setDraft(next)
  }

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if (!ready || e.button !== 0) return
    const x = localX(e)
    const handle = (e.target as Element).closest('[data-handle]')?.getAttribute('data-handle') as 'start' | 'end' | null
    const at = snap(scale.idxAt(x))
    if (handle && editing) {
      const fixed = handle === 'start' ? editing.endIdx : editing.startIdx
      const [lo, hi] = dayBounds(fixed, data!.breaks, start, end)
      setDrag({ mode: handle, fixed, downX: x, moved: true, lo, hi })
      setFocusEnd(handle)
    } else {
      const [lo, hi] = dayBounds(at, data!.breaks, start, end)
      setDrag({ mode: 'new', fixed: at, downX: x, moved: false, lo, hi })
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    if (!ready) return
    const x = localX(e)
    if (!drag) {
      const idx = scale.idxAt(x)
      const climb = data!.climbs.find((c) => idx >= c.startIdx && idx <= c.endIdx && !sections.some((s) => s.startIdx === c.startIdx && s.endIdx === c.endIdx))
      setHover(climb ? { startIdx: climb.startIdx, endIdx: climb.endIdx } : null)
      return
    }
    if (!drag.moved && Math.abs(x - drag.downX) < TAP_PX) return
    const idx = clamp(snap(scale.idxAt(x)), drag.lo, drag.hi)
    if (drag.mode === 'new' && !drag.moved) setOpenId(null)
    setDrag({ ...drag, moved: true })
    const a = Math.min(drag.fixed, idx)
    const b = Math.max(drag.fixed, idx)
    if (b > a) setEditing({ startIdx: a, endIdx: b })
  }

  function onPointerUp(e: PointerEvent<SVGSVGElement>) {
    if (!drag) return
    e.currentTarget.releasePointerCapture(e.pointerId)
    const x = localX(e)
    if (!drag.moved) {
      // A tap: open the section under it, or take the climb under it as the range.
      const idx = scale.idxAt(x)
      const hit = sections.find((s) => idx >= s.startIdx && idx <= s.endIdx)
      const climb = data!.climbs.find((c) => idx >= c.startIdx && idx <= c.endIdx)
      if (hit) {
        setOpenId(hit.id)
        setDraft(null)
      } else if (climb) {
        setOpenId(null)
        setDraft({ startIdx: climb.startIdx, endIdx: climb.endIdx })
      } else {
        setOpenId(null)
        setDraft(null)
      }
    } else if (live && openSection && drag.mode !== 'new') {
      const moved = live.startIdx === drag.fixed ? live.endIdx : live.startIdx
      // The end that stayed put keeps its own index: the handles show the section clipped to the trimmed range,
      // and writing that back would cut off the hidden part. Dragged past it, the visible end is the new other end.
      const crossed = drag.mode === 'start' ? moved > drag.fixed : moved < drag.fixed
      const other = crossed ? drag.fixed : drag.mode === 'start' ? openSection.endIdx : openSection.startIdx
      const [a, b] = clipToBreaks(Math.min(other, moved), Math.max(other, moved), data!.breaks)
      if (b > a) updateSection(openSection.id, { startIdx: a, endIdx: b })
      setDraft(null)
    }
    setDrag(null)
    setLive(null)
  }

  function moveHandle(which: 'start' | 'end', idx: number) {
    if (!editing) return
    const fixed = which === 'start' ? editing.endIdx : editing.startIdx
    const [lo, hi] = dayBounds(fixed, data!.breaks, start, end)
    const at = clamp(idx, lo, hi)
    const moved = which === 'start' ? Math.min(at, fixed - 1) : Math.max(at, fixed + 1)
    // Never past the day's ends: the section would cross a night.
    if (moved < lo || moved > hi) return
    // As with dragging: the end that stays put keeps its own index, even where the trimmed range hides it.
    const other = openSection ? (which === 'start' ? openSection.endIdx : openSection.startIdx) : fixed
    const next = which === 'start' ? { startIdx: moved, endIdx: other } : { startIdx: other, endIdx: moved }
    if (openSection) updateSection(openSection.id, next)
    else setDraft(next)
  }

  function onHandleKey(which: 'start' | 'end', e: KeyboardEvent) {
    if (!editing) return
    const idx = which === 'start' ? editing.startIdx : editing.endIdx
    const step = e.shiftKey ? 1 : 0.1
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') moveHandle(which, scale.idxAtKm(data!.cumKm[idx] - step))
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') moveHandle(which, scale.idxAtKm(data!.cumKm[idx] + step))
    else if (e.key === 'Enter' && !openSection) add()
    else if (e.key === 'Escape') {
      setDraft(null)
      setOpenId(null)
    } else return
    e.preventDefault()
  }

  function add() {
    if (!editing || openSection) return
    const id = addSectionFrom(data!, editing.startIdx, editing.endIdx)
    if (id != null) {
      setDraft(null)
      setOpenId(id)
    }
  }

  const formatKm = (km: number) => formatNumber(distanceIn(km, units), 1)
  const stats = editing ? statsOf(data, editing.startIdx, editing.endIdx) : null
  const full = sections.length >= MAX_SECTIONS
  const xs = editing && ready ? [scale.x(editing.startIdx), scale.x(editing.endIdx)] : null
  const kmStep = ready ? niceStep(scale.span, width / 80, KM_STEPS) : 1
  const hStep = ready ? niceStep(scale.high - scale.low, 3, HEIGHT_STEPS) : 100
  const nameOf = (s: TrackSection, i: number) => {
    const key = topKey(data, s.startIdx, s.endIdx)
    const guess = osmGuess(s, key ? (names[key] ?? null) : null)
    return guess?.name ?? sectionName(s, i, sectionStatsOf(data, s), data.cumKm[s.startIdx], units)
  }
  const readout = editing && stats
    ? [`${distanceUnit(units)} ${formatKm(data.cumKm[editing.startIdx])}–${formatKm(data.cumKm[editing.endIdx])}`, formatDistance(stats.lengthKm, units, 1), stats.gainM > 0 ? formatGain(stats.gainM, units) : formatHeight(stats.gainM, units), formatGrade(stats.avgGrade)].join(' · ')
    : null
  // Centred over the range, kept on the strip by CSS, which knows the readout's own width.
  const readoutPlace = { '--centre': `${xs ? (xs[0] + xs[1]) / 2 : 0}px`, '--room': `${width - ZOOM_ROOM}px` } as CSSProperties

  return (
    <div className="section-profile" ref={ref} onPointerLeave={() => !drag && setHover(null)}>
      {ready && (
        <svg
          width={width}
          height={SECTION_PROFILE_HEIGHT}
          className={drag ? 'dragging' : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            setDrag(null)
            setLive(null)
          }}
          role="group"
          aria-label={t('sections.profile.label')}
        >
          {gridHeights(scale.low, scale.high, hStep).map((v) => (
            <g key={v} className="section-grid">
              <line x1={0} x2={width} y1={scale.y(v)} y2={scale.y(v)} />
              <text x={width - 4} y={scale.y(v) - 3} textAnchor="end">
                {formatHeight(v, units)}
              </text>
            </g>
          ))}
          {data.climbs
            .filter((c) => c.endIdx > start && c.startIdx < end && !sections.some((s) => s.startIdx === c.startIdx && s.endIdx === c.endIdx))
            .map((c) => {
              const a = scale.x(Math.max(c.startIdx, start))
              const b = scale.x(Math.min(c.endIdx, end))
              return (
                <g key={c.startIdx} className="section-climb">
                  <rect x={a} y={TOP} width={Math.max(1, b - a)} height={SECTION_PROFILE_HEIGHT - TOP - BOTTOM} />
                  {c.category && b - a > 18 && (
                    <text x={(a + b) / 2} y={TOP - 6} textAnchor="middle">
                      {categoryLabel(c.category)}
                    </text>
                  )}
                </g>
              )
            })}
          <path className="section-profile-fill" d={areaPath(scale, 0, scale.samples.values.length - 1)} />
          <path className="section-profile-line" d={linePath(scale, 0, scale.samples.values.length - 1)} />
          {sections.map((s, i) => (
            <SectionBand key={s.id} section={s} index={i} scale={scale} data={data} name={nameOf(s, i)} open={s.id === openId} onOpen={() => setOpenId(s.id)} />
          ))}
          {data.breaks
            .filter((b) => b > start && b < end)
            .map((b) => (
              <g key={b} className="section-break">
                <line x1={scale.x(b)} x2={scale.x(b)} y1={TOP - 8} y2={SECTION_PROFILE_HEIGHT - BOTTOM} />
                <text x={scale.x(b) + 4} y={SECTION_PROFILE_HEIGHT - BOTTOM - 4}>
                  {t('sections.profile.dayBreak')}
                </text>
              </g>
            ))}
          {kmTicks(scale.km0, scale.span, kmStep).map((km) => {
            const x = ((km - scale.km0) / scale.span) * width
            return (
              <g key={km} className="section-km">
                <line x1={x} x2={x} y1={SECTION_PROFILE_HEIGHT - BOTTOM} y2={SECTION_PROFILE_HEIGHT - BOTTOM + 4} />
                <text x={clamp(x, 14, width - 14)} y={SECTION_PROFILE_HEIGHT - 4} textAnchor="middle">
                  {formatKm(km)}
                </text>
              </g>
            )
          })}
          {head != null && head > start && head < end && <line className="section-head" x1={scale.x(head)} x2={scale.x(head)} y1={0} y2={SECTION_PROFILE_HEIGHT - BOTTOM} />}
          {xs && editing && (
            <g className="section-selection">
              <rect x={xs[0]} y={TOP - 4} width={Math.max(1, xs[1] - xs[0])} height={SECTION_PROFILE_HEIGHT - TOP - BOTTOM + 4} />
              {(['start', 'end'] as const).map((which, k) => (
                <g
                  key={which}
                  data-handle={which}
                  className="section-handle"
                  transform={`translate(${xs[k]} 0)`}
                  tabIndex={0}
                  role="slider"
                  aria-label={t(which === 'start' ? 'sections.profile.start' : 'sections.profile.end')}
                  aria-valuemin={Number(scale.km0.toFixed(1))}
                  aria-valuemax={Number((scale.km0 + scale.span).toFixed(1))}
                  aria-valuenow={Number(data.cumKm[which === 'start' ? editing.startIdx : editing.endIdx].toFixed(1))}
                  aria-valuetext={`${distanceUnit(units)} ${formatKm(data.cumKm[which === 'start' ? editing.startIdx : editing.endIdx])}`}
                  onKeyDown={(e) => onHandleKey(which, e)}
                  onFocus={() => setFocusEnd(which)}
                >
                  <rect className="section-handle-hit" x={-22} y={0} width={44} height={SECTION_PROFILE_HEIGHT - BOTTOM} />
                  <line x1={0} x2={0} y1={TOP - 4} y2={SECTION_PROFILE_HEIGHT - BOTTOM} />
                  <rect className={focusEnd === which ? 'section-grip focused' : 'section-grip'} x={-6} y={TOP + 14} width={12} height={30} rx={2} />
                </g>
              ))}
            </g>
          )}
        </svg>
      )}
      <span className="section-profile-range">{ready ? `${formatHeight(scale.samples.min, units)} – ${formatHeight(scale.samples.max, units)}` : ''}</span>
      {readout && xs && (
        <div className="section-readout" style={readoutPlace}>
          <span>{readout}</span>
          {!openSection && (
            <button type="button" className="section-readout-add" onClick={add} disabled={full} title={full ? t('sections.full', { max: MAX_SECTIONS }) : undefined}>
              {t('sections.add')}
            </button>
          )}
        </div>
      )}
      {!editing && ready && <span className="section-profile-hint">{t('sections.profile.hint')}</span>}
    </div>
  )
}

const EMPTY_DATA: SectionData = {
  points: [],
  ele: new Float32Array(2),
  grade: new Float32Array(2),
  cumKm: Float64Array.from([0, 1]),
  breaks: [],
  hasElevation: false,
  climbs: [],
}

function clipRange(section: TrackSection, range: { start: number; end: number }): Range | null {
  const c = clipToRange(section.startIdx, section.endIdx, range)
  return c ? { startIdx: c[0], endIdx: c[1] } : null
}


function kmTicks(km0: number, span: number, step: number): number[] {
  const out: number[] = []
  for (let km = Math.ceil(km0 / step) * step; km <= km0 + span + 1e-9; km += step) out.push(Number(km.toFixed(3)))
  return out
}

function gridHeights(low: number, high: number, step: number): number[] {
  const out: number[] = []
  for (let v = Math.ceil(low / step) * step; v < high; v += step) out.push(v)
  return out
}
