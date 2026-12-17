import { describe, expect, it } from 'vitest'
import { FORMATS } from '../core/formats/registry'
import { exactPixelRatio, pixelSnappedScale } from './math'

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

describe('exactPixelRatio', () => {
  // The export draws the preview-sized stage up to the ribbon and crops slide k at k·w·scale: each slide's content
  // has to start exactly there, or its first column is half see-through and a thin line shows at the seam.
  it.each(['4:5', '1:1', '9:16'] as const)('cuts a %s carousel into slides that meet on the same pixel', (key) => {
    const { w, h } = FORMATS[key]
    for (const slides of [2, 3, 5, 10])
      for (const dpr of [1, 1.25, 1.5, 2])
        for (const fit of [0.0937, 0.1543, 0.2711, 0.37, 0.5])
          for (const scale of [1, 2]) {
            const preview = pixelSnappedScale(fit, w, h, dpr)
            const stage = { w: w * slides * preview, h: h * preview }
            const ribbon = { w: w * slides * scale, h: h * scale }
            const ratio = exactPixelRatio(stage, ribbon)
            // Konva floors the bitmap size: the ribbon is neither short of a pixel nor a pixel wide.
            expect(Math.floor(stage.w * ratio)).toBe(ribbon.w)
            expect(Math.floor(stage.h * ratio)).toBe(ribbon.h)
            for (let k = 1; k < slides; k++) {
              const edge = k * w * preview * ratio
              expect(Math.abs(edge - k * w * scale)).toBeLessThan(1e-6)
            }
          }
  })
})
