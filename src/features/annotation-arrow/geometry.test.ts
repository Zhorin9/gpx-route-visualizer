import { describe, expect, it } from 'vitest'
import { arrowFromCaption, arrowPath, bendFromHandle, bendHandle } from './geometry'
import { DEFAULT_ARROW, type ArrowNode } from '../../core/model/arrow'

const arrow = (over: Partial<ArrowNode> = {}): ArrowNode => ({ ...DEFAULT_ARROW, id: 7, slide: 'a', x1: 100, y1: 100, x2: 500, y2: 300, ...over })

const pairs = (flat: number[]) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i], flat[2 * i + 1]] as const)

describe('arrowPath', () => {
  it('is deterministic for the same id', () => {
    expect(arrowPath(arrow())).toEqual(arrowPath(arrow()))
  })

  it('draws a different shaft for a different id when there is jitter', () => {
    expect(arrowPath(arrow({ id: 1 })).line).not.toEqual(arrowPath(arrow({ id: 2 })).line)
  })

  it('ends exactly at (x2, y2) and starts at (x1, y1)', () => {
    for (const shape of ['arc', 's', 'loop', 'straight'] as const) {
      const { line } = arrowPath(arrow({ shape }))
      expect(line.slice(0, 2)).toEqual([100, 100])
      expect(line.slice(-2)).toEqual([500, 300])
    }
  })

  it('keeps a straight arrow with no bend and no wobble on the segment', () => {
    const { line } = arrowPath(arrow({ shape: 'straight', bend: 0, wobble: 0 }))
    for (const [x, y] of pairs(line)) {
      // Distance from the line through the two ends.
      const dist = Math.abs((500 - 100) * (y - 100) - (300 - 100) * (x - 100)) / Math.hypot(400, 200)
      expect(dist).toBeLessThan(1e-9)
    }
  })

  it('draws both arms of an open head symmetrically about the shaft direction', () => {
    const { head } = arrowPath(arrow({ shape: 'straight', bend: 0, wobble: 0 }))
    expect(head).toHaveLength(2)
    // Direction the arrow points to, and the angle each arm makes with the reverse of it.
    const dir = Math.atan2(300 - 100, 500 - 100)
    const angles = head.map(([ax, ay]) => Math.atan2(ay - 300, ax - 500) - (dir + Math.PI))
    const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    expect(norm(angles[0])).toBeCloseTo(-norm(angles[1]), 6)
    expect(Math.abs(norm(angles[0]))).toBeCloseTo((28 * Math.PI) / 180, 6)
  })

  it('has no head when head is none, and two heads when both', () => {
    expect(arrowPath(arrow({ head: 'none' })).head).toEqual([])
    expect(arrowPath(arrow({ head: 'both' })).head).toHaveLength(4)
  })

  it('bends the arc to the side given by the sign of bend', () => {
    const mid = (flat: number[]) => flat[Math.floor(flat.length / 4) * 2 + 1]
    const up = arrowPath(arrow({ shape: 'arc', bend: 0.5, wobble: 0 })).line
    const down = arrowPath(arrow({ shape: 'arc', bend: -0.5, wobble: 0 })).line
    expect(mid(up)).not.toBeCloseTo(mid(down), 0)
  })
})

describe('bend handle', () => {
  it('sits on the chord middle when the bend is 0 and comes back to the same bend', () => {
    const node = arrow({ bend: 0 })
    expect(bendHandle(node)).toEqual([300, 200])
    const bent = arrow({ bend: 0.6 })
    const [hx, hy] = bendHandle(bent)
    expect(bendFromHandle(bent, hx, hy)).toBeCloseTo(0.6, 9)
  })

  it('clamps the bend to −1…1', () => {
    expect(bendFromHandle(arrow(), 3000, 0)).toBe(-1)
    expect(bendFromHandle(arrow(), -3000, 0)).toBe(1)
  })
})

describe('arrowFromCaption', () => {
  it('starts off the side nearer the target and runs towards it, no longer than asked', () => {
    const box = { x: 100, y: 200, width: 300, height: 40 }
    const right = arrowFromCaption(box, { x: 900, y: 220 }, 200)
    expect(right).toMatchObject({ x1: 412, y1: 220 })
    expect(Math.hypot(right.x2 - right.x1, right.y2 - right.y1)).toBeCloseTo(200)
    expect(arrowFromCaption(box, { x: 0, y: 220 }, 1000)).toMatchObject({ x1: 88, x2: 0, y2: 220 })
  })
})
