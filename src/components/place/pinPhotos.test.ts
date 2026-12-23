import { describe, expect, it } from 'vitest'
import { planPins } from './pinPhotos'
import type { GpxPoint, Photo, Slide, Waypoint } from '../../types'

const H = 3_600_000
const start = Date.UTC(2026, 4, 3, 8, 0)
const points: GpxPoint[] = Array.from({ length: 121 }, (_, i) => ({ lat: 42 + i * 0.001, lon: 44, ele: 0, time: start + i * 60_000 }))
const photo = (id: number, geo?: Photo['geo']): Photo => ({ id, name: `${id}.jpg`, image: null as unknown as HTMLCanvasElement, thumb: '', geo })
const slides: Slide[] = [{ id: 'a', layoutKey: 'g1', slots: { 0: { photoId: 6, zoom: 1, offsetX: 0, offsetY: 0 } } }, { id: 'b', layoutKey: 'g1', slots: { 0: { photoId: 2, zoom: 1, offsetX: 0, offsetY: 0 } } }]

describe('planPins', () => {
  const photos = [
    photo(1, { camera: 'X-T30', time: start + 60 * 60_000 - 3 * H }),
    photo(2, { lat: 42.03, lon: 44 }),
    photo(3),
    photo(4, { time: start - 5 * H }),
    photo(5, { camera: 'X-T30', time: start + 10 * 60_000 }),
    photo(6, { time: start + 100 * 60_000 }),
  ]
  const placed = [{ id: 1, photoId: 5 } as Waypoint]

  it('pins what matches by time (clock set) and GPS, along the route, and says why the rest stay', () => {
    const plan = planPins(photos, placed, slides, points, { 'X-T30': 3 * H })
    expect(plan.pins).toEqual([
      { photoId: 2, trackPos: 30, pinnedBy: 'gps' },
      { photoId: 1, trackPos: 60, pinnedBy: 'time' },
      { photoId: 6, trackPos: 100, pinnedBy: 'time' },
    ])
    expect(plan.already).toBe(1)
    expect(plan.missed).toEqual({ noTime: 1, noTrackTimes: 0, offRoute: 1 })
    // Photo 6 is the map slide's background, photo 2 is on a slide of its own.
    expect([...plan.onSlides]).toEqual([2])
  })

  it('without the clock set the three hours off photo is off the route', () => {
    expect(planPins(photos, placed, slides, points, {}).pins.map((p) => p.photoId)).toEqual([2, 6])
  })

  it('on a route without times pins by GPS only and blames the route for the rest', () => {
    const planned = points.map((p) => ({ ...p, time: null }))
    const plan = planPins(photos, placed, slides, planned, {})
    expect(plan.pins.map((p) => p.photoId)).toEqual([2])
    expect(plan.missed).toEqual({ noTime: 1, noTrackTimes: 3, offRoute: 0 })
  })
})
