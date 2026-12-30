import { describe, expect, it } from 'vitest'
import { LOOKS } from './looks'
import { RIDERS } from './looks/riders'
import { footing, headingOf, strideOf } from './scene/riding'

const ride = (points: [number, number][]) => Float32Array.from(points.flatMap(([x, z]) => [x, 0, z]))
const straight = (dx: number, dz: number) => ride(Array.from({ length: 41 }, (_, i) => [(dx * i) / 40, (dz * i) / 40]))

describe('who rides along the route', () => {
  it('looks the way it goes, up to both ends', () => {
    for (const progress of [0, 0.5, 1]) {
      expect(headingOf(straight(1, 0), progress)).toBeCloseTo(0)
      expect(headingOf(straight(0, -1), progress)).toBeCloseTo(Math.PI / 2)
    }
  })

  it('turns through a sharp bend little by little', () => {
    const bend = ride([...Array.from({ length: 50 }, (_, i): [number, number] => [i / 50, 0]), ...Array.from({ length: 51 }, (_, i): [number, number] => [1, i / 50])])
    let before = headingOf(bend, 0.3)
    for (let p = 0.3; p <= 0.7; p += 0.002) {
      const now = headingOf(bend, p)
      expect(Math.abs(now - before)).toBeLessThan(0.1)
      before = now
    }
    expect(before).toBeCloseTo(-Math.PI / 2)
  })

  it('stands with the slope, and on top of what is rough', () => {
    const slope = footing((x) => 0.2 + x * 0.3, [0.5, 0], 0, 0.03)
    expect(slope.height).toBeCloseTo(0.35)
    expect(slope.ahead).toBeCloseTo(0.3)
    expect(slope.aside).toBeCloseTo(0)
    expect(footing((x) => 0.2 + x * 0.3, [0.5, 0], Math.PI, 0.03).ahead).toBeCloseTo(-0.3)
    expect(footing((x) => (Math.round(x * 1000) % 2 ? 0.01 : 0), [0, 0], 0, 0.03).height).toBeGreaterThan(0.005)
  })

  it('keeps wheels slow enough to see on a long ride', () => {
    expect(strideOf(0.4, 1, 0.04, 9)).toBeCloseTo(10)
    expect(strideOf(40, 1, 0.04, 9)).toBe(63)
  })

  it.each(['walker', 'bike', 'car'] as const)('%s stands on the ground, whole at every step and in colours each look has', (kind) => {
    const { form, paint } = RIDERS[kind]
    for (const look of Object.values(LOOKS)) {
      for (const mode of ['day', 'night'] as const) for (const { name } of paint) expect(look.palette[mode][name], `${look.id} ${mode} ${name}`).toBeDefined()
      for (let stride = 0; stride < 12; stride += 0.7) {
        const g = form(look.riderSides, stride)
        for (const name of ['position', 'normal']) expect(Array.from(g.getAttribute(name).array).every(Number.isFinite)).toBe(true)
        g.computeBoundingBox()
        expect(g.boundingBox!.min.y).toBeGreaterThan(-0.08)
        expect(g.boundingBox!.min.y).toBeLessThan(0.08)
        expect(g.boundingBox!.max.y).toBeLessThan(2.1)
      }
    }
  })
})
