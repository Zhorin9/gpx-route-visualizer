import { describe, expect, it, vi } from 'vitest'
import { applyTransform, pointAt } from '../../utils/geometry'
import { fitMercator, mercatorX, mercatorY, projectWithFit } from '../../utils/gpx'
import { mapCamera, type MapCamera } from './model/placement'
import { DEFAULT_BORDERS } from '../../core/model/borders'
import { buildStyle, creditFor, creditShown, withBorderScale, type StyleJson } from './model/styles'
import { paletteFrom } from '../../core/model/mapColors'
import type { GpxPoint, RouteTransform } from '../../types'

const at = (lat: number, lon: number): GpxPoint => ({ lat, lon, ele: 0, time: null })
const GDANSK = at(54.352, 18.6466)
const ISTANBUL = at(41.0082, 28.9784)
const TROMSO = at(69.6496, 18.956)

// Where MapLibre draws a place: offset from the centre in world pixels, turned by the bearing
// (a positive bearing turns the map anticlockwise), around the middle of a w × h map.
function onMap(p: GpxPoint, cam: MapCamera, w: number, h: number) {
  const world = 512 * 2 ** cam.zoom
  const dx = (mercatorX(p.lon) - mercatorX(cam.center[0])) * world
  const dy = (mercatorY(p.lat) - mercatorY(cam.center[1])) * world
  const rad = (-cam.bearing * Math.PI) / 180
  return { x: w / 2 + dx * Math.cos(rad) - dy * Math.sin(rad), y: h / 2 + dx * Math.sin(rad) + dy * Math.cos(rad) }
}

describe('map under the route', () => {
  const route = [GDANSK, ISTANBUL, TROMSO]
  const fit = fitMercator(route, 1080, 1920)
  const flat = projectWithFit(route, fit)
  const transforms: RouteTransform[] = [
    { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
    { x: 120, y: -80, scaleX: 1.6, scaleY: 1.6, rotation: 25 },
    { x: 900, y: 300, scaleX: 0.7, scaleY: 0.7, rotation: -110 },
  ]

  it('puts every place of the route on the same pixel of the map, also turned and scaled', () => {
    for (const t of transforms) {
      for (const pixel of [1, 0.4, 2]) {
        const cam = mapCamera(fit, t, { x: 540, y: 960 }, pixel)
        route.forEach((p, i) => {
          const line = applyTransform(pointAt(flat, i), t)
          const map = onMap(p, cam, 1080 * pixel, 1920 * pixel)
          expect(Math.abs(map.x - line.x * pixel)).toBeLessThan(1)
          expect(Math.abs(map.y - line.y * pixel)).toBeLessThan(1)
        })
      }
    }
  })

  it('centres a later slide of a carousel on its own middle', () => {
    const t = transforms[1]
    const cam = mapCamera(fit, t, { x: 1620, y: 960 })
    const line = applyTransform(pointAt(flat, 1), t)
    const map = onMap(ISTANBUL, cam, 1080, 1920)
    expect(Math.abs(map.x + 1080 - line.x)).toBeLessThan(1)
    expect(Math.abs(map.y - line.y)).toBeLessThan(1)
  })
})

describe('map style', () => {
  const base: StyleJson = {
    version: 8,
    sources: { openmaptiles: {}, ne2_shaded: {} },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#fff' } },
      { id: 'relief', type: 'raster', source: 'ne2_shaded' },
      { id: 'water', type: 'fill', 'source-layer': 'water', paint: { 'fill-color': '#00f' } },
      { id: 'road', type: 'line', 'source-layer': 'transportation', paint: { 'line-color': ['get', 'c'] } },
      { id: 'poi', type: 'symbol', 'source-layer': 'poi', layout: { 'icon-image': 'x', 'text-field': '{name}' } },
      { id: 'city', type: 'symbol', 'source-layer': 'place', layout: { 'text-field': '{name}' }, paint: { 'text-color': '#000' } },
      { id: 'shield', type: 'symbol', 'source-layer': 'transportation_name', layout: { 'text-field': ['to-string', ['get', 'ref']], 'icon-image': 'road_2' } },
    ],
  }
  const palette = paletteFrom({ from: '#123a63', to: '#123a63' }, '#e4f0ff')

  it('repaints an OpenMapTiles style in the template palette and drops what the palette cannot colour', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(base)))
    const style = await buildStyle({ styleId: 'positron', palette, labels: true, hillshade: true })
    const byId = Object.fromEntries(style.layers.map((l) => [l.id, l]))
    expect(byId.background.paint?.['background-color']).toBe('#123a63')
    expect(byId.water.paint?.['fill-color']).toBe(palette.water)
    expect(byId.road.paint?.['line-color']).toBe(palette.road)
    expect(byId.city.paint?.['text-color']).toBe('#e4f0ff')
    // Names in Polish where the tiles have them; road numbers as they are.
    expect(byId.city.layout?.['text-field']).toEqual(['coalesce', ['get', 'name:pl'], ['get', 'name:latin'], ['get', 'name']])
    expect(byId.shield.layout?.['text-field']).toEqual(['to-string', ['get', 'ref']])
    // Their white signs stay white, so a light label colour would vanish on them.
    expect(byId.shield.paint?.['text-color']).toBeUndefined()
    expect(byId.relief).toBeUndefined()
    expect(byId.poi).toBeUndefined()
    // Terrain shading sits under the water.
    expect(style.layers.map((l) => l.id).indexOf('terrain-shade')).toBe(style.layers.map((l) => l.id).indexOf('water') - 1)
    const plain = await buildStyle({ styleId: 'positron', palette: null, labels: false, hillshade: false })
    expect(plain.layers.some((l) => l.type === 'symbol')).toBe(false)
    expect(plain.layers.find((l) => l.id === 'road')?.paint?.['line-color']).toEqual(['get', 'c'])
    // The style is fetched once and repainted from the same copy.
    expect(fetch).toHaveBeenCalledTimes(1)
    fetch.mockRestore()
  })

  it('draws its own borders in place of the style\'s, under the names, and on the satellite too', async () => {
    const withBoundary = { ...base, layers: [...base.layers.slice(0, 4), { id: 'boundary_2', type: 'line', 'source-layer': 'boundary', paint: {} }, ...base.layers.slice(4)] }
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(withBoundary)))
    const borders = { ...DEFAULT_BORDERS, shown: true, level: 'regions' as const, line: 'dots' as const }
    const style = await buildStyle({ styleId: 'liberty', palette: null, labels: true, hillshade: false, borders })
    const ids = style.layers.map((l) => l.id)
    expect(ids).not.toContain('boundary_2')
    expect(ids.slice(4, 8)).toEqual(['tc-border-region-casing', 'tc-border-region-line', 'tc-border-country-casing', 'tc-border-country-line'])
    expect(style.layers[ids.indexOf('tc-border-country-line')].paint?.['line-color']).toBe('#241a26')
    expect(style.layers[ids.indexOf('tc-border-country-line')].layout?.['line-cap']).toBe('round')
    // Off, or with nothing to draw: the style keeps its own.
    const off = await buildStyle({ styleId: 'liberty', palette: null, labels: true, hillshade: false, borders: { ...borders, level: 'none' } })
    expect(off.layers.map((l) => l.id)).toContain('boundary_2')
    // The satellite borrows OpenFreeMap's tiles and credits them.
    const both = creditShown({ styleId: 'satellite', hillshade: true }, true)
    expect(['Esri', 'OpenStreetMap', 'Terrarium'].map((c) => both.split(c).length - 1)).toEqual([1, 1, 1])
    expect(creditShown(null, true)).toContain('OpenStreetMap')
    expect(creditShown(null, true)).not.toContain('Esri')
    expect([creditShown(null, true, true), creditShown({ styleId: 'satellite', hillshade: true }, true, true)].map((c) => c.split('Esri').length - 1)).toEqual([1, 1])
    const satellite = await buildStyle({ styleId: 'satellite', palette: null, labels: true, hillshade: false, borders: { ...borders, level: 'countries', line: 'dash' } })
    expect(satellite.sources.openmaptiles).toBeDefined()
    expect(satellite.layers.map((l) => l.id)).toEqual(['satellite', 'tc-border-country-casing', 'tc-border-country-line'])
    expect(creditFor({ styleId: 'satellite', hillshade: false, borders })).toContain('OpenFreeMap')
    expect(creditFor({ styleId: 'satellite', hillshade: false })).not.toContain('OpenFreeMap')
    // The preview scales the widths by its own scale.
    const scaled = withBorderScale(satellite, 0.5)
    expect(scaled.layers[2].paint?.['line-width']).toBe((satellite.layers[2].paint?.['line-width'] as number) / 2)
    // Parks: the edge as asked, in their own colour.
    const parkIds = async (parkLook: 'band' | 'line' | 'fill') =>
      (await buildStyle({ styleId: 'satellite', palette: null, labels: true, hillshade: false, borders: { ...borders, level: 'none', parks: true, parkLook, parkColor: '#aa3300' } }, { parkNames: ['Vashlovani'] })).layers.filter((l) => l.id.startsWith('tc-park'))
    expect((await parkIds('band')).map((l) => l.id)).toEqual(['tc-park-band', 'tc-park-casing', 'tc-park-line'])
    expect((await parkIds('line')).map((l) => l.id)).toEqual(['tc-park-casing', 'tc-park-line'])
    const filled = await parkIds('fill')
    expect(filled.map((l) => l.id)).toEqual(['tc-park-fill', 'tc-park-casing', 'tc-park-line'])
    expect(filled[2].paint?.['line-color']).toBe('#aa3300')
    fetch.mockRestore()
  })
})

describe('map background in the document', () => {
  it('turns text dark on a light map and takes the preset colours when a template is applied', async () => {
    const { useAppStore } = await import('../../store/useAppStore')
    const { BUILT_IN_TEMPLATES } = await import('../../utils/templates')
    const get = () => useAppStore.getState()
    get().showMapBackground()
    expect(get().collage.bgKind).toBe('map')
    expect(get().statsStyle.color).toBe('#2d2b2b')

    const topo = BUILT_IN_TEMPLATES.find((t) => t.id === 'topo')!
    get().applyTemplate(topo, { fonts: false, route: false, frame: false, colors: true, layout: false, points: false, effects: false, photo: false })
    expect(get().collage.bgKind).toBe('map')
    expect(get().map.palette?.land).toBe('#e9e4d3')
    expect(get().map.hillshade).toBe(true)
    get().undo()
    expect(get().map.palette).toBeNull()
  })
})

describe('map style key', () => {
  it('stays when only the names change, so the map is not set again', async () => {
    const { styleKey } = await import('./maplibre')
    const { DEFAULT_MAP } = await import('../../core/model/map')
    const on = { ...DEFAULT_MAP, borders: { ...DEFAULT_BORDERS, shown: true } }
    const key = styleKey(on)
    expect(styleKey({ ...on, borders: { ...on.borders, offsets: { x: [4, 4] as [number, number] }, nameLook: { ...DEFAULT_BORDERS.nameLook, size: 180 } } })).toBe(key)
    expect(styleKey({ ...on, borders: { ...on.borders, parkLook: 'fill' } })).not.toBe(key)
  })
})
