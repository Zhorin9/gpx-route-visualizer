import { describe, expect, it } from 'vitest'
import { FORMATS, FORMAT_ORDER } from '../formats/registry'
import { edgeReach, edgeShape } from './edge'
import { onPaper, tornSlots, type TornLayout } from './model'

const slotsOf = (layout: TornLayout, w = 1080, h = 1350, seed = 0) => tornSlots(layout, { seed }, w, h)

describe('the edge', () => {
  it('is the same for the same seed and another for another', () => {
    const [a] = slotsOf('t1')[0].edges
    const [b] = slotsOf('t1', 1080, 1350, 1)[0].edges
    const shape = Array.from(edgeShape(a, 1080).outer)
    expect(shape).toEqual(Array.from(edgeShape({ ...a, y: 200, tilt: 9 }, 1080).outer))
    expect(shape).not.toEqual(Array.from(edgeShape(b, 1080).outer))
  })

  it('shows white paper of an uneven width, never less than a hair', () => {
    const { inner, outer, white } = edgeShape(slotsOf('t1')[0].edges[0], 1080)
    expect(Math.min(...white)).toBeGreaterThan(1.5)
    expect(Math.max(...white)).toBeGreaterThan(20)
    expect(white.filter((v) => v < 8).length).toBeGreaterThan(white.length * 0.2)
    expect(outer.every((v, i) => v > inner[i] - 4)).toBe(true)
  })
})

describe('the photos', () => {
  it.each(FORMAT_ORDER)('stay on the slide in %s and reach under their tears', (key) => {
    const { w, h } = FORMATS[key]
    for (const layout of ['t1', 't2', 't3'] as const) {
      for (const { y, h: high, edges } of slotsOf(layout, w, h)) {
        expect([y >= 0, y + high <= h]).toEqual([true, true])
        for (const e of edges) if (e.side === 'above') expect(y + high).toBeGreaterThanOrEqual(Math.min(h, edgeReach(e, w) - 60))
      }
    }
  })

  it('lie as strips with the top one on the pile, and leave the gap to the background', () => {
    const strips = slotsOf('t3')
    expect(strips.map((s) => s.index)).toEqual([2, 1, 0])
    const topmost = (y: number) => [...strips].reverse().find((s) => y >= s.y && y <= s.y + s.h && onPaper(s.edges, 540, y, 1080))?.index
    expect([10, 440, 460, 880, 920, 1340].map(topmost)).toEqual([0, 0, 1, 1, 2, 2])
    const [{ edges }] = slotsOf('t2')
    expect([100, 700, 1300].map((y) => onPaper(edges, 540, y, 1080))).toEqual([true, false, true])
  })
})
