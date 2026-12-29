import { TOWN } from './data/kinds'
import { KINDS, kindOf, readDistricts } from './data/districts'
import { describe, expect, it } from 'vitest'
import { fitRoute, heightScale, toModel, toWorld } from './data/block'
import { landAt, BUILT, WATER, WOOD, type Land } from './data/land'
import { mercatorX, mercatorY } from '../../utils/gpx'
import { judgeCastles, mergeSights, namedAtFirst, sightKind, type Sight } from './data/sights'
import { shortName } from './data/sightNames'
import { sightsOf } from './scene/sightList'
import { prominentSights } from './looks/kraina/sights'
import { beakOf, placeTag, type Around } from './scene/tags'
import { photoZoom, toneOf } from './data/photo'
import { ledgeGeometry } from './scene/ground'
import { bent } from './scene/routeLine'
import { wideRivers } from './data/mapLayers'
import type { TileLayers } from '../map/sketch/tiles'
import { ROUND, lampAt } from './light/lamps'
import { LOOKS } from './looks'
import { fitDistance, FOV } from './scene/camera'
import { Hiding, LINE_LIFT } from './scene/hiding'

const ends = (line: Float32Array) => [Math.min(...line.filter((_, i) => i % 2 === 0)), Math.max(...line.filter((_, i) => i % 2 === 0)), Math.min(...line.filter((_, i) => i % 2 === 1)), Math.max(...line.filter((_, i) => i % 2 === 1))]

describe('fitting the block to a route', () => {
  const routes = {
    wide: [{ lat: 50, lon: 15 }, { lat: 50.02, lon: 16 }],
    tall: [{ lat: 46, lon: 8 }, { lat: 47, lon: 8.05 }],
    south: [{ lat: -33.9, lon: 18.4 }, { lat: -34.2, lon: 18.6 }],
    overTheDateLine: [{ lat: -17, lon: 179.8 }, { lat: -17.1, lon: -179.9 }],
    onePlace: [{ lat: 52, lon: 21 }, { lat: 52, lon: 21 }],
  }

  it.each(Object.entries(routes))('keeps the whole route inside with a margin: %s', (_, points) => {
    const { block, line } = fitRoute(points)
    const [x0, x1, z0, z1] = ends(line)
    expect(Math.max(block.hx, block.hz)).toBeCloseTo(1)
    expect(Math.min(block.hx, block.hz)).toBeGreaterThan(0.67)
    expect(Math.min(x0 + block.hx, block.hx - x1, z0 + block.hz, block.hz - z1)).toBeGreaterThan(0.2)
    expect([x0 + x1, z0 + z1].every((v) => Math.abs(v) < 0.01)).toBe(true)
  })

  it('takes in more or less land around the same middle, never past the map or into the ride', () => {
    const { block } = fitRoute(routes.wide)
    const more = fitRoute(routes.wide, 2)
    expect([more.block.cx, more.block.cy, more.block.hx, more.block.hz]).toEqual([block.cx, block.cy, block.hx, block.hz])
    expect(more.block.metresPerUnit / block.metresPerUnit).toBeCloseTo(2)
    const near = fitRoute(routes.wide, 0.1)
    expect(1 - Math.max(...ends(near.line).map(Math.abs))).toBeGreaterThan(0.05)
    const world = fitRoute([{ lat: 60, lon: -90 }, { lat: 40, lon: 100 }], 3).block
    expect(world.unit * 2).toBeLessThanOrEqual(1)
    expect(world.cy - world.unit * world.hz).toBeGreaterThanOrEqual(-1e-9)
  })

  it('stays small over the date line and never too small for the heights', () => {
    expect(fitRoute(routes.overTheDateLine).block.metresPerUnit).toBeLessThan(40_000)
    expect(fitRoute(routes.onePlace).block.metresPerUnit).toBeCloseTo(1200, 0)
  })

  it('puts north away and east to the right, and knows its real size', () => {
    const { block } = fitRoute(routes.wide)
    const [x, z] = toModel(block, mercatorX(15.9), mercatorY(50.1))
    expect(x).toBeGreaterThan(0)
    expect(z).toBeLessThan(0)
    // One degree of longitude at 50° N is 71.7 km, and the margins add 28 %.
    expect((block.metresPerUnit * 2) / 1000).toBeCloseTo(71.7 * 1.28, 0)
  })

  it('steps evenly along the ride, from its start to its end', () => {
    const { block, line } = fitRoute([{ lat: 50, lon: 15 }, { lat: 50, lon: 15.001 }, { lat: 50.3, lon: 15.4 }])
    const steps = []
    for (let i = 2; i < line.length; i += 2) steps.push(Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]))
    expect(Math.max(...steps)).toBeLessThan(0.00401)
    expect(Math.min(...steps)).toBeGreaterThan(0.0035)
    expect(line[line.length - 2]).toBeCloseTo(toModel(block, mercatorX(15.4), 0)[0], 5)
  })

  it('raises low land much and high mountains hardly', () => {
    expect(heightScale(5, 8000)).toBe(8)
    expect(heightScale(190, 7600)).toBeGreaterThan(5)
    expect(heightScale(2500, 7000)).toBeLessThan(1.1)
    expect(heightScale(0, 7000)).toBe(1)
  })
})

describe('what hides', () => {
  // The ride runs from west to east; one tree south of it, one north.
  const line = Float32Array.from(Array.from({ length: 101 }, (_, i) => [i / 50 - 1, 0, 0]).flat())
  const tree = (z: number, y = 0) => ({ x: 0, z, y, tall: 0.03, wide: 0.009 })
  const shown = (things: ReturnType<typeof tree>[], yaw: number, pitch = 40) => {
    const [a, p] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180]
    const eye = { x: 8 * Math.cos(p) * Math.sin(a), y: 8 * Math.sin(p), z: 8 * Math.cos(p) * Math.cos(a) }
    return [...new Hiding(things, line).shown(eye, new Float32Array(things.length))]
  }

  it('is told the same for land raised later as for land built that high', () => {
    const things = [tree(0.02, 0.01), tree(0.05, 0.03), tree(0.08, 0.02)]
    const eye = { x: 0.3, y: 4, z: 5 }
    const ride = line.map((v, i) => (i % 3 === 1 ? LINE_LIFT : v))
    const tall = new Hiding(things.map((t) => ({ ...t, y: t.y * 2.5 })), ride).shown(eye, new Float32Array(3))
    const raised = new Hiding(things, ride).shown(eye, new Float32Array(3), 2.5)
    raised.forEach((v, i) => expect(v).toBeCloseTo(tall[i], 5))
  })

  it('is only what stands between the ride and the viewer', () => {
    expect(shown([tree(0.025), tree(-0.025)], 0)).toEqual([0, 1])
    expect(shown([tree(0.025), tree(-0.025)], 180)).toEqual([1, 0])
  })

  it('leaves trees that the view passes over', () => {
    expect(shown([tree(0.08)], 0)).toEqual([1])
    expect(shown([tree(0.08)], 0, 20)[0]).toBeLessThan(0.3)
    expect(shown([tree(0.025)], 0, 80)).toEqual([1])
    expect(shown([tree(0.025, -0.05)], 0)).toEqual([1])
  })

  it('changes little by little as the model turns', () => {
    let before = shown([tree(0.03)], 0)[0]
    let between = 0
    for (let yaw = 0.25; yaw <= 180; yaw += 0.25) {
      const now = shown([tree(0.03)], yaw)[0]
      expect(Math.abs(now - before)).toBeLessThan(0.2)
      if (now > 0.02 && now < 0.98) between++
      before = now
    }
    expect(before).toBe(1)
    expect(between).toBeGreaterThan(4)
  })
})

const ordinary = { x: 0, z: 0, area: 120, long: 0, wide: 0, height: 5 }

function madeUpLand(): Land {
  const { block, line } = fitRoute([{ lat: 50, lon: 15 }, { lat: 50.05, lon: 15.1 }, { lat: 50, lon: 15.2 }])
  const grid = (cols: number, dot: (u: number, v: number) => number[]) => {
    const rows = Math.round(cols * block.hz)
    const data = new Uint8Array(cols * rows * 4)
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) data.set(dot(i / (cols - 1), j / (rows - 1)), (j * cols + i) * 4)
    return { cols, rows, channels: 4, data }
  }
  const cover = grid(200, (u, v) => {
    const dot = [0, 0, 0, 0]
    dot[u < 0.4 ? WOOD : u < 0.6 ? WATER : BUILT] = v < 0.9 ? 255 : 0
    return dot
  })
  const districts = { cols: 2, rows: 2, channels: KINDS.length, data: new Float32Array(4 * KINDS.length) }
  return { sights: [], towns: [], places: [], districts, block, line, low: 100, metre: 0.001, heights: { cols: 2, rows: 2, channels: 1, data: Float32Array.from([0, 10, 20, 30]) }, cover, ways: grid(200, () => [0, 0, 0, 0]), streams: grid(200, (u) => [Math.abs(u - 0.2) < 0.006 ? 255 : 0, 0, 0, 0]) }
}

describe('rivers and streams', () => {
  const layer = (features: { properties: Record<string, unknown>; rings: number[][][] }[]) => ({ length: features.length, extent: 1000, feature: (i: number) => ({ properties: features[i].properties, loadGeometry: () => features[i].rings.map((r) => r.map(([x, y]) => ({ x, y }))) }) })
  const box = (y0: number, y1: number, x1 = 1000) => [[[0, y0], [x1, y0], [x1, y1], [0, y1], [0, y0]]]
  const line = (y: number) => [Array.from({ length: 11 }, (_, i) => [i * 100, y])]
  const tile = {
    layers: {
      waterway: layer([
        { properties: { class: 'river', name: 'great' }, rings: line(100) },
        { properties: { class: 'river', name: 'narrow, with banks' }, rings: line(300) },
        { properties: { class: 'river', name: 'no banks' }, rings: line(500) },
        { properties: { class: 'river', name: 'through a lake' }, rings: line(700) },
      ]),
      water: layer([{ properties: {}, rings: box(80, 120) }, { properties: {}, rings: box(295, 305) }, { properties: {}, rings: box(600, 800, 300) }]),
    },
  } as unknown as TileLayers

  it('takes only truly wide ones for rivers', () => {
    expect([...wideRivers([tile], 1000)]).toEqual(['great'])
  })
})

describe('Kraina', () => {
  const land = madeUpLand()
  const props = LOOKS.kraina.furnish(land)
  const u = (x: number) => x / land.block.hx / 2 + 0.5

  it('puts the same things in the same places every time', () => {
    expect(LOOKS.kraina.furnish(madeUpLand())).toEqual(props)
  })

  it('adds or takes away trees and houses without moving the rest', () => {
    const at = (list: typeof props, kinds: string[]) => list.filter((p) => kinds.includes(p.kind)).map((p) => `${p.x},${p.z}`)
    const [tree, home] = [['fir', 'leafy'], TOWN.house.variants.map((v) => v.form)]
    const with_ = (trees: number, houses: number) => LOOKS.kraina.furnish(land, { trees, houses })
    expect(with_(1, 1)).toEqual(props)
    expect(at(with_(0, 0), [...tree, ...home])).toEqual([])
    const [few, usual, many] = [0.4, 1, 2].map((n) => at(with_(n, 1), tree))
    expect(few.length).toBeLessThan(usual.length * 0.55)
    expect(many.length).toBeGreaterThan(usual.length * 1.4)
    expect(usual).toEqual(expect.arrayContaining(few))
    expect(many).toEqual(expect.arrayContaining(usual))
    const homes = [0.5, 1, 2].map((n) => at(with_(1, n), home))
    expect(homes[0].length).toBeLessThan(homes[1].length)
    expect(homes[2].length).toBeGreaterThan(homes[1].length)
    expect(homes[2]).toEqual(expect.arrayContaining(homes[1]))
  })

  it('tells houses, tenements, flats and halls apart', () => {
    const of = (long: number, wide: number, height: number) => kindOf({ ...ordinary, long, wide, height, area: long * wide || 120 })
    expect([of(0, 0, 5), of(60, 12, 19), of(25, 14, 15), of(40, 14, 41), of(80, 40, 5), of(60, 12, 5)]).toEqual(['house', 'block', 'tenement', 'high', 'hall', null])
  })

  it('builds each district the way it really is, and guesses only where the map was not read', () => {
    const flats = Array.from({ length: 400 }, (_, i) => ({ ...ordinary, x: 0.3 + 0.03 * (i % 20), z: -0.3 + 0.03 * Math.floor(i / 20), area: 700, long: 58, wide: 12, height: 15 }))
    const all = LOOKS.kraina.furnish({ ...land, districts: readDistricts(flats, land.block) })
    const built = all.filter((p) => ['panel', 'wall', 'front', 'shed'].includes(p.paint[0].name))
    const count = (kind: string) => built.filter((p) => p.kind === kind).length
    const flat = TOWN.block.variants.map((v) => v.form)
    for (const form of flat) expect(count(form)).toBeGreaterThan(5)
    const inside = built.filter((p) => p.x > 0.3 && p.x < 0.87 && p.z > -0.3 && p.z < 0.27)
    expect(new Set(inside.map((p) => p.kind))).toEqual(new Set(flat))
    const large = built.filter((p) => flat.includes(p.kind))
    for (const a of large) for (const b of built) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(0.015)
  })

  it('has different churches, always the same one in its place', () => {
    const sights = [[0.7, -0.4], [0.9, -0.4], [0.7, 0.3], [0.95, 0.3]].map(([share, z], i): Sight => ({ kind: 'church', name: 'a', x: (share - 0.5) * 2 * land.block.hx, z, rank: i, make: i === 3 ? 'eastern' : undefined }))
    const kinds = () => LOOKS.kraina.furnish({ ...land, sights }).filter((p) => p.stays).map((p) => p.kind)
    expect(kinds().sort()).toEqual(['church', 'churchBrick', 'churchEastern', 'churchTwin'])
    expect(kinds()).toEqual(kinds())
  })

  it('has trees in woods, houses in towns, only boats on water', () => {
    const houses = props.filter((p) => p.paint[0].name === 'wall')
    expect(houses.length).toBeGreaterThan(50)
    expect(houses.every((p) => u(p.x) > 0.59)).toBe(true)
    expect(props.length - houses.length).toBeGreaterThan(500)
    expect(props.filter((p) => p.kind !== 'boat' && u(p.x) > 0.41 && u(p.x) < 0.59 && p.z / land.block.hz / 2 + 0.5 < 0.88)).toEqual([])
  })

  it('keeps trees, houses and boats off a stream', () => {
    expect(props.some((p) => Math.abs(u(p.x) - 0.2) < 0.03)).toBe(true)
    expect(props.some((p) => Math.abs(u(p.x) - 0.2) < 0.006)).toBe(false)
  })

  it('sails boats on open water only', () => {
    const boats = props.filter((p) => p.kind === 'boat')
    expect(boats.length).toBeGreaterThan(0)
    expect(boats.length).toBeLessThanOrEqual(7)
    expect(boats.every((p) => u(p.x) > 0.41 && u(p.x) < 0.59)).toBe(true)
  })

  it('puts sights near their real places: a ship on water, the rest on land, clear of trees, houses and the ride', () => {
    const at = (kind: Sight['kind'], share: number, z: number): Sight => ({ kind, name: kind, x: (share - 0.5) * 2 * land.block.hx, z, rank: 1 })
    const asked = [at('sailship', 0.62, 0.45), at('castle', 0.8, 0.4), at('church', 0.2, -0.45), at('church', 0.21, -0.44)]
    const all = LOOKS.kraina.furnish({ ...land, sights: asked })
    const sights = all.filter((p) => p.stays)
    expect(sights.map((p) => p.kind.replace(/^church.*/, 'church'))).toEqual(['sailship', 'castle', 'church'])
    expect(u(sights[0].x)).toBeLessThan(0.6)
    for (const [i, s] of sights.entries()) {
      expect(Math.hypot(s.x - asked[i].x, s.z - asked[i].z)).toBeLessThan(0.15)
      for (const p of all) if (p !== s) expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeGreaterThanOrEqual(s.wide)
      for (let k = 0; k < land.line.length; k += 2) expect(Math.hypot(land.line[k] - s.x, land.line[k + 1] - s.z)).toBeGreaterThan(s.wide)
    }
  })

  it('tells a large castle, a small one and ruins apart by what is built there', () => {
    const at = (x: number, name: string, listed = true) => ({ kind: 'castle' as const, name, x, z: 0, rank: 1, listed })
    const found = [at(0, 'large'), at(0.2, 'same castle again'), at(1, 'small'), at(2, 'ruins'), at(3, 'only a name', false), at(4, 'in a town')]
    const town = Array.from({ length: 20 }, () => ({ ...ordinary, x: 4, z: 0.01, area: 200 }))
    const judged = judgeCastles(found, [{ ...ordinary, area: 5000 }, { ...ordinary, area: -900 }, { ...ordinary, x: 1, area: 1200 }, { ...ordinary, x: 2, area: 90 }, ...town], 1000)
    expect(judged.map((s) => [s.name, s.kind])).toEqual([['large', 'castle'], ['small', 'keep'], ['in a town', 'keep'], ['ruins', 'ruin']])
    expect(sightKind({ class: 'castle', subclass: 'ruins', name: 'Ruiny zamku' })).toBe('ruin')
  })

  it('takes a sight found in several tiles for one, and two of the same name far apart for two', () => {
    const at = (name: string, x: number, kind: Sight['kind'] = 'church', rank = 5): Sight => ({ kind, name, x, z: 0, rank })
    const found = [at('Kościół pw. Chrystusa Króla', 0), at('Kościół pw. Chrystusa Króla', 0.001), at('Chrystusa Króla', 0.02), at('Kościół pw. Chrystusa Króla', 3), at('Zamek', 1, 'tower'), at('Zamek', 1.01, 'ruin')]
    const merged = mergeSights(found, 1000)
    expect(merged.map((s) => [s.name, s.kind, s.x, s.also])).toEqual([['Zamek', 'ruin', 1.01, []], ['Chrystusa Króla', 'church', 0.02, ['Kościół pw. Chrystusa Króla']], ['Kościół pw. Chrystusa Króla', 'church', 3, []]])
    expect(mergeSights([...found].reverse(), 1000)).toEqual(merged)
  })

  it.each([
    ['Kościół pw. Chrystusa Króla', 'Chrystusa Króla'],
    ['Kościół rzymskokatolicki pw. św. Jana w Gdyni', 'Św. Jana'],
    ['Parafia Rzymskokatolicka pw. Św. Antoniego Padewskiego', 'Św. Antoniego Padewskiego'],
    ['Kościół św. Antoniego Padewskiego', 'Św. Antoniego Padewskiego'],
    ['Kościół Matki Boskiej Królowej Polski', 'Matki Boskiej Królowej Polski'],
    ['Kościół pw. Świętego Antoniego Padewskiego', 'Św. Antoniego Padewskiego'],
    ['Parafia Świętej Anny w Krakowie', 'Św. Anny'],
    ['Kościół pw. Świętej Rodziny', 'Świętej Rodziny'],
    ['Kościół Mariacki', 'Kościół Mariacki'],
    ['Kościół Mariacki w Krakowie', 'Kościół Mariacki w Krakowie'],
    ['Bazylika pw. Świętej Trójcy', 'Bazylika Świętej Trójcy'],
    ['Zamek Królewski na Wawelu', 'Zamek Królewski na Wawelu'],
    ['Wieża w Kolibkach', 'Wieża w Kolibkach'],
    ['Statek-muzeum "Dar Pomorza"', 'Dar Pomorza'],
    ['Orange Góra Donas', 'Orange Góra Donas'],
    ["St. Mary's Church", "St. Mary's Church"],
  ])('says %s as %s', (name, short) => expect(shortName(name)).toBe(short))

  it('writes the names of castles, ships and real towers only', () => {
    const named = (kind: Sight['kind'], name: string) => namedAtFirst({ kind, name })
    expect([named('castle', 'a'), named('keep', 'a'), named('ruin', 'a'), named('sailship', 'a'), named('tower', 'Wieża w Kolibkach')]).toEqual([true, true, true, true, true])
    expect([named('church', 'a'), named('tower', 'Kładka nad Estakadą'), named('tower', 'Orange Góra Donas')]).toEqual([false, false, false])
  })

  it('stands what was picked by hand past its limits, and moves nothing else for it', () => {
    const at = (share: number, z: number, rank: number): Sight => ({ kind: 'church', name: `church ${rank}`, x: (share - 0.5) * 2 * land.block.hx, z, rank })
    const sights = [at(0.7, -0.4, 1), at(0.92, -0.4, 2), at(0.7, 0.25, 3), at(0.92, 0.25, 4), at(0.81, -0.42, 5), at(0.82, 0.3, 6)]
    const towns = { ...land, sights }
    const pick = (rank: number, shown: boolean) => ({ name: `church ${rank}`, ...toWorld(land.block, sights[rank - 1].x, sights[rank - 1].z), shown })
    const names = (choices: Parameters<typeof LOOKS.kraina.sights>[1] = []) => LOOKS.kraina.sights(towns, choices).map((p) => p.sight!.name)
    const usual = LOOKS.kraina.sights(towns)
    expect(usual).toHaveLength(4)
    const extra = [1, 2, 3, 4, 5, 6].filter((r) => !names().includes(`church ${r}`))
    const more = LOOKS.kraina.sights(towns, extra.map((r) => pick(r, true)))
    expect(more.slice(0, 4)).toEqual(usual)
    expect(more).toHaveLength(6)
    const gone = Number(names()[0].slice(-1))
    expect(names([pick(gone, false)])).toEqual(names().slice(1))
    const list = sightsOf(towns, [pick(gone, false), pick(extra[0], true)])
    expect(list.filter((s) => s.usual)).toHaveLength(4)
    expect(list.map((s) => s.km)).toEqual(list.map((s) => s.km).sort((a, b) => a - b))
    expect(list.find((s) => s.name === `church ${gone}`)).toMatchObject({ usual: true, standing: false, kind: 'church' })
    expect(list.find((s) => s.name === `church ${extra[0]}`)).toMatchObject({ usual: false, standing: true })
  })

  describe('the few that stand at first', () => {
    const at = (kind: Sight['kind'], name: string, share: number, z: number): Sight => ({ kind, name, x: (share - 0.5) * 2 * land.block.hx, z, rank: 1 })
    const sights = [
      at('castle', 'castle', 0.65, -0.65), at('keep', 'keep', 0.9, -0.65), at('ruin', 'ruin', 0.65, 0.65), at('tower', 'Wieża', 0.9, 0.6), at('tower', 'Widok', 0.78, -0.5),
      at('church', 'church 1', 0.7, -0.3), at('church', 'church 2', 0.92, -0.3), at('church', 'church 3', 0.7, 0.3), at('church', 'church 4', 0.92, 0.3), at('church', 'church 5', 0.81, 0.45),
    ]
    const full = { ...land, sights }
    const pick = (name: string, over: { shown?: boolean; labelled?: boolean; text?: string }) => {
      const { x, z } = sights.find((s) => s.name === name)!
      return { name, ...toWorld(land.block, x, z), ...over }
    }
    const names = (choices: Parameters<typeof LOOKS.kraina.sights>[1] = []) => LOOKS.kraina.sights(full, choices).map((p) => p.sight!.name)
    const off = prominentSights(full).map((p) => p.sight!.name).filter((n) => !names().includes(n))

    it('are six, castles and towers before churches, and no mere viewpoint, in every look', () => {
      expect(names()).toHaveLength(6)
      expect(names().slice(0, 4)).toEqual(['castle', 'keep', 'ruin', 'Wieża'])
      expect(names().slice(4).every((n) => n.startsWith('church'))).toBe(true)
      expect(off).toContain('Widok')
      for (const look of ['real', 'origami'] as const) expect(LOOKS[look].sights(full).map((p) => p.sight!.name)).toEqual(names())
    })

    it('keep what an older project decided', () => {
      const [first] = names()
      const church = off.find((n) => n.startsWith('church'))!
      expect(names([pick(first, { shown: false })])).toEqual(names().slice(1))
      for (const choice of [{ shown: true }, { text: 'Mój kościół' }, { labelled: true }]) expect(names([pick(church, choice)])).toContain(church)
      expect(names([pick(church, { shown: false, text: 'a' })])).toEqual(names())
      expect(sightsOf(full, [pick(church, { text: 'a' })]).find((s) => s.name === church)).toMatchObject({ usual: false, prominent: true, standing: true })
    })

    it('stay where they are when others are ticked later', () => {
      const extra = sights.map((s) => s.name).find((n) => !prominentSights(full).some((p) => p.sight!.name === n))!
      const where = (choices: Parameters<typeof LOOKS.kraina.sights>[1]) => new Map(LOOKS.kraina.sights(full, choices).map((p) => [p.sight!.name, [p.x, p.z]]))
      const before = where([pick(extra, { shown: true })])
      const after = where([pick(extra, { shown: true }), ...off.map((n) => pick(n, { shown: true }))])
      expect(before.has(extra)).toBe(true)
      expect(after.size).toBe(before.size + off.length)
      for (const [name, place] of before) expect(after.get(name)).toEqual(place)
    })
  })

  it('says when there is no room for a sight', () => {
    const wet: Land = { ...land, cover: { ...land.cover, data: land.cover.data.map((_, i) => (i % 4 === WATER ? 255 : 0)) }, sights: [{ kind: 'castle', name: 'a', x: 0.5, z: 0.4, rank: 1 }] }
    expect(sightsOf(wet, [{ name: 'a', ...toWorld(land.block, 0.5, 0.4), shown: true }])).toMatchObject([{ usual: false, standing: false }])
  })

  it('knows a sight from an ordinary place', () => {
    const kind = (c: string, subclass: string, name?: string) => sightKind({ class: c, subclass, name })
    expect(kind('museum', 'museum', 'Dar Pomorza')).toBe('sailship')
    expect(kind('castle', 'castle', 'Zamek w Malborku')).toBe('castle')
    expect(kind('attraction', 'attraction', 'Zamek Królewski na Wawelu')).toBe('castle')
    expect(kind('place_of_worship', 'christian', 'Kościół pw. Świętego Mikołaja')).toBe('church')
    expect(kind('attraction', 'viewpoint', 'Góra Donas')).toBe('tower')
    expect([kind('castle', 'castle', 'Pałac Biskupi'), kind('castle', 'ruins', 'Dawna strzelnica'), kind('place_of_worship', 'christian', 'Kaplica cmentarna'), kind('playground', 'playground', 'Labirynt/Zamek'), kind('shop', 'ticket', 'Kasa ORP Błyskawica'), kind('castle', 'castle')]).toEqual([null, null, null, null, null, null])
  })

  it('keeps off the ride and inside the block', () => {
    for (const p of props) {
      let d = Infinity
      for (let i = 0; i < land.line.length; i += 2) d = Math.min(d, Math.hypot(land.line[i] - p.x, land.line[i + 1] - p.z))
      expect(d).toBeGreaterThanOrEqual(0.0239)
      expect(Math.abs(p.x) < land.block.hx && Math.abs(p.z) < land.block.hz).toBe(true)
    }
  })
})

it.each(Object.values(LOOKS))('$id has a colour for day and night for everything it paints, and a form for all it places', ({ palette, ground, extra, furnish, forms }) => {
  const props = furnish(madeUpLand())
  for (const colours of Object.values(palette)) {
    expect(Object.keys(colours)).toEqual(expect.arrayContaining([...new Set(props.flatMap((p) => p.paint.map((c) => c.name))), ...ground.colours, ...extra, 'trunk', 'glass', 'darkGlass']))
  }
  for (const name of ground.colours) expect(palette.day[name].length).toBe(palette.night[name].length)
  expect(Object.keys(forms).sort()).toEqual(Object.keys(LOOKS.kraina.forms).sort())
})

describe('the realistic look', () => {
  const land = madeUpLand()
  const raised = (trees = 1, over: Partial<Land> = {}) => LOOKS.real.heights!({ ...land, ...over }, { trees, sights: [] })
  const lifted = (grid: Land['heights'], base = heights) => grid.data.reduce((n, h, i) => n + Number(h > base.data[i] + 1e-3), 0)
  const heights = { cols: 200, rows: Math.round(200 * land.block.hz), channels: 1, data: new Float32Array(200 * Math.round(200 * land.block.hz)) }

  it('raises the woods alone, the same way every time, and fewer trees when asked', () => {
    const woods = raised(1, { heights })
    expect(raised(1, { heights })).toEqual(woods)
    for (let j = 0; j < heights.rows; j += 7) for (let i = 90; i < heights.cols; i++) expect(woods.data[j * heights.cols + i]).toBe(0)
    const [half, all] = [lifted(raised(0.5, { heights })), lifted(woods)]
    expect(half / all).toBeCloseTo(0.5, 1)
    expect(lifted(raised(0, { heights }))).toBe(0)
    expect(Math.max(...raised(2, { heights }).data)).toBeGreaterThan(Math.max(...woods.data))
    expect(Math.max(...heights.data)).toBe(0)
  })

  it('leaves the ride and the sights in the open', () => {
    const way = { ...land.ways, data: land.ways.data.map((v, i) => (i % 4 === 1 ? 255 : v)) }
    expect(lifted(raised(1, { heights, ways: way }))).toBe(0)
    const sight = { kind: 'castle' as const, name: 'a', x: -0.6, z: 0.35, rank: 1 }
    const [castle] = LOOKS.real.sights({ ...land, sights: [sight as Sight] })
    const grid = raised(1, { heights, sights: [sight as Sight] })
    const [i, j] = [Math.round((castle.x / land.block.hx / 2 + 0.5) * (heights.cols - 1)), Math.round((castle.z / land.block.hz / 2 + 0.5) * (heights.rows - 1))]
    expect(grid.data[j * heights.cols + i]).toBe(0)
  })

  it('takes a photo as sharp as its ground, and lifts a dark one without looking at the water', () => {
    expect(photoZoom({ ...land.block, unit: 12 / 2 ** 14 / 2 }, 3072)).toBe(14)
    expect(photoZoom({ ...land.block, unit: 1e-6 }, 3072)).toBe(17)
    const photo = (grey: number, wet = grey) => ({ cols: 200, rows: 150, channels: 4, data: Uint8Array.from({ length: 200 * 150 * 4 }, (_, i) => ((i >> 2) % 200 > 78 && (i >> 2) % 200 < 122 ? wet : grey)) })
    expect(toneOf(photo(40), land.cover)).toBeLessThan(toneOf(photo(70), land.cover))
    expect(toneOf(photo(79), land.cover)).toBeCloseTo(1, 1)
    expect(toneOf(photo(70, 0), land.cover)).toBe(toneOf(photo(70), land.cover))
  })
})

describe('Origami', () => {
  const land = madeUpLand()
  const { hx, hz } = land.block
  const folded = LOOKS.origami.fold!(land)
  const { corners, heights, sheets } = folded

  it('folds the whole block, with no hole and no face over another', () => {
    let area = 0
    for (let i = 0; i < corners.length; i += 9) {
      const [ax, az, , bx, bz, , cx, cz] = corners.subarray(i, i + 9)
      const twice = (bx - ax) * (cz - az) - (cx - ax) * (bz - az)
      expect(Math.abs(twice)).toBeGreaterThan(0)
      area += Math.abs(twice) / 2
    }
    expect(area).toBeCloseTo(4 * hx * hz, 3)
    expect(LOOKS.origami.fold!(madeUpLand())).toEqual(folded)
  })

  it('gives the heights of its faces to whatever stands on them', () => {
    for (let i = 0; i < corners.length; i += 9) {
      const [ax, az, ay, bx, bz, by, cx, cz, cy] = corners.subarray(i, i + 9)
      const range = Math.max(ay, by, cy) - Math.min(ay, by, cy)
      expect(Math.abs(landAt(land, heights, (ax + bx + cx) / 3, (az + bz + cz) / 3) - (ay + by + cy) / 3)).toBeLessThanOrEqual(0.02 * range + 0.01)
    }
    expect(sheets.length / 4).toBe(corners.length / 9)
  })

  it('leaves no gap between the land and its walls', () => {
    const wall = ledgeGeometry(land, folded, LOOKS.origami.ledges!, land.metre).getAttribute('position')
    const tops = new Set(Array.from({ length: wall.count }, (_, i) => [wall.getX(i), wall.getZ(i), wall.getY(i)].map((v) => v.toFixed(5)).join()))
    for (let i = 0; i < corners.length; i += 3) {
      if (Math.abs(Math.abs(corners[i]) - hx) > 1e-5 && Math.abs(Math.abs(corners[i + 1]) - hz) > 1e-5) continue
      expect(tops).toContain([corners[i], corners[i + 1], corners[i + 2] * land.metre].map((v) => v.toFixed(5)).join())
    }
  })

  it('lays the ride straight between its corners, close to where it was', () => {
    const line = bent(land.line)
    expect(line.length).toBe(land.line.length)
    const last = line.length - 2
    expect([line[0], line[1], line[last], line[last + 1]]).toEqual([land.line[0], land.line[1], land.line[last], land.line[last + 1]])
  })
})

it('the camera stands back just enough for the whole block, from every side', () => {
  const extent = { hx: 1, hz: 0.7, top: 0.2, base: -0.4 }
  for (const pitch of [20, 40, 85]) {
    const near = fitDistance(extent, pitch, 0.8)
    expect(near).toBeGreaterThan(Math.hypot(1, 0.7) / (Math.tan((FOV * Math.PI) / 360) * 0.8))
    expect(near).toBeLessThan(12)
    expect(fitDistance(extent, pitch, 1.6)).toBeLessThanOrEqual(near)
  }
})

it('the lamps of each round give the light of the sun and the sky', () => {
  const rig = LOOKS.kraina.light.day
  const all = Array.from({ length: ROUND * 25 }, (_, i) => lampAt(i, rig))
  expect(all.every(({ to }) => Math.abs(Math.hypot(...to) - 1) < 1e-9 && to[1] > 0)).toBe(true)
  const mean = all.reduce((s, l) => s + l.light[0], 0) / all.length
  expect(mean).toBeCloseTo(rig.sunLight[0] + rig.skyLight[0] * 2)
})

describe('the names of sights', () => {
  const tag = { w: 120, h: 34, top: { x: 500, y: 400 }, foot: { x: 500, y: 450 } }
  const around = (over: Partial<Around> = {}): Around => ({ taken: [], picture: { w: 1000, h: 800 }, ride: [], sights: [], u: 1, ...over })
  const row = (y: number) => Array.from({ length: 200 }, (_, i) => [i * 5, y]).flat()

  it('stand over a sight, and under it where they would cover the ride', () => {
    expect(placeTag(tag, around())).toMatchObject({ under: false, x: 440 })
    expect(placeTag(tag, around({ ride: row(375) }))).toMatchObject({ under: true, x: 440 })
  })

  it('keep their beaks off a board too', () => {
    // Between the sight and the place a little farther off.
    const board = { x: 380, y: 384, w: 240, h: 12 }
    const placed = placeTag(tag, around({ taken: [board] }))!
    const beak = beakOf(placed, 1)
    expect(beak.y >= board.y + board.h || beak.y + beak.h <= board.y).toBe(true)
    expect(placeTag(tag, around({ taken: [board, { x: 380, y: 455, w: 240, h: 10 }] }))).toBeNull()
  })

  it('never cover a board, another name or the edge, and give way where there is no room', () => {
    const board = { x: 430, y: 340, w: 90, h: 50 }
    const placed = placeTag(tag, around({ taken: [board] }))!
    expect(placed.x >= board.x + board.w || placed.y >= board.y + board.h || placed.y + placed.h <= board.y).toBe(true)
    expect(placeTag({ ...tag, top: { x: 20, y: 400 }, foot: { x: 20, y: 450 } }, around())!.x).toBeGreaterThan(0)
    expect(placeTag(tag, around({ taken: [{ x: 300, y: 200, w: 400, h: 400 }] }))).toBeNull()
  })
})
