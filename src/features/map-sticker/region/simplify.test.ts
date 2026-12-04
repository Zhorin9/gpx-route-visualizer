import { describe, expect, it } from 'vitest'
import type { LonLat } from '../countries'
import { simplifyRing } from './simplify'
import { line } from './fixtures'

describe('simplifyRing', () => {
  it('drops points that change nothing and keeps the ends', () => {
    const ring = [...line([0, 0], [1, 0], 100), ...line([1, 0], [1, 1], 100).slice(1), [0, 1], [0, 0]] as LonLat[]
    const simple = simplifyRing(ring)
    expect(simple[0]).toEqual([0, 0])
    expect(simple[simple.length - 1]).toEqual([0, 0])
    expect(simple).toContainEqual([1, 0])
    expect(simple).toContainEqual([1, 1])
    expect(simple.length).toBeLessThanOrEqual(6)
  })

  it('simplifies a border shared by two neighbours to the same points from either side', () => {
    // A wiggly border between x = 1 regions, walked up by the left region and down by the right one.
    const border = Array.from({ length: 300 }, (_, i) => [1 + 0.01 * Math.sin(i / 7) + 0.0003 * Math.sin(i * 1.3), i / 299] as LonLat)
    const left = simplifyRing([[0, 0], ...border, [0, 1], [0, 0]])
    const right = simplifyRing([[2, 0], [2, 1], ...[...border].reverse(), [2, 0]] as LonLat[])
    const inner = (ring: LonLat[]) => ring.filter(([x, y]) => x > 0.95 && x < 1.05 && y > 0.05 && y < 0.95).map((p) => p.join())
    expect(new Set(inner(left))).toEqual(new Set(inner(right)))
  })
})
