import { describe, expect, it } from 'vitest'
import type { LonLat } from './countries'
import { sampledByDistance } from './sampling'
import { line } from './region/fixtures'

describe('sampledByDistance', () => {
  it('spreads samples evenly along the length, so a long stop does not outweigh a drive', () => {
    // 300 points at one spot (a stop), then ten points along a 1° drive east at the same latitude.
    const stop: LonLat[] = Array.from({ length: 300 }, () => [19, 50] as LonLat)
    const drive = line([19, 50], [20, 50], 11).slice(1)
    const samples = sampledByDistance([...stop, ...drive], 400)
    expect(samples).toHaveLength(400)
    expect(samples.filter(([x]) => x === 19)).toHaveLength(1)
    expect(samples[200][0]).toBeCloseTo(19 + 200 / 399, 2)
    expect(samples[399][0]).toBeCloseTo(20, 9)
    expect(samples[399][1]).toBeCloseTo(50, 9)
  })

  it('keeps a fast drive: few points, many kilometres, still samples across it', () => {
    const samples = sampledByDistance([[15, 50], [16, 50]], 400)
    expect(samples[0]).toEqual([15, 50])
    expect(samples[399][0]).toBeCloseTo(16, 9)
    expect(samples[100][0]).toBeCloseTo(15 + 100 / 399, 2)
  })

  it('handles a single point, no length and an empty route', () => {
    expect(sampledByDistance([[1, 2]], 400)).toEqual([[1, 2]])
    expect(sampledByDistance([[1, 2], [1, 2], [1, 2]], 400)).toEqual([[1, 2]])
    expect(sampledByDistance([], 400)).toEqual([])
  })
})
