import { describe, expect, it } from 'vitest'
import { beltOf, readyBelt } from './data/belt'
import { fitRoute } from './data/block'
import { KINDS } from './data/districts'
import { landAt, WATER, WOOD, type Land } from './data/land'
import { rideTitle } from './data/print'
import type { Sight } from './data/sights'
import { rideEnds } from './data/towns'
import { LOOKS } from './looks'
import { fitDistance } from './scene/camera'
import { sightsOf } from './scene/sightList'

const ARCH = [{ lat: 50, lon: 15 }, { lat: 50.05, lon: 15.1 }, { lat: 50, lon: 15.2 }]
const LOOP = Array.from({ length: 60 }, (_, i) => ({ lat: 50 + 0.06 * Math.sin((i / 59) * 2 * Math.PI), lon: 15 + 0.09 * Math.cos((i / 59) * 2 * Math.PI) }))

// Woods, with water in the west.
function madeUpLand({ route = ARCH, low = 0, wet = 0.3, area = 1 } = {}): Land {
  const { block, line } = fitRoute(route, area, true)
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
    const towns = [town('A', 2), town('B', 0), town('C', 1)]
    for (const area of [0.85, 1, 3]) {
      const [line, loop] = [madeUpLand({ area }).line, madeUpLand({ route: LOOP, area }).line]
      expect(rideTitle({ towns, ends: ['Start', 'C'], line })).toBe('Start – C')
      expect(rideTitle({ towns, ends: ['Start', 'Start'], line: loop })).toBe('B')
      expect([rideTitle({ towns, ends: ['A', 'A'], line }), rideTitle({ towns: [], ends: ['A', 'A'], line: loop }), rideTitle({ towns: [], line })]).toEqual(['A', 'A', ''])
    }
  })

  it('takes for its ends the places there, however small or close to a greater one', () => {
    const { block, line } = madeUpLand()
    const by = (name: string, kind: number, i: number, metres: number) => ({ name, kind, rank: 1, x: line[i] + metres / block.metresPerUnit, z: line[i + 1] })
    const end = line.length - 2
    const found = [by('City', 0, 0, 6000), by('Village', 2, 0, 700), by('Hamlet', 4, 0, 100), by('Town', 1, end, -9000), by('Far village', 2, end, -1500)]
    expect(rideEnds(found, line, block)).toEqual(['Village', 'Far village'])
    expect(rideEnds([found[2]], line, block)).toEqual(['Hamlet', 'Hamlet'])
    expect(rideEnds([], line, block)).toBeUndefined()
  })

  it('keeps the land off the title', () => {
    const south = Array.from({ length: 20 }, (_, i) => ({ lat: 50 + i * 0.01, lon: 15 + 0.01 * Math.sin(i) }))
    const land = madeUpLand({ route: south, wet: -1, area: 0.85 })
    const { heights, depth } = beltOf(land)
    const { hx, hz } = land.block
    for (let i = -20; i <= 20; i++) expect(landAt(land, heights, (i / 20) * hx, hz - 0.195)).toBe(0)
    for (let i = 0; i < land.line.length; i += 2) expect(depth(land.line[i], land.line[i + 1])).toBeGreaterThan(0.03)
  })

  it('gives the few places to the sights on the raised land, not to those on the paper', () => {
    const land = madeUpLand({ wet: -1 })
    const { hx, hz } = land.block
    const at = (kind: Sight['kind'], name: string, x: number, z: number): Sight => ({ kind, name, x, z, rank: 1 })
    const paper = [at('castle', 'a', -0.5 * hx, 0.6 * hz), at('castle', 'b', 0.5 * hx, 0.6 * hz), at('keep', 'c', 0, 0.75 * hz), at('keep', 'd', 0.6 * hx, -0.8 * hz), at('ruin', 'e', -0.6 * hx, -0.8 * hz), at('ruin', 'f', 0, -0.8 * hz)]
    const middle = Math.floor(land.line.length / 4) * 2
    const church = at('church', 'church', land.line[middle], land.line[middle + 1] + 0.07)
    const full = { ...land, sights: [...paper, church] }
    expect(LOOKS.table.sights(full).map((p) => p.sight!.name)).toEqual(['church'])
    expect(LOOKS.table.furnish(full).flatMap((p) => p.sight?.name ?? [])).toEqual(['church'])
    expect(sightsOf(full, [], 'table').filter((s) => s.usual || s.prominent).map((s) => s.name)).toEqual(['church'])
  })

  it('has the same land worked out a piece at a time', async () => {
    const [whole, pieces] = [madeUpLand(), madeUpLand()]
    await readyBelt(pieces)
    expect(beltOf(pieces).heights).toEqual(beltOf(whole).heights)
  })

  it('is looked at from further away only for land too tall for the picture', () => {
    const sheet = { hx: 0.8, hz: 1, top: 0, base: -0.01 }
    const from = (y: number) => fitDistance({ ...sheet, peaks: [[0.2, y, -0.4]] }, 24, 1.6)
    expect(from(0.2)).toBe(fitDistance(sheet, 24, 1.6))
    expect(from(1)).toBeGreaterThan(from(0.2) * 1.2)
  })
})
