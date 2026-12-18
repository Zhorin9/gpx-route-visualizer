import { describe, expect, it } from 'vitest'
import { applyTransform } from '../../utils/geometry'
import { invertTransform, routeHitAt } from './hit'

// A straight route along y = 100, from x = 0 to x = 900, one point every 100 px.
const projected = new Float64Array(20)
for (let i = 0; i < 10; i++) {
  projected[i * 2] = i * 100
  projected[i * 2 + 1] = 100
}
const identity = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }
const all = { start: 0, end: 9 }

describe('routeHitAt', () => {
  it('finds the route within the radius', () => {
    const hit = routeHitAt({ x: 250, y: 115 }, projected, identity, all, 24)
    expect(hit?.pos).toBeCloseTo(2.5)
    expect(hit?.x).toBeCloseTo(250)
    expect(hit?.y).toBeCloseTo(100)
  })

  it('misses a point farther than the radius', () => {
    expect(routeHitAt({ x: 250, y: 130 }, projected, identity, all, 24)).toBeNull()
  })

  it('stays inside the visible range', () => {
    expect(routeHitAt({ x: 150, y: 100 }, projected, identity, { start: 4, end: 9 }, 24)).toBeNull()
    expect(routeHitAt({ x: 450, y: 100 }, projected, identity, { start: 4, end: 9 }, 24)?.pos).toBeCloseTo(4.5)
  })

  it('works through the route transform and measures the radius on the stage', () => {
    const t = { x: 40, y: -20, scaleX: 2, scaleY: 2, rotation: 30 }
    const on = applyTransform({ x: 300, y: 100 }, t)
    expect(routeHitAt({ x: on.x + 10, y: on.y }, projected, t, all, 24)?.pos).toBeCloseTo(3, 1)
    // 20 stage px off the line is 10 route px: still a miss at radius 12.
    const off = applyTransform({ x: 300, y: 110 }, t)
    expect(routeHitAt(off, projected, t, all, 12)).toBeNull()
  })

  it('inverts the transform', () => {
    const t = { x: 12, y: 7, scaleX: 1.5, scaleY: 0.5, rotation: -70 }
    const p = invertTransform(applyTransform({ x: 33, y: -8 }, t), t)
    expect(p.x).toBeCloseTo(33)
    expect(p.y).toBeCloseTo(-8)
  })
})
