import { describe, expect, it } from 'vitest'
import { seriesRoute } from '../../../utils/series'
import { splitIntoDays } from '../../../utils/gpx'
import type { GpxPoint, RoutePart } from '../../../types'
import { MAX_BANDS, MIN_SPAN_M, SAMPLES, sceneryBands } from './bands'

const hill = (t: number, top: number) => 200 + Math.sin(t * Math.PI) * top

function points(tops: number[], { perDay = 200, dated = true, flat = false } = {}): GpxPoint[] {
  return tops.flatMap((top, d) =>
    Array.from({ length: perDay }, (_, i) => ({
      lat: 50 + d * 0.1 + (i / perDay) * 0.1,
      lon: 20,
      ele: flat ? 0 : hill(i / (perDay - 1), top),
      time: dated ? new Date(2026, 5, 1 + d, 9, 0, i * 20).getTime() : null,
    })),
  )
}

const part = (startIdx: number, endIdx: number, extra: Partial<RoutePart> = {}): RoutePart => ({ id: startIdx, name: '', color: '#fff', visible: true, sourceKey: `${startIdx}`, startIdx, endIdx, ...extra }) as RoutePart

function bands(pts: GpxPoint[], parts: RoutePart[] = [], range = { start: 0, end: pts.length - 1 }) {
  return sceneryBands(seriesRoute(pts, []), parts, splitIntoDays(pts), range)
}

describe('sceneryBands', () => {
  it('draws one band per day of a single file, the first day farthest', () => {
    const data = bands(points([400, 900, 600]))!
    expect(data.bands).toHaveLength(3)
    expect(data.bands.every((b) => b.length === SAMPLES)).toBe(true)
    expect(data.single).toBe(false)
    expect(data.peak.band).toBe(1)
    expect(data.peak.at).toBeCloseTo(0.5, 1)
  })

  it('draws one band per file, leaving out a leg without ground heights', () => {
    const pts = points([400, 900, 600], { dated: false })
    const data = bands(pts, [part(0, 199), part(200, 399, { groundElevation: false }), part(400, 599)])!
    expect(data.bands).toHaveLength(2)
    expect(data.low + data.span).toBeLessThan(900)
  })

  it('puts the route of one day in front of its softer and softer echoes', () => {
    const data = bands(points([500]))!
    expect(data.single).toBe(true)
    expect(data.bands).toHaveLength(5)
    const tops = data.bands.map((b) => Math.max(...b))
    expect([...tops].sort((a, b) => a - b)).toEqual(tops)
    expect(tops[4]).toBeGreaterThan(690)
  })

  it('joins neighbouring days past the limit', () => {
    const data = bands(points(Array.from({ length: 12 }, (_, i) => 300 + i * 10)))!
    expect(data.bands).toHaveLength(MAX_BANDS)
    expect(data.days).toBe(12)
  })

  it('keeps to the chosen range', () => {
    const pts = points([400, 900, 600])
    expect(bands(pts, [], { start: 200, end: 599 })!.bands).toHaveLength(2)
    expect(bands(pts, [], { start: 0, end: 150 })!.single).toBe(true)
  })

  it('does not stretch a flat route into mountains', () => {
    expect(bands(points([12]))!.span).toBe(MIN_SPAN_M)
  })

  const day = (d: number, at: (i: number) => { ele: number; noEle?: true }) =>
    Array.from({ length: 200 }, (_, i) => ({ lat: 50 + d * 0.1 + (i / 200) * 0.1, lon: 20, time: null, ...at(i) }))
  const hill = (i: number) => ({ ele: 1440 + Math.sin((i / 199) * Math.PI) * 120 })
  const missing = { ele: 0, noEle: true as const }

  it('does not draw a missing height at sea level', () => {
    for (const other of [() => missing, () => ({ ele: 0 })]) {
      const data = bands([...day(0, hill), ...day(1, other)], [part(0, 199), part(200, 399)])!
      expect(data.low).toBeGreaterThan(1435)
      expect(data.span).toBeLessThan(130)
    }
    const gaps = bands(day(0, (i) => (i % 40 === 20 ? missing : hill(i))))!
    expect(gaps.low).toBeGreaterThan(1435)
  })

  it('keeps a true sea level', () => {
    const data = bands(day(0, (i) => ({ ele: i < 100 ? 0 : i - 100 })))!
    expect(data.low).toBeLessThan(1)
  })

  it('keeps the zeros of a flight out of the hills beside it', () => {
    const leg = (d: number, ele: (t: number) => number) =>
      Array.from({ length: 200 }, (_, i) => ({ lat: 50 + d * 0.1 + (i / 200) * 0.1, lon: 20, ele: ele(i / 199), time: null }))
    const ridge = (t: number) => 1440 + Math.sin(t * Math.PI) * 120
    const pts = [...leg(0, ridge), ...leg(1, () => 0), ...leg(2, ridge)]
    const data = bands(pts, [part(0, 199), part(200, 399, { groundElevation: false }), part(400, 599)])!
    expect(data.low).toBeGreaterThan(1435)
    expect(data.span).toBeLessThan(130)
  })

  it('draws nothing without a route, heights or ground', () => {
    expect(sceneryBands(null, [], [], { start: 0, end: 0 })).toBeNull()
    expect(bands(points([400], { flat: true }))).toBeNull()
    expect(bands(points([400]), [part(0, 199, { groundElevation: false })])).toBeNull()
  })
})
