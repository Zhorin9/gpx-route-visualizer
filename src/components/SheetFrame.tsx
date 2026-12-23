import { useTranslation } from 'react-i18next'
import { FORMATS } from '../core/formats/registry'
import { useAppStore } from '../store/useAppStore'
import { useAppliedTemplate } from '../store/selectors'
import { templateName } from '../utils/templates'
import { useProfileData } from '../features/elevation-profile/useProfile'
import { useAnimationHead } from '../features/animation/hooks'
import { sheetTool } from './sheetTool'
import './Sheet.css'

// The strip is drawn at this many columns, whatever its width on screen.
const STRIP_COLUMNS = 240
// The work area as a map sheet: a cartouche naming the sheet, a north arrow and the route's elevation along the bottom edge. Decoration only: it
// never takes clicks and never reaches the export.
export default function SheetFrame({ strip }: { strip: boolean }) {
  const { t } = useTranslation()
  const aspectKey = useAppStore((s) => s.aspectKey)
  const template = useAppliedTemplate()
  const { w, h } = FORMATS[aspectKey]
  const tool = sheetTool.useActive()
  const Tool = sheetTool.Component

  return (
    <>
      <div className="sheet-frame" aria-hidden="true">
        <span className="sheet-cartouche">
          {t('sheet.cartouche', { format: aspectKey, size: `${w}×${h}` })}
          {template && <> · {templateName(template)}</>}
        </span>
        <svg className="sheet-north" width="22" height="34" viewBox="0 0 22 34">
          <path d="M11 2 L18 22 L11 18 L4 22 Z" className="sheet-north-arrow" />
          <text x="11" y="33" textAnchor="middle">
            N
          </text>
        </svg>
        {strip && !tool && <ElevationStrip />}
      </div>
      {strip && tool && (
        <div className="sheet-tool" style={{ height: sheetTool.height }}>
          <Tool />
        </div>
      )}
    </>
  )
}

function ElevationStrip() {
  const data = useProfileData(STRIP_COLUMNS)
  const head = useAnimationHead()
  if (!data) return null
  const { values, positions, min, max } = data.samples
  if (!(max > min)) return null
  const n = values.length
  const y = (v: number) => 4 + (1 - (v - min) / (max - min)) * 36
  let line = ''
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(values[i])) continue
    line += `${line && Number.isFinite(values[i - 1]) ? 'L' : 'M'}${((i / (n - 1)) * 1000).toFixed(1)} ${y(values[i]).toFixed(1)}`
  }
  if (!line) return null
  // Where the animation is, as a share of the strip.
  let at: number | null = null
  if (head !== null && n > 1) {
    const first = positions[0]
    const last = positions[n - 1]
    if (last > first) at = Math.min(1, Math.max(0, (head - first) / (last - first)))
  }

  return (
    <div className="sheet-strip">
      <svg width="100%" height="100%" viewBox="0 0 1000 44" preserveAspectRatio="none">
        <path d={`${line}L1000 44L0 44Z`} className="sheet-strip-fill" />
        <path d={line} className="sheet-strip-line" vectorEffect="non-scaling-stroke" />
      </svg>
      {at !== null && <span className="sheet-strip-head" style={{ left: `${at * 100}%` }} />}
      <span className="sheet-strip-label">
        {Math.round(min)}–{Math.round(max)} m
      </span>
    </div>
  )
}
