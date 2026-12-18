import { describe, expect, it } from 'vitest'
import { formatClockOffset, hasTrackTimes, nearestTimeIndex, photoTime, trackTimeAt } from './photoClock'
import { matchGeo, slidePlace, newSlide } from './series'
import { nearestIndex } from './gpx'
import type { GpxPoint, Photo } from '../types'

const H = 3_600_000
const start = Date.UTC(2026, 4, 3, 8, 0)
// A ride in Georgia, a point a minute for four hours.
const points: GpxPoint[] = Array.from({ length: 241 }, (_, i) => ({ lat: 42 + i * 0.001, lon: 44, ele: 800, time: start + i * 60_000 }))
// The camera, set to Polish time, wrote 2 h 58 min less than the track's clock.
const geo = { camera: 'FUJIFILM X-T30', time: start + 90 * 60_000 - (2 * H + 58 * 60_000) }

describe('camera clock', () => {
  it('misses a photo three hours off the track without an offset, and finds it with one', () => {
    expect(matchGeo(points, geo)).toBeNull()
    const clocks = { 'FUJIFILM X-T30': 2 * H + 58 * 60_000 }
    expect(photoTime(geo, clocks)).toBe(start + 90 * 60_000)
    expect(matchGeo(points, geo, clocks)).toEqual({ index: 90, source: 'time' })
    // Another camera's offset changes nothing for this one.
    expect(matchGeo(points, geo, { 'Apple iPhone 15': 3 * H })).toBeNull()
  })

  it('gives slides the new place once the clock is set: the cache keys on the offset', () => {
    const photo: Photo = { id: 1, name: '1.jpg', image: null as unknown as HTMLCanvasElement, thumb: '', geo }
    const slide = { ...newSlide('photos'), slots: { 0: { photoId: 1, zoom: 1, offsetX: 0, offsetY: 0 } } }
    const photos = new Map([[1, photo]])
    expect(slidePlace(slide, photos, points, {})).toBeNull()
    expect(slidePlace(slide, photos, points, { 'FUJIFILM X-T30': 2 * H + 58 * 60_000 })?.index).toBe(90)
    expect(slidePlace(slide, photos, points, { 'FUJIFILM X-T30': 2 * H + 48 * 60_000 })?.index).toBe(80)
    expect(slidePlace(slide, photos, points, {})).toBeNull()
  })

  it('finds the nearest moment as the walk along the track did, out of order too', () => {
    const shuffled: GpxPoint[] = [5, 1, 9, 3, 7].map((m) => ({ lat: 0, lon: 0, ele: 0, time: start + m * 60_000 }))
    for (const t of [0, 2.4, 2.6, 6, 8.9, 12].map((m) => start + m * 60_000)) {
      const linear = nearestIndex(shuffled, (p) => Math.abs(p.time! - t), 15 * 60_000)
      expect(nearestTimeIndex(shuffled, t, 15 * 60_000)).toBe(linear)
    }
    expect(nearestTimeIndex(shuffled, start + 40 * 60_000, 15 * 60_000)).toBeNull()
  })

  it('tells a planned route without times', () => {
    expect(hasTrackTimes(points)).toBe(true)
    expect(hasTrackTimes(points.map((p) => ({ ...p, time: null })))).toBe(false)
    expect(hasTrackTimes(null)).toBe(false)
  })

  it('reads the track time between two points', () => {
    expect(trackTimeAt(points, 10.5)).toBe(start + 10.5 * 60_000)
  })

  it('writes an offset to the minute', () => {
    expect(formatClockOffset(2 * H + 58 * 60_000)).toBe('+2 h 58 min')
    expect(formatClockOffset(-15 * 60_000)).toBe('−15 min')
    expect(formatClockOffset(-3 * H)).toBe('−3 h')
    expect(formatClockOffset(20_000)).toBe('0 min')
  })
})
