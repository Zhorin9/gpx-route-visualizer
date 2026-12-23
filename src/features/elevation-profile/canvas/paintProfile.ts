import { sampleRuns } from '../model/profile'
import type { ProfileSettings } from '../../../core/model/profile'
import { sampledSource } from '../useProfile'
import type { ProfileChart } from './chart'
import { CHART_PAINTERS } from './chartPainters'

const STEEP = { fill: 'rgba(229, 115, 122, 0.22)', edge: 'rgba(229, 115, 122, 0.8)' }

function shadeSteepStretches(ctx: CanvasRenderingContext2D, chart: ProfileChart, settings: ProfileSettings) {
  const grade = sampledSource(chart.data, 'grade')
  const { area } = chart
  for (const [a, b] of sampleRuns(chart.count, (i) => grade[i] >= settings.steepGrade)) {
    const x0 = chart.x(a - 0.5)
    const x1 = chart.x(b + 0.5)
    ctx.fillStyle = STEEP.fill
    ctx.fillRect(x0, area.top, x1 - x0, area.height)
    ctx.strokeStyle = STEEP.edge
    ctx.lineWidth = 1.5
    ctx.setLineDash([5, 4])
    ctx.strokeRect(x0, area.top, x1 - x0, area.height)
    ctx.setLineDash([])
  }
}

export function paintProfile(ctx: CanvasRenderingContext2D, chart: ProfileChart, settings: ProfileSettings, colors: string | string[]) {
  const { area, climbCols } = chart
  ctx.save()
  ctx.beginPath()
  ctx.rect(area.left - 4, area.top - 4, area.width + 8, area.height + 4)
  ctx.clip()
  if (settings.steep) shadeSteepStretches(ctx, chart, settings)
  CHART_PAINTERS[settings.style]({
    ctx,
    values: chart.values,
    area,
    low: chart.low,
    high: chart.high,
    color: colors,
    fillOpacity: settings.fillOpacity,
    highlighted: (i) => climbCols.some(([a, b]) => i >= a && i <= b),
    highlight: settings.highlightClimbs && climbCols.length > 0,
  })
  ctx.restore()
}

const BAND_ALPHA = 0.35

// Each band filled under the line in its colour (or by gradient), its top traced.
export function paintBands(ctx: CanvasRenderingContext2D, chart: ProfileChart) {
  if (!chart.bands.length) return
  const { area, values } = chart
  const bottom = area.top + area.height
  const grade = chart.bands.some(({ band }) => band.colorAt) ? sampledSource(chart.data, 'grade') : null
  ctx.save()
  ctx.beginPath()
  ctx.rect(area.left - 4, area.top - 4, area.width + 8, area.height + 4)
  ctx.clip()
  for (const { band, cols } of chart.bands) {
    const a = Math.max(0, Math.floor(cols[0]))
    const b = Math.min(chart.count - 1, Math.ceil(cols[1]))
    if (b <= a) continue
    const colour = (i: number) => (band.colorAt && grade ? band.colorAt(grade[i] ?? 0) : band.color)
    ctx.globalAlpha = BAND_ALPHA
    for (let i = a; i < b; i++) {
      if (!Number.isFinite(values[i]) || !Number.isFinite(values[i + 1])) continue
      ctx.fillStyle = colour(i)
      ctx.beginPath()
      ctx.moveTo(chart.x(i), bottom)
      ctx.lineTo(chart.x(i), chart.y(values[i]))
      ctx.lineTo(chart.x(i + 1), chart.y(values[i + 1]))
      ctx.lineTo(chart.x(i + 1), bottom)
      ctx.closePath()
      ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.lineWidth = Math.max(2, chart.height * 0.02)
    ctx.lineCap = 'round'
    for (let i = a; i < b; i++) {
      if (!Number.isFinite(values[i]) || !Number.isFinite(values[i + 1])) continue
      ctx.strokeStyle = colour(i)
      ctx.beginPath()
      ctx.moveTo(chart.x(i), chart.y(values[i]))
      ctx.lineTo(chart.x(i + 1), chart.y(values[i + 1]))
      ctx.stroke()
    }
  }
  ctx.restore()
}
