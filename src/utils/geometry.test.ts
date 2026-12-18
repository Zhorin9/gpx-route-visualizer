import { describe, expect, it } from 'vitest'
import { applyTransform, distanceAt, invertTransform, nearestPointNear, nearestPointOnPolyline } from './geometry'
import { schematicizeRoute } from './schematicRoute'

describe('nearestPointOnPolyline', () => {
  it('returns the projected point and its fractional index', () => {
    const hit = nearestPointOnPolyline([0, 0, 10, 0, 10, 10], 4, 3)
    expect(hit).toEqual({ x: 4, y: 0, pos: 0.4 })
  })

  it('respects the index window', () => {
    // (1, 1) is closest to the first segment, but only the second one is searched.
    const hit = nearestPointOnPolyline([0, 0, 10, 0, 10, 10], 1, 1, 1, 2)
    expect(hit?.x).toBe(10)
    expect(hit?.pos).toBeCloseTo(1.1)
  })
})

describe('schematicizeRoute', () => {
  it('produces only horizontal and vertical segments', () => {
    const zigzag = Array.from({ length: 50 }, (_, i) => [i * 10, Math.sin(i / 4) * 80]).flat()
    const out = schematicizeRoute(zigzag, { simplify: 40 })
    for (let i = 0; i + 3 < out.length; i += 2) {
      const horizontal = Math.abs(out[i + 1] - out[i + 3]) < 1e-9
      const vertical = Math.abs(out[i] - out[i + 2]) < 1e-9
      expect(horizontal || vertical).toBe(true)
    }
  })
})

// x from 0 to n-1 along y = 0, then back along y = gap.
function outAndBack(n: number, gap: number): number[] {
  const flat: number[] = []
  for (let i = 0; i < n; i++) flat.push(i, 0)
  for (let i = n - 1; i >= 0; i--) flat.push(i, gap)
  return flat
}

describe('nearestPointNear', () => {
  const whole = (flat: number[]) => ({ start: 0, end: flat.length / 2 - 1 })

  it('follows a straight route', () => {
    const flat = [0, 0, 100, 0, 200, 0]
    const hit = nearestPointNear(flat, 150, 5, 0, 20, whole(flat))
    expect(hit?.pos).toBeCloseTo(1.5)
    expect(hit?.y).toBe(0)
  })

  it('stays on its own strand of an out-and-back', () => {
    const flat = outAndBack(1000, 4)
    // The pointer sits nearer the way back (y = 4), but the dot is on the way out around x = 300.
    const hit = nearestPointNear(flat, 302, 3, 300, 20, whole(flat))
    expect(hit?.y).toBe(0)
    expect(hit?.pos).toBeCloseTo(302)
    // On the way back it stays there too.
    const back = nearestPointNear(flat, 302, 1, 1697, 20, whole(flat))
    expect(back?.y).toBe(4)
  })

  it('does not jump to the finish of a loop from its start', () => {
    // A square loop of 4 × 300 points, ending where it began.
    const flat: number[] = []
    const side = 300
    for (let i = 0; i < side; i++) flat.push(i, 0)
    for (let i = 0; i < side; i++) flat.push(side, i)
    for (let i = 0; i < side; i++) flat.push(side - i, side)
    for (let i = 0; i <= side; i++) flat.push(0, side - i)
    const hit = nearestPointNear(flat, 3, 0.5, 2, 20, whole(flat))
    expect(hit?.pos).toBeCloseTo(3)
  })

  it('widens the window when the pointer is far from what it found', () => {
    const flat = outAndBack(1000, 4)
    const hit = nearestPointNear(flat, 900, 0, 10, 20, whole(flat))
    expect(hit?.pos).toBeCloseTo(900)
  })

  it('keeps to the visible range', () => {
    const flat = [0, 0, 100, 0, 200, 0, 300, 0]
    const hit = nearestPointNear(flat, 290, 0, 1, 20, { start: 0.5, end: 2 })
    expect(hit?.pos).toBe(2)
  })
})

describe('distanceAt', () => {
  it('interpolates between points and clamps the ends', () => {
    const cum = [0, 1, 3]
    expect(distanceAt(cum, 1.5)).toBe(2)
    expect(distanceAt(cum, 2)).toBe(3)
    expect(distanceAt(cum, 5)).toBe(3)
    expect(distanceAt(cum, -1)).toBe(0)
  })
})

describe('invertTransform', () => {
  it('undoes applyTransform', () => {
    const t = { x: 40, y: -20, scaleX: 1.5, scaleY: 0.8, rotation: 33 }
    const back = invertTransform(applyTransform({ x: 12, y: 7 }, t), t)
    expect(back.x).toBeCloseTo(12)
    expect(back.y).toBeCloseTo(7)
  })
})
