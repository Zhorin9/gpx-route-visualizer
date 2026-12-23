import { describe, expect, it } from 'vitest'
import { SAMPLES } from '../../../core/model/sceneryBands'
import { MIN_VISIBLE, placeBands, visibleShare } from './layout'

const area = { top: 500, foot: 1150, unit: 1080 }
const wave = (height: number, turns: number) => Array.from({ length: SAMPLES }, (_, i) => 400 + height * (0.5 + 0.5 * Math.sin((i / SAMPLES) * Math.PI * turns)))

const cases = {
  mixed: [wave(300, 3), wave(900, 2), wave(500, 7), wave(1200, 1), wave(200, 5)],
  alike: Array.from({ length: 8 }, () => wave(1000, 1)),
  growing: Array.from({ length: 8 }, (_, i) => wave(150 * (i + 1), 1)),
  flat: Array.from({ length: 8 }, () => wave(0, 1)),
}

describe('placeBands', () => {
  for (const [name, bands] of Object.entries(cases)) {
    it(`shows enough of every band and stays in its area: ${name}`, () => {
      const { ridges } = placeBands({ bands, low: 400, span: 1200, single: false }, area)
      const front = ridges[ridges.length - 1].slice()
      for (let b = ridges.length - 2; b >= 0; b--) {
        expect(visibleShare(ridges[b], front, 0)).toBeGreaterThanOrEqual(MIN_VISIBLE)
        ridges[b].forEach((y, i) => (front[i] = Math.min(front[i], y)))
      }
      expect(Math.min(...front)).toBeGreaterThanOrEqual(area.top - 0.001)
      expect(Math.max(...ridges.flat())).toBeLessThanOrEqual(area.foot + 0.001)
    })
  }

  it('ends on heights it can do nothing with', () => {
    const bands = [Array<number>(SAMPLES).fill(NaN), wave(300, 2)]
    expect(placeBands({ bands, low: 400, span: 300, single: false }, area).ridges).toHaveLength(2)
  })
})
