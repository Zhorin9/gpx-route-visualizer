import { describe, expect, it } from 'vitest'
import { beltOf } from './data/belt'
import { fitRoute } from './data/block'
import { KINDS } from './data/districts'
import { landAt, WATER, WOOD, type Land } from './data/land'
import { rideTitle } from './data/print'
import { LOOKS } from './looks'

const ARCH = [{ lat: 50, lon: 15 }, { lat: 50.05, lon: 15.1 }, { lat: 50, lon: 15.2 }]
const LOOP = Array.from({ length: 60 }, (_, i) => ({ lat: 50 + 0.06 * Math.sin((i / 59) * 2 * Math.PI), lon: 15 + 0.09 * Math.cos((i / 59) * 2 * Math.PI) }))

// Woods, with water in the west.
function madeUpLand({ route = ARCH, low = 0, wet = 0.3 } = {}): Land {
  const { block, line } = fitRoute(route, 1, true)
  const [cols, rows] = [200, Math.round((200 * block.hz) / block.hx)]
  const grid = (dot: (u: number) => number[]) => ({ cols, rows, channels: 4, data: Uint8Array.from(Array.from({ length: cols * rows }, (_, i) => dot((i % cols) / (cols - 1))).flat()) })
  return {
    block, line, low, metre: 0.001, towns: [], sights: [], places: [],
    cover: grid((u) => Array.from({ length: 4 }, (_, k) => (k === (u < wet ? WATER : WOOD) ? 255 : 0))),
    districts: { cols: 2, rows: 2, channels: KINDS.length, data: new Float32Array(4 * KINDS.length) },
    heights: { cols: 4, rows: 2, channels: 1, data: Float32Array.from([0, 0, 0, 100, 0, 0, 0, 100]) }, ways: grid(() => [0, 0, 0, 0]), streams: { cols: 2, rows: 2, channels: 1, data: new Uint8Array(4) },
  }
}

describe('a map on a table', () => {
  it('is an upright sheet with paper on every side of the land', () => {
    for (const route of [ARCH, LOOP]) {
      const land = madeUpLand({ route })
      const { hx, hz } = land.block
      expect(hz).toBeGreaterThan(hx)
      const { heights } = beltOf(land)
      for (let i = -20; i <= 20; i++) for (const [x, z] of [[hx, (i / 20) * hz], [-hx, (i / 20) * hz], [(i / 20) * hx, hz], [(i / 20) * hx, -hz]]) expect(landAt(land, heights, x, z)).toBe(0)
    }
  })

  it('raises the land along the whole ride, and what a loop goes around', () => {
    const dry = madeUpLand({ wet: -1 })
    const belt = beltOf(dry)
    for (let i = 0; i < dry.line.length; i += 2) expect(landAt(dry, belt.heights, dry.line[i], dry.line[i + 1])).toBeGreaterThan(5)
    const loop = madeUpLand({ route: LOOP, wet: -1 })
    expect(beltOf(loop).depth(0, 0)).toBeGreaterThan(0)
    expect(landAt(loop, beltOf(loop).heights, 0, 0)).toBeGreaterThan(5)
  })

  it('leaves the sea on the paper, and a lake as high as it lies', () => {
    // Just off the ride's start, well within the water.
    const at = (land: Land) => landAt(land, beltOf(land).heights, land.line[0] - 0.03, land.line[1])
    expect(at(madeUpLand({ wet: 0.5 }))).toBe(0)
    expect(at(madeUpLand({ wet: 0.5, low: 300 }))).toBeGreaterThan(5)
  })

  it('has things only on the raised land', () => {
    const land = madeUpLand()
    const all = LOOKS.table.furnish(land)
    const { depth, shore } = beltOf(land)
    expect(all.length).toBeGreaterThan(50)
    for (const p of all.filter((p) => p.kind !== 'boat')) expect([depth(p.x, p.z) > 0, shore(p.x, p.z) > 0]).toEqual([true, true])
  })

  it('is called after where the ride leads', () => {
    const town = (name: string, order: number) => ({ name, order, lat: 0, lon: 0 })
    const [line, loop] = [madeUpLand().line, madeUpLand({ route: LOOP }).line]
    expect(rideTitle([town('A', 2), town('B', 0), town('C', 1)], line)).toBe('A – C')
    expect(rideTitle([town('A', 2), town('B', 0), town('C', 1)], loop)).toBe('B')
    expect([rideTitle([town('A', 0)], line), rideTitle([], line)]).toEqual(['A', ''])
  })
})
