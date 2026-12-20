import { describe, expect, it } from 'vitest'
import { SUMMARY_FIGURES, figureParts, figureValue, seriesRoute, type FigureSource } from './series'
import { formatDuration, formatNumber } from './format'
import { formatDistance, formatGain, formatHeight, formatSpeed, type Units } from '../core/units'
import { percentile } from '../core/data/smoothing'
import type { GpxPoint, SummaryFigure } from '../types'

const points: GpxPoint[] = Array.from({ length: 41 }, (_, i) => ({ lat: 46 + i * 0.002, lon: 10, ele: 1000 + i * 12, time: Date.UTC(2026, 6, 14, 6, i) }))
const route = seriesRoute(points, [])!
const source = (units: Units): FigureSource => ({ route, units, movingMs: 8_220_000, durationMs: 9_900_000, gainM: 480, days: 3 })

// How the figures were written before they were split into parts.
function joined(figure: SummaryFigure, s: FigureSource): string {
  const { units } = s
  switch (figure) {
    case 'distance':
      return formatDistance(route.totalKm, units, 0)
    case 'moving':
      return formatDuration(s.movingMs!)
    case 'duration':
      return formatDuration(s.durationMs!)
    case 'gain':
      return formatGain(s.gainM!, units)
    case 'avgSpeed':
      return formatSpeed(route.totalKm / (s.movingMs! / 3_600_000), units)
    case 'highest':
      return formatHeight(percentile(route.ele, 100), units)
    case 'climb':
      return `${formatNumber(route.hardestClimb!.avgGrade, 1)}%`
    case 'days':
      return '3'
  }
}

describe('figure parts', () => {
  for (const units of ['metric', 'imperial'] as Units[]) {
    it(`joins back to the one-line figure in ${units}`, () => {
      for (const figure of SUMMARY_FIGURES) expect(figureValue(figure, source(units))).toBe(joined(figure, source(units)))
    })
  }

  it('keeps the unit apart from the number', () => {
    expect(figureParts('gain', source('metric'))).toEqual({ value: '+480', unit: 'm' })
    expect(figureParts('gain', source('imperial')).unit).toBe('ft')
    expect(figureParts('moving', source('metric'))).toEqual({ value: '2 h 17', unit: 'min' })
    expect(figureParts('climb', source('metric')).unit).toBe('%')
    expect(figureParts('days', source('metric'))).toEqual({ value: '3', unit: '' })
  })

  it('shows a dash for what the track has no data for, and days without a route', () => {
    const none = { ...source('metric'), route: null, movingMs: null }
    expect(figureParts('distance', none)).toEqual({ value: '—', unit: '' })
    expect(figureParts('moving', { ...source('metric'), movingMs: null })).toEqual({ value: '—', unit: '' })
    expect(figureParts('days', { ...none, days: 0 }).value).toBe('1')
  })
})
