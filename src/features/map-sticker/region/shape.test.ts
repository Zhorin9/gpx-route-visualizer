import { describe, expect, it } from 'vitest'
import { regionShapeIn } from './shape'
import { A, ARCHIPELAGO, B, countries, line, square } from './fixtures'

describe('regionShapeIn', () => {
  it('picks the one region a route stays in', () => {
    const shape = regionShapeIn([A, B], countries(), line([0.2, 0.5], [0.8, 0.5]), 'whole')!
    expect(shape.names).toEqual(['A'])
    expect(shape.rings).toEqual(A.rings)
    expect(shape.innerBorders).toEqual([])
  })

  it('merges two regions a route crosses 57/43 into one outline with the border between them', () => {
    const shape = regionShapeIn([A, B], countries(), line([0.3, 0.5], [1.7, 0.5]), 'whole')!
    expect(shape.names.sort()).toEqual(['A', 'B'])
    expect(shape.rings).toHaveLength(1)
    const border = shape.innerBorders.flat()
    expect(border.length).toBeGreaterThan(0)
    expect(border.every(([x]) => Math.abs(x - 1) < 1e-4)).toBe(true)
  })

  it('drops a region with under 5% of the route', () => {
    const shape = regionShapeIn([A, B], countries(), line([0.1, 0.5], [1.03, 0.5]), 'whole')!
    expect(shape.names).toEqual(['A'])
  })

  it('takes the island alone, or the whole region it belongs to', () => {
    const route = line([20.2, 0.5], [20.8, 0.5])
    const island = regionShapeIn([ARCHIPELAGO], countries(), route, 'island')!
    expect(island.island).toBe(true)
    expect(island.rings).toEqual([square(20, 0, 21, 1)])
    const whole = regionShapeIn([ARCHIPELAGO], countries(), route, 'whole')!
    expect(whole.rings).toHaveLength(2)
  })

  it('is not an island on the largest outline of its country', () => {
    const shape = regionShapeIn([ARCHIPELAGO], countries(), line([1.2, 0.5], [1.8, 0.5]), 'island')!
    expect(shape.island).toBe(false)
    expect(shape.rings).toHaveLength(2)
  })

  it('gives nothing when the route hits no region', () => {
    expect(regionShapeIn([A], countries(), line([5, 5], [6, 5]), 'whole')).toBeNull()
    expect(regionShapeIn([A], countries(), [], 'whole')).toBeNull()
  })
})
