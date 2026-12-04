import { describe, expect, it } from 'vitest'
import { followSlides } from '../../utils/series'
import { DEFAULT_ARROW, type ArrowNode } from './model'
import { asTexts } from './placement'

const arrow = (id: number, x1: number, x2: number): ArrowNode => ({ ...DEFAULT_ARROW, id, x1, y1: 100, x2, y2: 300 })

describe('arrows following their slides', () => {
  it('moves both ends with the start slide and drops arrows on a removed slide', () => {
    // Three 1000 px slides; the second and third swap, the first is removed.
    const moved = asTexts([arrow(1, 50, 400), arrow(2, 1100, 1500), arrow(3, 2200, 2600)], (items) => followSlides(items, [2, 1], 1000))
    expect(moved.map((a) => [a.id, a.x1, a.x2])).toEqual([
      [2, 1100, 1500],
      [3, 200, 600],
    ])
  })
})
