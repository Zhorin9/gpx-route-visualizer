import { describe, expect, it } from 'vitest'
import { MARGIN_LIMIT, stickerLayout } from './layout'
import type { WindowFrame } from '../../core/model/mapSticker'

// A wide, flat ride: its box is the lowest a sticker gets, so padding runs out of room first.
const points = [[15.52, 50.83], [15.59, 50.85], [15.65, 50.855], [15.7, 50.82]].map(([lon, lat]) => ({ lon, lat, ele: 0, time: null }))
const W = 500

const layoutAt = (margin: number, frame: WindowFrame | null) =>
  stickerLayout({ points, lo: 0, hi: points.length - 1, day: undefined, parts: [], W, margin, areaRings: null, zoom: 1, window: frame && { frame, pan: { x: 0, y: 0 } } })!

describe('map sticker margin', () => {
  // A negative scale once broke the shared map renderer: every sticker stayed bare land until a reload.
  it.each([null, 'circle', 'rounded'] as const)('zooms the map out steadily across the whole slider (%s)', (frame) => {
    let before = Infinity
    for (let percent = 2; percent <= MARGIN_LIMIT * 100; percent++) {
      const { fit } = layoutAt(percent / 100, frame)
      expect(fit.scale).toBeGreaterThan(0)
      expect(fit.scale).toBeLessThan(before)
      before = fit.scale
    }
  })

  it('keeps the grown outline inside the sticker at the widest margin', () => {
    const { H, outlines } = layoutAt(MARGIN_LIMIT, null)
    outlines[0].forEach((value, i) => {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(i % 2 ? H : W)
    })
  })
})
