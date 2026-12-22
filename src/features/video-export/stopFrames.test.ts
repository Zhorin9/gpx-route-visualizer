import { describe, expect, it } from 'vitest'
import { photoMoments, showsPhoto, type PhotoStop } from '../animation/model/stops'
import { paletteTimes, thumbnailTimes } from './exportVideo'

const stop = (waypointId: number, at: number): PhotoStop => ({ waypointId, at, seconds: 2.2, brake: 0.15, release: 0.15 })

describe('frames of a film with stops', () => {
  it('keeps the evenly spread ones without stops', () => {
    expect(thumbnailTimes([], 9, 3)).toEqual([2.999, 5.999, 8.999])
    expect(paletteTimes([], 10)).toEqual([2, 4.5, 7, 9.5])
  })

  it('always shows a photo in the export window, in order of time', () => {
    for (let at = 0.5; at < 25; at += 0.3) {
      const stops = [stop(1, at)]
      const times = thumbnailTimes(stops, 30, 6)
      expect(times.some((t) => showsPhoto(stops, t))).toBe(true)
      expect(times).toEqual([...times].sort((a, b) => a - b))
    }
  })

  it('samples the colours of up to six photos, spread over the film', () => {
    const stops = Array.from({ length: 12 }, (_, i) => stop(i, i + 1))
    const [first, second] = photoMoments(stops)
    expect(paletteTimes(stops.slice(0, 2), 10).slice(4)).toEqual([first, first + 0.8, second, second + 0.8].map((t) => expect.closeTo(t)))
    expect(paletteTimes(stops, 40)).toHaveLength(16)
  })
})
