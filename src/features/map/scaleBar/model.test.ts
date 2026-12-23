import { describe, expect, it } from 'vitest'
import { fitMercator } from '../../../utils/gpx'
import { metresPerPixel, roundDown125, scaleLength, scaleSpread } from './model'
import type { GpxPoint, RouteTransform } from '../../../types'

const at = (lat: number, lon: number): GpxPoint => ({ lat, lon, ele: 0, time: null })
const IDENTITY: RouteTransform = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }

// Haversine distance in metres.
function distance(a: GpxPoint, b: GpxPoint) {
  const R = 6371008.8
  const r = Math.PI / 180
  const dLat = (b.lat - a.lat) * r
  const dLon = (b.lon - a.lon) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

describe('roundDown125', () => {
  it('takes the nearest 1, 2 or 5 below', () => {
    const cases = [[1, 1], [1.99, 1], [2, 2], [4.9, 2], [5, 5], [9.99, 5], [10, 10], [730, 500], [0.34, 0.2], [0.07, 0.05]]
    for (const [max, out] of cases) expect(roundDown125(max), String(max)).toBeCloseTo(out, 9)
  })

  it('gives nothing for no length', () => {
    expect(roundDown125(0)).toBe(0)
    expect(roundDown125(NaN)).toBe(0)
  })
})

describe('scaleLength', () => {
  it('fills half to all of the frame', () => {
    for (let mPerPx = 0.3; mPerPx < 500; mPerPx *= 1.37) {
      const l = scaleLength(300, mPerPx, 'metric')!
      expect(l.pixels).toBeLessThanOrEqual(300 + 1e-6)
      expect(l.pixels).toBeGreaterThanOrEqual(300 / 2.5 - 1e-6)
    }
  })

  it('shows metres below a kilometre', () => {
    expect(scaleLength(300, 2, 'metric')).toMatchObject({ value: 500, unit: 'm' })
    expect(scaleLength(300, 4, 'metric')).toMatchObject({ value: 1, unit: 'km' })
    expect(scaleLength(300, 20, 'metric')).toMatchObject({ value: 5, unit: 'km' })
  })

  it('shows miles down to a tenth, then feet', () => {
    expect(scaleLength(300, 4, 'imperial')).toMatchObject({ value: 0.5, unit: 'mi' })
    // 300 m = 0.19 mi; 150 m = 492 ft.
    expect(scaleLength(300, 1, 'imperial')).toMatchObject({ value: 0.1, unit: 'mi' })
    expect(scaleLength(300, 0.5, 'imperial')).toMatchObject({ value: 200, unit: 'ft' })
  })
})

describe('metresPerPixel', () => {
  it('measures what the route covers on the frame', () => {
    const a = at(49.57, 19.53)
    const b = at(49.62, 19.6)
    const fit = fitMercator([a, b], 1080, 1350)
    const mPerPx = metresPerPixel(fit, IDENTITY, { x: 540, y: 675 })
    // The fitted box: the larger of the two spans fills the frame minus the padding.
    const metres = distance(a, b)
    expect(mPerPx).toBeGreaterThan(0)
    // Within the route's own size on the frame: hundreds of metres to a few km per 100 px.
    expect(metres / mPerPx).toBeGreaterThan(400)
    expect(metres / mPerPx).toBeLessThan(1600)
  })

  it('halves when the route is drawn twice as large, and ignores rotation', () => {
    const fit = fitMercator([at(49.57, 19.53), at(49.62, 19.6)], 1080, 1350)
    const base = metresPerPixel(fit, IDENTITY, { x: 540, y: 675 })
    // The same place on the ground in each case.
    expect(metresPerPixel(fit, { ...IDENTITY, scaleX: 2, scaleY: 2 }, { x: 1080, y: 1350 })).toBeCloseTo(base / 2, 6)
    const origin = metresPerPixel(fit, IDENTITY, { x: 0, y: 0 })
    expect(metresPerPixel(fit, { ...IDENTITY, rotation: 90 }, { x: 0, y: 0 })).toBeCloseTo(origin, 6)
  })

  it('notices a large area', () => {
    const small = fitMercator([at(49.57, 19.53), at(49.62, 19.6)], 1080, 1350)
    const large = fitMercator([at(36, -9), at(70, 30)], 1080, 1350)
    expect(scaleSpread(small, IDENTITY, 540, 1350)).toBeLessThan(0.1)
    expect(scaleSpread(large, IDENTITY, 540, 1350)).toBeGreaterThan(0.1)
  })
})
