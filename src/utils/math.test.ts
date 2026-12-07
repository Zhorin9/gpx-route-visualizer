import { describe, expect, it } from 'vitest'
import { pixelSnappedScale } from './math'

describe('pixelSnappedScale', () => {
  it.each([
    [1080, 1920, 1],
    [1080, 1350, 1],
    [1080, 1080, 1.25],
    [1920, 1080, 1.5],
    [1080, 1920, 2],
  ])('puts a %ix%i frame on whole pixels at ratio %d', (w, h, ratio) => {
    for (const scale of [0.1081, 0.2703, 0.3, 0.5417, 0.999]) {
      const s = pixelSnappedScale(scale, w, h, ratio)
      expect(s).toBeLessThanOrEqual(scale)
      expect(scale - s).toBeLessThan((16 / w / ratio) + 1e-9)
      for (const side of [w, h, w * 5]) expect(Math.abs(side * s * ratio - Math.round(side * s * ratio))).toBeLessThan(1e-6)
    }
  })

  it('keeps a scale too small to snap', () => {
    expect(pixelSnappedScale(0.001, 1080, 1920)).toBe(0.001)
  })
})
