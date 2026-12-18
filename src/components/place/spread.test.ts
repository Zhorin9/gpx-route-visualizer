import { describe, expect, it } from 'vitest'
import { spreadLabels, type SpreadItem } from './spread'

const slide = { x: 0, y: 0, w: 1080, h: 1350 }
// A polaroid-like label above and right of its dot.
const box = { x: 0, y: -120, w: 100, h: 120 }
const item = (id: number, x: number, y: number, dx = 20, dy = -20, bounds = slide): SpreadItem => ({ id, anchor: { x, y }, box, dx, dy, bounds })

const rectOf = (it: SpreadItem, o: { dx: number; dy: number }) => ({ x: it.anchor.x + o.dx + box.x, y: it.anchor.y + o.dy + box.y, w: box.w, h: box.h })
const overlaps = (a: ReturnType<typeof rectOf>, b: ReturnType<typeof rectOf>) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const noRoute: number[] = []

describe('spreadLabels', () => {
  it('moves two overlapping labels apart', () => {
    const items = [item(1, 500, 700), item(2, 530, 710)]
    expect(overlaps(rectOf(items[0], items[0]), rectOf(items[1], items[1]))).toBe(true)
    const { offsets, crowded } = spreadLabels(items, noRoute)
    expect(crowded).toBe(0)
    expect(overlaps(rectOf(items[0], offsets.get(1)!), rectOf(items[1], offsets.get(2)!))).toBe(false)
  })

  it('takes a label off the route', () => {
    // A horizontal route through the label's middle.
    const route = [0, 640, 1080, 640]
    const items = [item(1, 500, 700)]
    const { offsets, crowded } = spreadLabels(items, route)
    expect(crowded).toBe(0)
    const r = rectOf(items[0], offsets.get(1)!)
    expect(r.y > 640 || r.y + r.h < 640).toBe(true)
  })

  it('keeps every label inside its slide', () => {
    const second = { x: 1080, y: 0, w: 1080, h: 1350 }
    const items = [item(1, 1060, 300, 40, -20), item(2, 1070, 320, 20, -20, second), item(3, 40, 60, -60, -10)]
    const { offsets } = spreadLabels(items, noRoute)
    for (const it of items) {
      const r = rectOf(it, offsets.get(it.id)!)
      expect(r.x).toBeGreaterThanOrEqual(it.bounds.x)
      expect(r.y).toBeGreaterThanOrEqual(it.bounds.y)
      expect(r.x + r.w).toBeLessThanOrEqual(it.bounds.x + it.bounds.w)
      expect(r.y + r.h).toBeLessThanOrEqual(it.bounds.y + it.bounds.h)
    }
  })

  it('keeps the leader within reach of the dot', () => {
    // Eight labels on one dot: they have to fan out, but not far.
    const items = Array.from({ length: 8 }, (_, i) => item(i + 1, 540, 700))
    const { offsets } = spreadLabels(items, noRoute)
    const limit = 120 * 2 + Math.hypot(100, 120) / 2
    for (const it of items) {
      const o = offsets.get(it.id)!
      expect(Math.hypot(o.dx + box.x + box.w / 2, o.dy + box.y + box.h / 2)).toBeLessThanOrEqual(limit + 1)
    }
  })

  it('gives the same layout for the same input', () => {
    const items = [item(1, 500, 700), item(2, 510, 700), item(3, 520, 705), item(4, 300, 300)]
    const route = [0, 690, 1080, 690]
    const a = spreadLabels(items, route)
    const b = spreadLabels(items, route)
    expect([...a.offsets]).toEqual([...b.offsets])
  })

  it('reports labels it could not fit', () => {
    // Ten labels on a slide just large enough for one.
    const tiny = { x: 0, y: 0, w: 130, h: 160 }
    const items = Array.from({ length: 10 }, (_, i) => item(i + 1, 10, 150, 0, 0, tiny))
    expect(spreadLabels(items, noRoute).crowded).toBeGreaterThan(0)
  })

  it('leaves labels that do not overlap where they are', () => {
    const items = [item(1, 100, 400), item(2, 700, 900)]
    const { offsets } = spreadLabels(items, noRoute)
    expect(offsets.get(1)).toEqual({ dx: 20, dy: -20 })
    expect(offsets.get(2)).toEqual({ dx: 20, dy: -20 })
  })
})
