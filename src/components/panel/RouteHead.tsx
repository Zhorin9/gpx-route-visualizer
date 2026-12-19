import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Contours } from './Focus'
import useGpxImport, { GPX_ACCEPT } from '../../hooks/useGpxImport'
import { useRangeStats } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { selectRouteDays, selectTrack } from '../../store/derived'
import { formatDistance, formatGain } from '../../core/units'
import { fitMercator, projectWithFit } from '../../utils/gpx'
import type { GpxPoint } from '../../types'

const W = 304
const H = 104
const PAD = 14
// Enough points for the shape at this size; a long file has tens of thousands.
const MAX_POINTS = 360

function pathOf(flat: Float64Array, from: number, to: number, step: number) {
  let d = ''
  for (let i = from; i <= to; i += step) d += `${d ? 'L' : 'M'}${flat[i * 2].toFixed(1)} ${flat[i * 2 + 1].toFixed(1)}`
  return d + `L${flat[to * 2].toFixed(1)} ${flat[to * 2 + 1].toFixed(1)}`
}

// The route itself at the top of Trasa, as the specimen heads Teksty: the line from the file in its own colour
// (each day in its own), start and finish marked, on map paper. The file is changed from its corner.
function RouteSpecimen({ points, onPlan }: { points: GpxPoint[]; onPlan?: () => void }) {
  const { t } = useTranslation()
  const color = useAppStore((s) => s.routeStyle.color)
  const dashed = useAppStore((s) => s.routeStyle.dashed)
  const days = useAppStore(selectRouteDays)
  const { importFiles } = useGpxImport()
  const input = useRef<HTMLInputElement>(null)
  const flat = projectWithFit(points, fitMercator(points, W, H, PAD))
  const last = points.length - 1
  const step = Math.max(1, Math.ceil(points.length / MAX_POINTS))
  const parts = days.length > 1 ? days.filter((d) => d.visible).map((d) => ({ key: d.id, d: pathOf(flat, d.startIdx, d.endIdx, step), color: d.color, dashed: d.dashed })) : [{ key: 0, d: pathOf(flat, 0, last, step), color, dashed }]
  return (
    <div className="route-specimen">
      <Contours />
      <svg className="route-specimen-line" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {parts.map((p) => (
          <g key={p.key}>
            <path className="route-specimen-under" d={p.d} />
            <path d={p.d} stroke={p.color} strokeDasharray={p.dashed ? '7 6' : undefined} />
          </g>
        ))}
        <circle className="route-specimen-start" cx={flat[0]} cy={flat[1]} r={4} />
        <circle className="route-specimen-end" cx={flat[last * 2]} cy={flat[last * 2 + 1]} r={4} />
      </svg>
      <span className="route-specimen-file">
        {days.length > 1 ? t('routeHead.days', { count: days.length }) : t('routeHead.file')}
        {' · '}
        <button type="button" className="link-btn" onClick={() => input.current?.click()}>
          {t('routeHead.change')}
        </button>
      </span>
      {onPlan && (
        <button type="button" className="link-btn route-specimen-plan" onClick={onPlan}>
          {t('routeTab.planTrip')}
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept={GPX_ACCEPT}
        hidden
        onChange={(e) => {
          importFiles(e.target.files)
          e.target.value = ''
        }}
      />
    </div>
  )
}

// `onPlan`: opens the trip planner, where the project has one.
export default function RouteHead({ onPlan }: { onPlan?: () => void }) {
  const { t } = useTranslation()
  const track = useAppStore(selectTrack)
  const units = useAppStore((s) => s.statsContent.units)
  const gpxError = useAppStore((s) => s.gpxError)
  const stats = useRangeStats()
  if (!track) return null
  const figures = [stats && formatDistance(stats.distanceKm, units, 1), stats && stats.elevationGainM > 0 && `↑ ${formatGain(stats.elevationGainM, units, 1)}`].filter(Boolean).join(' · ')
  return (
    <div className="route-head">
      <RouteSpecimen points={track.points} onPlan={onPlan} />
      <div className="route-head-line">
        <strong className="route-head-name">{track.name || t('routeTab.unnamedRoute')}</strong>
        <span className="route-head-figures">{figures}</span>
      </div>
      {gpxError && (
        <p className="error" role="alert">
          {gpxError}
        </p>
      )}
    </div>
  )
}
