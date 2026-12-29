import { describe, expect, it } from 'vitest'
import type { GpxPoint, GpxTrack } from '../../types'
import { cardRoute } from './cardLook'

const whole = (track: GpxTrack) => cardRoute(track, 0, track.points.length - 1)

const track = (points: [number, number][]): GpxTrack => ({ name: null, points: points.map(([lat, lon]) => ({ lat, lon, ele: 0, time: null }) as GpxPoint) })
const numbers = (path: string) => path.match(/-?[\d.]+/g)!.map(Number)

describe('the route on the style cards', () => {
  it('fits a wide ride and a tall one whole, with room for the line', () => {
    for (const points of [[[54, 18], [54.02, 19], [54.01, 20]], [[50, 18], [52, 18.02], [54, 18.01]]] as [number, number][][]) {
      const { path, box } = whole(track(points))
      const [x0, y0, w, h] = numbers(box)
      const at = numbers(path)
      for (let i = 0; i < at.length; i += 2) {
        expect(at[i]).toBeGreaterThanOrEqual(x0 + 4)
        expect(at[i]).toBeLessThanOrEqual(x0 + w - 4)
        expect(at[i + 1]).toBeGreaterThanOrEqual(y0 + 4)
        expect(at[i + 1]).toBeLessThanOrEqual(y0 + h - 4)
      }
    }
  })

  it('draws few points of a long ride and a sample where there is no ride', () => {
    const long = track(Array.from({ length: 20_000 }, (_, i) => [54 + Math.sin(i / 900) / 9, 18 + i / 20_000]))
    expect(numbers(whole(long).path).length).toBeLessThan(1000)
    expect(cardRoute(null, 0, 0)).toEqual(whole(track([[54, 18]])))
  })

  it('leaves out what was trimmed off the ride', () => {
    const points: [number, number][] = [[50, 10], [54, 18], [54.02, 19], [54.01, 20], [60, 30]]
    expect(cardRoute(track(points), 1, 3)).toEqual(whole(track(points.slice(1, 4))))
  })
})
