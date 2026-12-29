import { describe, expect, it } from 'vitest'
import { fitMercator, mercatorX, mercatorY } from '../../utils/gpx'
import { DEFAULT_MAP, needsSketchExtras, SKETCH_EXTRAS } from '../../core/model/map'
import type { Pt } from '../../utils/pen'
import { areaTiles, emptyExtras, readDetail, type SketchExtras } from './sketch/extras'
import { placeNames, overlaps } from './sketch/names'
import { rasterise, sketchScene } from './sketch/scatter'
import { findTops, slopeTint, type TerrainGrid } from './sketch/terrain'
import { sketchBbox } from './sketch/bbox'
import type { TileLayers } from './sketch/tiles'
import { freestBox } from './sketch/corner'
import { creditFor } from './model/styles'

const grid = (cols: number, height: (x: number, y: number) => number): TerrainGrid => ({
  cols,
  rows: cols,
  data: Float32Array.from({ length: cols * cols }, (_, i) => height(i % cols, Math.floor(i / cols))),
  x0: 0,
  y0: 0,
  x1: 1,
  y1: 1,
})
const cone = (cx: number, cy: number, top: number) => (x: number, y: number) => Math.max(0, top - Math.hypot(x - cx, y - cy) * 25)

describe('which summits are drawn', () => {
  it('finds each mountain once, the highest first', () => {
    const tops = findTops(grid(200, (x, y) => 500 + Math.max(cone(50, 60, 900)(x, y), cone(150, 140, 600)(x, y))))
    expect(tops).toHaveLength(2)
    expect(tops[0].ele).toBeGreaterThan(tops[1].ele)
    expect(tops[0].x).toBeCloseTo(50.5 / 200, 2)
    expect(tops[1].y).toBeCloseTo(140.5 / 200, 2)
  })

  it('draws no mountains and no warm slopes on level ground', () => {
    const flat = grid(200, (x, y) => 120 + 12 * Math.sin(x / 7) * Math.cos(y / 9))
    expect(findTops(flat)).toEqual([])
    expect(slopeTint(flat)).toBeNull()
  })

  it('shades only the higher part of hilly ground', () => {
    const tint = slopeTint(grid(100, (x) => x * 10))!
    expect(tint.alpha[50 * 100 + 5]).toBe(0)
    expect(tint.alpha[50 * 100 + 95]).toBeGreaterThan(200)
  })
})

describe('where names go', () => {
  const options = { size: 40, slideWidth: 1000, height: 1000, limit: 9, gap: 50, measure: (name: string) => name.length * 18 }
  const wish = (name: string, x: number, y: number) => ({ name, at: [x, y] as Pt, offsets: [[0, 40], [0, -20]] as Pt[] })

  it('never lets two names touch, taking the second spot or leaving one out', () => {
    const placed = placeNames([wish('Świnica', 500, 500), wish('Kościelec', 560, 500), wish('Kasprowy', 500, 470)], [{ x0: 0, y0: 0, x1: 200, y1: 200 }], options)
    expect(placed.map((p) => p.name)).toContain('Świnica')
    for (const a of placed) for (const b of placed) if (a !== b) expect(overlaps(a.box, b.box)).toBe(false)
  })

  it('keeps a name on its slide and off what is already there', () => {
    expect(placeNames([wish('Świnica', 990, 500)], [], options)).toEqual([])
    expect(placeNames([wish('Świnica', 100, 100)], [{ x0: 0, y0: 0, x1: 400, y1: 400 }], options)).toEqual([])
  })
})

const route = Array.from({ length: 50 }, (_, i) => ({ lat: 49.2 + i * 0.001, lon: 20 + i * 0.001, ele: 0, time: null }))
const bbox = sketchBbox(route)
const fit = fitMercator(route, 1080, 1350)
const flatRoute = route.map((p): Pt => [(mercatorX(p.lon) - fit.x0) * fit.scale, (mercatorY(p.lat) - fit.y0) * fit.scale])

function country(): SketchExtras {
  const [s, w, n, e] = bbox
  const square: [number, number][] = [[w, s], [e, s], [e, n], [w, n], [w, s]]
  return {
    ...emptyExtras(bbox),
    wood: [[square]],
    tops: [0.3, 0.301, 0.6].map((k, i) => ({ x: mercatorX(w + (e - w) * k), y: mercatorY(s + (n - s) * k), ele: 2000 - i * 100, relief: 600 })),
  }
}

describe('the drawn country', () => {
  it('is the same every time, and another seed scatters it otherwise', () => {
    const scene = sketchScene(country(), fit, flatRoute, 1080, 7)
    expect(sketchScene(country(), fit, flatRoute, 1080, 7)).toEqual(scene)
    expect(sketchScene(country(), fit, flatRoute, 1080, 8).trees).not.toEqual(scene.trees)
  })

  it('keeps mountains apart and the forest off the route', () => {
    const scene = sketchScene(country(), fit, flatRoute, 1080, 7)
    expect(scene.peaks).toHaveLength(2)
    expect(scene.trees.length).toBeGreaterThan(200)
    const nearest = Math.min(...scene.trees.map((t) => Math.min(...flatRoute.map((p) => Math.hypot(p[0] - t.at[0], p[1] - t.at[1])))))
    expect(nearest).toBeGreaterThan(12)
  })

  it('mixes the forest about half and half, in patches that stay put', () => {
    const { trees } = sketchScene(country(), fit, flatRoute, 1080, 7)
    const leafy = trees.filter((t) => t.leafy).length / trees.length
    expect(leafy).toBeGreaterThan(0.4)
    expect(leafy).toBeLessThan(0.6)
    const nearest = (i: number) => trees.reduce((best, t, j) => (j !== i && Math.hypot(t.at[0] - trees[i].at[0], t.at[1] - trees[i].at[1]) < Math.hypot(trees[best].at[0] - trees[i].at[0], trees[best].at[1] - trees[i].at[1]) ? j : best), i ? 0 : 1)
    const alike = trees.filter((t, i) => trees[nearest(i)].leafy === t.leafy).length / trees.length
    expect(alike).toBeGreaterThan(0.75)
  })

  it('leaves the holes of a forest bare', () => {
    const ring = (a: number, b: number): Pt[] => [[a, a], [b, a], [b, b], [a, b]]
    const mask = rasterise([[ring(0, 100), ring(40, 60)]], { x0: 0, y0: 0, x1: 100, y1: 100 }, 2)
    expect(mask.at([20, 20])).toBe(true)
    expect(mask.at([50, 50])).toBe(false)
    expect(mask.at([200, 50])).toBe(false)
  })
})

describe('the closer tiles', () => {
  it('stays within its budget of tiles', () => {
    for (const area of [bbox, [49, 14, 55, 24] as [number, number, number, number]]) {
      const r = areaTiles(area, 13, 64)
      expect((r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1)).toBeLessThanOrEqual(64)
    }
  })

  it('reads forests, lakes without the tile’s cut edge, streams and named peaks', () => {
    const layers = {
      landcover: [{ properties: { class: 'wood' }, geometry: [[[0, 0], [10, 0], [10, 10], [0, 0]]] }, { properties: { class: 'grass' }, geometry: [[[0, 0], [9, 0], [9, 9], [0, 0]]] }],
      water: [{ properties: { class: 'lake' }, geometry: [[[-64, 100], [500, 100], [500, 900], [-64, 900], [-64, 100]]] }],
      waterway: [{ properties: { class: 'stream' }, geometry: [[[0, 0], [100, 100]]] }, { properties: { class: 'ditch' }, geometry: [[[0, 0], [100, 100]]] }],
      mountain_peak: [
        { properties: { class: 'peak', name: 'Świnica', ele: 2301 }, geometry: [[[10, 10]]] },
        { properties: { class: 'saddle', name: 'Zawrat', ele: 2159 }, geometry: [[[20, 20]]] },
      ],
    }
    const tile = {
      layers: Object.fromEntries(
        Object.entries(layers).map(([name, features]) => [name, { length: features.length, extent: 4096, feature: (i: number) => ({ type: 1, ...features[i], loadGeometry: () => features[i].geometry.map((l) => l.map(([x, y]) => ({ x, y }))) }) }]),
      ),
    } as TileLayers
    const into = emptyExtras(bbox)
    readDetail(tile, { z: 1, x: 1, y: 0 }, into)
    expect(into.wood).toHaveLength(1)
    expect(into.streams).toHaveLength(1)
    expect(into.summits.map((s) => s.name)).toEqual(['Świnica'])
    // Three sides are shore; nothing is drawn along or past the tile's left edge.
    expect(into.sea).toEqual([])
    const xs = into.lakes[0].shores.flat().map(([lon]) => lon)
    expect(Math.min(...xs)).toBeCloseTo(0)
    expect(into.lakes[0].shores.flat()).toHaveLength(4)
  })
})

describe('saved sketches', () => {
  it('have none of the drawings until a sketch is chosen anew', () => {
    expect(needsSketchExtras(DEFAULT_MAP.sketch)).toBe(false)
    expect(needsSketchExtras({ ...DEFAULT_MAP.sketch, ...SKETCH_EXTRAS })).toBe(true)
  })

  it('keep conifers: no kind of forest is set, not even for a new sketch', () => {
    expect(DEFAULT_MAP.sketch.trees).toBeUndefined()
    expect('trees' in SKETCH_EXTRAS).toBe(false)
  })

  it('credit the elevation data only when it is drawn from', () => {
    const settings = { styleId: 'liberty', hillshade: false, kind: 'sketch' as const }
    expect(creditFor({ ...settings, sketch: DEFAULT_MAP.sketch })).not.toContain('Terrarium')
    expect(creditFor({ ...settings, sketch: { ...DEFAULT_MAP.sketch, peaks: true } })).toContain('Terrarium')
  })
})

describe('where the wind rose stands', () => {
  const corner = (x: number, y: number) => ({ x0: x, y0: y, x1: x + 100, y1: y + 100 })
  const corners = [corner(900, 900), corner(0, 900), corner(900, 0), corner(0, 0)]

  it('keeps the first corner while it is free, else takes the next free one', () => {
    expect(freestBox(corners, [[500, 500], [600, 600]], [], 10)).toBe(0)
    expect(freestBox(corners, [[500, 500], [1000, 1000]], [], 10)).toBe(1)
  })

  it('takes the least covered corner when none is free, never one over the finish', () => {
    const through: Pt[] = [[0, 950], [1000, 950], [1000, 50], [0, 50], [0, 20], [60, 20]]
    expect(freestBox(corners, through, [corner(950, 40)], 10)).not.toBe(2)
    expect(freestBox([corners[0], corners[1]], [[900, 950], [1000, 950], [1000, 990], [50, 950]], [], 10)).toBe(1)
  })
})
