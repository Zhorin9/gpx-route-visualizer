import { describe, expect, it } from 'vitest'
import type { TileLayers } from '../map/sketch/tiles'
import { fitRoute } from './data/block'
import { KINDS } from './data/districts'
import { LANDMARKS, landmarkOf, pickVariant, TOWN, type LandmarkKind } from './data/kinds'
import { BUILT, type Land, WATER } from './data/land'
import { readPlaces, type Place } from './data/places'
import { LOOKS } from './looks'

const rows = [...Object.values(LANDMARKS), ...Object.values(TOWN)]
const FORMS = new Set(Object.values(LANDMARKS).flatMap((r) => r.variants.map((v) => v.form)))
const formsOf = (kind: LandmarkKind) => LANDMARKS[kind].variants.map((v) => v.form)

// A town with the sea in the west.
function madeUpLand(over: { places?: Place[]; sights?: Land['sights']; slope?: number } = {}): Land {
  const { block, line } = fitRoute([{ lat: 50, lon: 15 }, { lat: 50.05, lon: 15.1 }, { lat: 50, lon: 15.2 }])
  const [cols, r] = [200, Math.round(200 * block.hz)]
  const grid = (dot: (u: number) => number[]) => ({ cols, rows: r, channels: 4, data: Uint8Array.from(Array.from({ length: cols * r }, (_, i) => dot((i % cols) / (cols - 1))).flat()) })
  const cover = grid((u) => Array.from({ length: 4 }, (_, k) => (k === (u < 0.3 ? WATER : BUILT) ? 255 : 0)))
  return {
    block, line, cover, low: 100, metre: 0.001, towns: [], sights: over.sights ?? [], places: over.places ?? [],
    districts: { cols: 2, rows: 2, channels: KINDS.length, data: new Float32Array(4 * KINDS.length) },
    heights: { cols: 2, rows: 2, channels: 1, data: Float32Array.from([0, 0, 0, 0]) }, ways: grid(() => [0, 0, 0, over.slope ?? 0]), streams: { cols: 2, rows: 2, channels: 1, data: new Uint8Array(4) },
  }
}

const at = (kind: string, x: number, z: number, weight = 0) => ({ kind, x, z, weight }) as Place
const many = (Object.keys(LANDMARKS) as LandmarkKind[]).flatMap((kind, k) => Array.from({ length: 30 }, (_, i) => at(kind, -0.9 + ((i * 7 + k) % 30) * 0.06, -0.55 + ((i * 11 + k * 3) % 23) * 0.05)))
const landmarks = (land: Land, look: keyof typeof LOOKS = 'kraina', houses = 1) => LOOKS[look].furnish(land, { trees: 0, houses }).filter((p) => FORMS.has(p.kind))

describe('the table of kinds', () => {
  it('has a form and colours in every look for every variant', () => {
    for (const { forms, palette } of Object.values(LOOKS)) {
      for (const v of rows.flatMap((r) => r.variants)) {
        expect(forms).toHaveProperty(v.form)
        for (const colours of Object.values(palette)) expect(Object.keys(colours)).toEqual(expect.arrayContaining([...v.colours]))
      }
    }
  })

  it('makes forms with windows to light, that stand on the ground and are as tall as they say', () => {
    for (const { forms } of Object.values(LOOKS)) {
      for (const v of rows.flatMap((r) => r.variants)) {
        const form = forms[v.form]()
        form.computeBoundingBox()
        const { min, max } = form.boundingBox!
        expect(Number.isFinite(min.x + max.x)).toBe(true)
        expect(min.y).toBeLessThan(0)
        // A works hall is as tall as its roof, not as its chimney.
        if (v.form !== 'hall') expect(Math.abs(max.y / v.tall - 1), v.form).toBeLessThan(0.2)
        const paint = form.getAttribute('paint')
        expect(Array.from({ length: paint.count }, (_, i) => paint.getZ(i)).some((pane) => pane > 0), v.form).toBe(v.form !== 'store' || forms === LOOKS.origami.forms)
      }
    }
  })

  it('always has something to pick, in the city and out of it, about as often as it says', () => {
    for (const { variants } of rows) for (const city of [true, false]) for (const n of [0, 0.5, 0.9999]) expect(pickVariant(variants, n, city)).toBeDefined()
    const picked = Array.from({ length: 1000 }, (_, i) => pickVariant(TOWN.house.variants, i / 1000)!.form)
    expect(picked.filter((f) => f === 'house').length).toBeCloseTo(450, -1)
    expect(pickVariant([], 0.5)).toBeUndefined()
  })
})

describe('single buildings of the map', () => {
  it('are the same ones in the same places every time', () => {
    const all = landmarks(madeUpLand({ places: many }))
    expect(new Set(all.map((p) => p.kind)).size).toBeGreaterThan(8)
    expect(landmarks(madeUpLand({ places: [...many].reverse() }))).toEqual(all)
  })

  it('leave out what is not in the table', () => {
    const land = madeUpLand({ places: [at('volcano', 0.5, 0.3), at('constructor', 0.4, 0.3), at('school', 0.5, 0.3)] })
    expect(landmarks(land).map((p) => p.kind)).toHaveLength(1)
    expect([landmarkOf('volcano'), landmarkOf('constructor')]).toEqual([undefined, undefined])
  })

  it.each(['real', 'kraina', 'origami'] as const)('stand clear of the ride, the water, the sights and each other: %s', (look) => {
    const land = madeUpLand({ places: many, sights: [{ kind: 'castle', name: 'a', x: 0.6, z: 0.3, rank: 1 }] })
    const all = LOOKS[look].furnish(land)
    const own = all.filter((p) => FORMS.has(p.kind))
    expect(own.length).toBeGreaterThan(8)
    expect(all.filter((p) => p.sight)).toEqual(LOOKS[look].sights(land))
    for (const p of own) {
      for (let i = 0; i < land.line.length; i += 2) expect(Math.hypot(land.line[i] - p.x, land.line[i + 1] - p.z)).toBeGreaterThan(p.wide)
      expect(p.x / land.block.hx / 2 + 0.5).toBeGreaterThan(0.3)
      for (const o of all) if (o !== p) expect(Math.hypot(o.x - p.x, o.z - p.z)).toBeGreaterThan(p.wide)
    }
  })

  it('stay few, and none stands on a steep slope or where no houses are wanted', () => {
    const all = landmarks(madeUpLand({ places: many }))
    for (const kind of Object.keys(LANDMARKS) as LandmarkKind[]) expect(all.filter((p) => formsOf(kind).includes(p.kind)).length).toBeLessThanOrEqual(LANDMARKS[kind].most)
    expect(landmarks(madeUpLand({ places: many, slope: 200 }))).toEqual([])
    expect(landmarks(madeUpLand({ places: many }), 'kraina', 0)).toEqual([])
  })

  it('turn a crane to the water', () => {
    const [crane] = landmarks(madeUpLand({ places: [at('harbour', -0.33, 0.3)] }))
    expect(Math.cos(crane.turn)).toBeLessThan(-0.9)
  })
})

describe('reading the map', () => {
  const layer = (features: [Record<string, unknown>, number[][]][]) => ({ length: features.length, extent: 1000, feature: (i: number) => ({ type: 1, properties: features[i][0], loadGeometry: () => [features[i][1].map(([x, y]) => ({ x, y }))] }) })
  const box = (x: number, y: number, w: number, h = w) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
  const read = (layers: Record<string, ReturnType<typeof layer>>) => readPlaces({ layers } as unknown as TileLayers, (x, y) => [x, y], 1000).map((p) => p.kind)

  it('tells the kinds apart and leaves the rest', () => {
    expect(read({ poi: layer([[{ class: 'railway', subclass: 'station' }, [[10, 10]]], [{ class: 'railway', subclass: 'tram_stop' }, [[10, 10]]], [{ class: 'lodging', subclass: 'alpine_hut' }, [[10, 10]]], [{ class: 'lodging', subclass: 'hotel' }, [[10, 10]]], [{ class: 'fire_station' }, [[10, 10]]], [{}, [[10, 10]]]]) })).toEqual(['station', 'hut', 'fire'])
    expect(read({})).toEqual([])
  })

  it('counts what lies past the edge of the tile only once', () => {
    expect(read({ poi: layer([[{ class: 'fire_station' }, [[1005, 10]]]]) })).toEqual([])
  })

  it('takes only large enough grounds', () => {
    expect(read({ landuse: layer([[{ class: 'stadium' }, box(100, 100, 120)], [{ class: 'stadium' }, box(400, 100, 40)], [{ class: 'school' }, box(600, 600, 60)]]) })).toEqual(['stadium', 'school'])
  })

  it('takes industry for a harbour only by the sea', () => {
    const industry = (water: string) => read({ landuse: layer([[{ class: 'industrial' }, box(300, 300, 200)]]), water: layer([[{ class: water }, box(0, 0, 280, 1000)]]) })
    expect(new Set(industry('ocean'))).toEqual(new Set(['harbour']))
    expect(industry('river')).toEqual([])
  })

  it('takes what is high and thin for a chimney only within industry', () => {
    const with_ = (use: string, height: number, side: number) => read({ building: layer([[{ render_height: height }, box(300, 300, side)]]), landuse: layer([[{ class: use }, box(200, 200, 300)]]) })
    expect([with_('industrial', 120, 8), with_('commercial', 120, 8), with_('industrial', 20, 8), with_('industrial', 120, 40)]).toEqual([['plant'], [], [], []])
  })
})
