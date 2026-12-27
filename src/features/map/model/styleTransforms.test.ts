import { describe, expect, it, vi } from 'vitest'
import { buildStyle, lightGround, mapStyle, type StyleJson } from './styles'
import { mapColors, paletteFrom } from '../../../core/model/mapColors'
import { FIXED_LOOKS } from './styleTransforms'
import { DEFAULT_MAP } from '../../../core/model/map'

const road = (id: string) => ({ id, type: 'line', 'source-layer': 'transportation', paint: { 'line-color': '#fea' } })
const name = (id: string, from: string, layout = {}) => ({ id, type: 'symbol', 'source-layer': from, layout: { 'text-field': '{name}', 'text-font': ['Noto Sans Regular'], ...layout }, paint: { 'text-color': '#000' } })

const base: StyleJson = {
  version: 8,
  sources: { openmaptiles: {} },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#fff' } },
    { id: 'relief', type: 'raster', source: 'ne2_shaded' },
    { id: 'wood', type: 'fill', 'source-layer': 'landcover', paint: { 'fill-color': '#0f0' } },
    { id: 'wetland', type: 'fill', 'source-layer': 'landcover', paint: { 'fill-pattern': 'w' } },
    { id: 'water', type: 'fill', 'source-layer': 'water', paint: { 'fill-color': '#00f' } },
    road('road_motorway_casing'),
    road('road_motorway'),
    road('road_motorway_link'),
    road('road_minor'),
    { ...road('road_path_pedestrian'), paint: { 'line-color': '#fff', 'line-dasharray': [1, 1] } },
    { id: 'building', type: 'fill', 'source-layer': 'building', paint: {} },
    { id: 'building-3d', type: 'fill-extrusion', 'source-layer': 'building', paint: {} },
    { id: 'boundary_2', type: 'line', 'source-layer': 'boundary', paint: {} },
    name('poi_r1', 'poi'),
    name('highway-shield', 'transportation_name', { 'icon-image': 'shield' }),
    name('label_city', 'place', { 'icon-image': 'dot' }),
  ],
}

const ids = (s: StyleJson) => s.layers.map((l) => l.id)
const layer = (s: StyleJson, id: string) => s.layers.find((l) => l.id === id)

describe('fixed map looks', () => {
  it('repaints, hides and sets the font', () => {
    const vintage = FIXED_LOOKS.vintage.transform(base)
    expect(layer(vintage, 'background')?.paint?.['background-color']).toBe(FIXED_LOOKS.vintage.palette.land)
    expect(layer(vintage, 'water')?.paint?.['fill-color']).toBe(FIXED_LOOKS.vintage.palette.water)
    expect(ids(vintage)).toEqual(expect.arrayContaining(['wood', 'building', 'road_motorway', 'label_city']))
    for (const gone of ['relief', 'wetland', 'road_motorway_casing', 'building-3d', 'poi_r1', 'highway-shield']) expect(ids(vintage)).not.toContain(gone)
    expect(layer(vintage, 'label_city')?.layout).toEqual({ 'text-field': '{name}', 'text-font': ['Noto Sans Italic'] })
    expect(layer(vintage, 'road_path_pedestrian')?.paint?.['line-dasharray']).toEqual([1, 1])
    // The fetched copy is shared by every look.
    expect(layer(base, 'water')?.paint?.['fill-color']).toBe('#00f')
  })

  it('keeps only water, main roads, borders and places in ink', () => {
    expect(ids(FIXED_LOOKS.ink.transform(base))).toEqual(['background', 'water', 'road_motorway', 'road_motorway_link', 'boundary_2', 'label_city'])
  })

  it('lays the glow of the night under all the roads', () => {
    const night = ids(FIXED_LOOKS.night.transform(base))
    const roads = night.filter((id) => id.startsWith('road'))
    expect(roads.slice(0, 3)).toEqual(['road_motorway-glow', 'road_motorway_link-glow', 'road_minor-glow'])
    expect(roads.slice(3)).not.toContain('road_minor-glow')
  })

  it('draws blueprint without ground fills, with spaced capitals', () => {
    const blueprint = FIXED_LOOKS.blueprint.transform(base)
    expect(ids(blueprint)).not.toContain('wood')
    expect(layer(blueprint, 'label_city')?.layout).toMatchObject({ 'text-transform': 'uppercase', 'text-font': ['Noto Sans Regular'] })
  })

  it('takes a style with none of the expected layers', () => {
    const bare: StyleJson = { version: 8, sources: {}, layers: [{ id: 'something', type: 'circle' }] }
    for (const { transform } of Object.values(FIXED_LOOKS)) expect(transform(bare).layers).toEqual([])
  })

  it('ignores the chosen palette, except on the sketch', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(base)))
    const palette = paletteFrom({ from: '#ffffff', to: '#ffffff' }, '#000000')
    const style = await buildStyle({ styleId: 'blueprint', palette, labels: true, hillshade: false })
    expect(layer(style, 'background')?.paint?.['background-color']).toBe('#1d4e89')
    expect(mapColors({ styleId: 'blueprint', palette })).toBe(mapStyle('blueprint').fixedPalette)
    expect(mapColors({ kind: 'sketch', styleId: 'blueprint', palette })).toBe(palette)
    expect(mapColors({ styleId: 'liberty', palette })).toBe(palette)
    expect(lightGround({ ...DEFAULT_MAP, styleId: 'blueprint', palette })).toBe(false)
    fetch.mockRestore()
  })
})
