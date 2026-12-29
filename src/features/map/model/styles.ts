import type { Map as MapLibreMap } from 'maplibre-gl'
import { mixHex, toneOf, type Tone } from '../../../utils/color'
import type { MapPalette, MapSettings } from '../../../core/model/map'
import i18n, { type TKey } from '../../../i18n'
import { borderColors, bordersOf, drawsBorders, drawsParks, parkColors, type BorderSettings } from '../../../core/model/borders'
import type { Country } from '../../borders/geo'
import { parkNameFields } from '../../borders/parks'
import { FIXED_LOOKS } from './styleTransforms'

export interface MapStyleDef {
  id: string
  label: TKey
  // A URL of an OpenMapTiles style a palette repaints, or an image style (satellite) none does.
  url: string | StyleJson
  tone: Tone
  credit: string
  // Terms of use, reviewed if the app ever stops being free.
  terms: TKey
  swatch: MapSwatch
  // A style with a character of its own: its layers are rewritten and no palette repaints them.
  transform?: (style: StyleJson) => StyleJson
  fixedPalette?: MapPalette
  // Terrain shading comes on with the style.
  hillshade?: boolean
}

export interface MapSwatch {
  land: string
  water: string
  road: string
}

const OFM_CREDIT = '© OpenFreeMap © OpenMapTiles, dane © OpenStreetMap'
export const OFM_TERMS: TKey = 'map.terms.openFreeMap'

export function mapStyle(id: string): MapStyleDef {
  return MAP_STYLES.find((s) => s.id === id) ?? MAP_STYLES[0]
}

// Esri World Imagery: free with its credit for a non-commercial app; review if that changes.
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile'
export const SATELLITE_CREDIT = 'Zdjęcia © Esri, Maxar, Earthstar Geographics'
// For what draws the photos itself: without `blankTile` a place with no photo comes as a grey picture with a note.
export const SATELLITE_TILES = { most: 17, at: (z: number, x: number, y: number) => `${ESRI}/${z}/${y}/${x}?blankTile=false` }
const SATELLITE: StyleJson = {
  version: 8,
  sources: {
    esri: {
      type: 'raster',
      tiles: [`${ESRI}/{z}/{y}/{x}`],
      tileSize: 256,
      maxzoom: 19,
    },
  },
  layers: [{ id: 'satellite', type: 'raster', source: 'esri' }],
}

export const MAP_STYLES: MapStyleDef[] = [
  { id: 'positron', label: 'map.styles.positron', url: 'https://tiles.openfreemap.org/styles/positron', tone: 'light', credit: OFM_CREDIT, terms: OFM_TERMS, swatch: { land: '#f2f2f0', water: '#c6d5e1', road: '#d4d4d0' } },
  { id: 'liberty', label: 'map.styles.liberty', url: 'https://tiles.openfreemap.org/styles/liberty', tone: 'light', credit: OFM_CREDIT, terms: OFM_TERMS, swatch: { land: '#f1ede3', water: '#a9cbe8', road: '#f3c46f' } },
  { id: 'bright', label: 'map.styles.bright', url: 'https://tiles.openfreemap.org/styles/bright', tone: 'light', credit: OFM_CREDIT, terms: OFM_TERMS, swatch: { land: '#f6f1e6', water: '#86bfee', road: '#ee8f3c' } },
  { id: 'dark', label: 'map.styles.dark', url: 'https://tiles.openfreemap.org/styles/dark', tone: 'dark', credit: OFM_CREDIT, terms: OFM_TERMS, swatch: { land: '#2b2b2d', water: '#161719', road: '#55555a' } },
  { id: 'fiord', label: 'map.styles.fiord', url: 'https://tiles.openfreemap.org/styles/fiord', tone: 'dark', credit: OFM_CREDIT, terms: OFM_TERMS, swatch: { land: '#45516e', water: '#343f57', road: '#7584a3' } },
  {
    id: 'satellite',
    label: 'map.styles.satellite',
    url: SATELLITE,
    tone: 'dark',
    credit: SATELLITE_CREDIT,
    terms: 'map.terms.esri',
    swatch: { land: '#566a3f', water: '#2e4850', road: '#bba982' },
  },
  fixedStyle('vintage', 'light', { land: '#f1e6cb', water: '#b4c2b1', road: '#7a4f2a' }, { hillshade: true }),
  fixedStyle('blueprint', 'dark', { land: '#1d4e89', water: '#17406f', road: '#ffffff' }),
  fixedStyle('night', 'dark', { land: '#0e1422', water: '#05070d', road: '#ffb347' }),
  fixedStyle('ink', 'light', { land: '#ffffff', water: '#d8d8d5', road: '#141414' }),
]

// Liberty is the richest of OpenFreeMap's styles, so the looks are cut from it.
function fixedStyle(id: keyof typeof FIXED_LOOKS, tone: Tone, swatch: MapSwatch, extra: Partial<MapStyleDef> = {}): MapStyleDef {
  const { palette, transform } = FIXED_LOOKS[id]
  return { id, label: `map.styles.${id}`, url: 'https://tiles.openfreemap.org/styles/liberty', tone, credit: OFM_CREDIT, terms: OFM_TERMS, swatch, transform, fixedPalette: palette, ...extra }
}

// Terrain shading from elevation tiles in the Terrarium encoding (AWS open data, no key).
export const TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
const HILLSHADE_CREDIT = 'teren: Mapzen Terrarium'

export interface StyleJson {
  version: 8
  sources: Record<string, unknown>
  layers: LayerJson[]
  [key: string]: unknown
}

export interface LayerJson {
  id: string
  type: string
  'source-layer'?: string
  paint?: Record<string, unknown>
  layout?: Record<string, unknown>
  [key: string]: unknown
}

const fetched = new Map<string, Promise<StyleJson>>()

function fetchStyle(url: string): Promise<StyleJson> {
  let style = fetched.get(url)
  if (!style) {
    style = fetch(url).then((r) => {
      if (!r.ok) throw new Error(i18n.t('map.styleFailed'))
      return r.json() as Promise<StyleJson>
    })
    style.catch(() => fetched.delete(url))
    fetched.set(url, style)
  }
  return style
}

function repaint(layer: LayerJson, p: MapPalette): LayerJson | null {
  const from = layer['source-layer'] ?? ''
  const paint = { ...layer.paint }
  if (layer.type === 'background') paint['background-color'] = p.land
  else if (layer.type === 'raster' || layer.type === 'fill-extrusion' || from === 'poi') return null
  else if (layer.type === 'symbol') {
    if (!('text-field' in (layer.layout ?? {}))) return null
    // A road's number stands on its own white sign, which can't be repainted.
    if (/shield/.test(layer.id) && layer.layout?.['icon-image']) return layer
    paint['text-color'] = p.label
    paint['text-halo-color'] = p.land
  } else {
    const color =
      from === 'water' || from === 'waterway'
        ? p.water
        : from === 'landcover' || from === 'park'
          ? p.green
          : from === 'landuse'
            ? mixHex(p.land, p.green, 0.4)
            : from === 'building'
              ? mixHex(p.land, p.road, 0.5)
              : from === 'transportation' || from === 'aeroway'
                ? p.road
                : from === 'boundary'
                  ? mixHex(p.land, p.label, 0.35)
                  : null
    if (!color) return layer
    for (const key of Object.keys(paint)) if (key.endsWith('-color')) paint[key] = color
    paint[`${layer.type}-color`] = color
  }
  return { ...layer, paint }
}

// OpenFreeMap labels in English; the tiles also carry Polish names, so prefer those, then the local name.
const POLISH_NAME = ['coalesce', ['get', 'name:pl'], ['get', 'name:latin'], ['get', 'name']]

function inPolish(layer: LayerJson): LayerJson {
  const field = layer.layout?.['text-field']
  if (!field || !JSON.stringify(field).includes('name')) return layer
  return { ...layer, layout: { ...layer.layout, 'text-field': POLISH_NAME } }
}

// OpenFreeMap's vector tiles: the styles above use them, the satellite gets them for its borders and parks.
const OFM_SOURCE = 'openmaptiles'
const OFM_TILES = { type: 'vector', url: 'https://tiles.openfreemap.org/planet' }
const DIM_SOURCE = 'tc-dim'

// In frame pixels; the preview scales them with setBorderScale so the lines keep their share of the card.
const LINE_WIDTH: Record<string, number> = {
  'tc-border-country-casing': 9,
  'tc-border-country-line': 4,
  'tc-border-region-casing': 4.5,
  'tc-border-region-line': 2,
  'tc-park-band': 14,
  'tc-park-casing': 5,
  'tc-park-line': 2,
}
// The band lies inside the park: half its width in from the outline.
const PARK_BAND_OFFSET = 7
const DASH: Record<BorderSettings['line'], number[] | null> = { dash: [3.5, 2.3], dots: [0, 2], solid: null }

type BorderRank = 'country' | 'region'
const BORDER_FILTER: Record<BorderRank, unknown> = {
  country: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
  region: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
}
const PARK_CLASSES = ['national_park', 'protected_area', 'nature_reserve']

// Whether the borders are drawn on light ground: light maps and photos of the ground take dark ink.
export function lightGround(settings: Pick<MapSettings, 'styleId' | 'palette'>): boolean {
  const style = mapStyle(settings.styleId)
  if (typeof style.url !== 'string') return true
  return (settings.palette && !style.fixedPalette ? toneOf(settings.palette.land) : style.tone) === 'light'
}

function borderLayers(borders: BorderSettings, colors: { line: string; casing: string }): LayerJson[] {
  const ranks: BorderRank[] = borders.level === 'regions' ? ['region', 'country'] : ['country']
  const dash = DASH[borders.line]
  return ranks.flatMap((rank) => {
    const opacity = rank === 'region' ? 0.6 : 1
    const common = { type: 'line', source: OFM_SOURCE, 'source-layer': 'boundary', filter: BORDER_FILTER[rank] }
    const casing = `tc-border-${rank}-casing`
    const line = `tc-border-${rank}-line`
    return [
      { ...common, id: casing, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': colors.casing, 'line-width': LINE_WIDTH[casing], 'line-opacity': opacity * 0.75 } },
      {
        ...common,
        id: line,
        layout: { 'line-join': 'round', 'line-cap': borders.line === 'dots' ? 'round' : 'butt' },
        paint: { 'line-color': colors.line, 'line-width': LINE_WIDTH[line], 'line-opacity': opacity, ...(dash ? { 'line-dasharray': dash } : {}) },
      },
    ] as LayerJson[]
  })
}

// Only the parks the route passes through; with none found yet, an invisible layer so their tiles load.
function parkLayers(names: string[], b: BorderSettings, light: boolean): LayerJson[] {
  const { line: green, casing } = parkColors(b, light)
  const common = { type: 'line', source: OFM_SOURCE, 'source-layer': 'park', layout: { 'line-join': 'round' } }
  if (!names.length) return [{ ...common, id: 'tc-park-probe', filter: ['match', ['get', 'class'], PARK_CLASSES, true, false], paint: { 'line-opacity': 0 } }]
  const filter = ['all', ['match', ['get', 'class'], PARK_CLASSES, true, false], ['in', ['coalesce', ...parkNameFields().map((k) => ['get', k])], ['literal', names]]]
  const inner =
    b.parkLook === 'band'
      ? [{ ...common, id: 'tc-park-band', filter, paint: { 'line-color': green, 'line-width': LINE_WIDTH['tc-park-band'], 'line-offset': PARK_BAND_OFFSET, 'line-opacity': 0.2 } }]
      : b.parkLook === 'fill'
        ? [{ type: 'fill', source: OFM_SOURCE, 'source-layer': 'park', id: 'tc-park-fill', filter, paint: { 'fill-color': green, 'fill-opacity': 0.18 } }]
        : []
  return [
    ...inner,
    { ...common, id: 'tc-park-casing', filter, paint: { 'line-color': casing, 'line-width': LINE_WIDTH['tc-park-casing'], 'line-opacity': 0.75 } },
    { ...common, id: 'tc-park-line', filter, paint: { 'line-color': green, 'line-width': LINE_WIDTH['tc-park-line'] } },
  ] as LayerJson[]
}

// A paper veil over the dimmed countries: the ground stays itself, only quieter.
function dimLayer(countries: Country[], light: boolean): { source: unknown; layer: LayerJson } {
  const features = countries.map((c) => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: c.rings.map((r) => [r]) } }))
  return {
    source: { type: 'geojson', data: { type: 'FeatureCollection', features } },
    layer: { id: 'tc-dim', type: 'fill', source: DIM_SOURCE, paint: { 'fill-color': light ? '#e9e4d6' : '#1c1c1e', 'fill-opacity': 0.5, 'fill-antialias': false } },
  }
}

// The preview draws the map smaller than the card; widths follow so the lines look as they will in the file.
export function setBorderScale(map: Pick<MapLibreMap, 'getLayer' | 'setPaintProperty'>, scale: number) {
  for (const [id, width] of Object.entries(LINE_WIDTH)) if (map.getLayer(id)) map.setPaintProperty(id, 'line-width', width * scale)
  if (map.getLayer('tc-park-band')) map.setPaintProperty('tc-park-band', 'line-offset', PARK_BAND_OFFSET * scale)
}

// The same, on a style before it is set.
export function withBorderScale(style: StyleJson, scale: number): StyleJson {
  if (scale === 1) return style
  return {
    ...style,
    layers: style.layers.map((l) => {
      if (!(l.id in LINE_WIDTH)) return l
      const paint: Record<string, unknown> = { ...l.paint, 'line-width': LINE_WIDTH[l.id] * scale }
      if (l.id === 'tc-park-band') paint['line-offset'] = PARK_BAND_OFFSET * scale
      return { ...l, paint }
    }),
  }
}

// What the style takes beyond the settings: the dimmed countries' shapes and the parks on the route.
export interface StyleExtras {
  dimmed?: Country[]
  parkNames?: string[]
}

export async function buildStyle(settings: Pick<MapSettings, 'styleId' | 'palette' | 'labels' | 'hillshade'> & Partial<Pick<MapSettings, 'borders'>>, extras: StyleExtras = {}): Promise<StyleJson> {
  const { url, transform, fixedPalette } = mapStyle(settings.styleId)
  const fetchedStyle = typeof url === 'string' ? await fetchStyle(url) : url
  const base = transform ? transform(fetchedStyle) : fetchedStyle
  // A photo of the ground has no layers to repaint, and a fixed look keeps its own colours.
  const palette = typeof url === 'string' && !fixedPalette ? settings.palette : null
  const shaded = fixedPalette ?? palette
  let layers = palette ? base.layers.flatMap((l) => repaint(l, palette) ?? []) : base.layers
  layers = settings.labels ? layers.map(inPolish) : layers.filter((l) => l.type !== 'symbol')
  const sources: Record<string, unknown> = { ...base.sources }
  if (settings.hillshade) {
    sources.terrain = { type: 'raster-dem', tiles: [TERRARIUM], encoding: 'terrarium', tileSize: 256, maxzoom: 14 }
    // Over the land and greenery, under water, roads and names.
    const at = layers.findIndex((l) => l['source-layer'] === 'water')
    const shade: LayerJson = {
      id: 'terrain-shade',
      type: 'hillshade',
      source: 'terrain',
      paint: {
        'hillshade-exaggeration': 0.45,
        'hillshade-shadow-color': shaded ? mixHex(shaded.land, '#000000', 0.45) : '#4a4a4a',
        'hillshade-highlight-color': shaded ? mixHex(shaded.land, '#ffffff', 0.4) : '#ffffff',
        'hillshade-accent-color': shaded ? mixHex(shaded.land, shaded.label, 0.3) : '#5a5a5a',
      },
    }
    layers = at < 0 ? [...layers, shade] : [...layers.slice(0, at), shade, ...layers.slice(at)]
  }
  const borders = bordersOf(settings)
  if (borders.shown) {
    const light = lightGround(settings)
    const added: LayerJson[] = []
    if (extras.dimmed?.length) {
      const dim = dimLayer(extras.dimmed, light)
      sources[DIM_SOURCE] = dim.source
      added.push(dim.layer)
    }
    if (drawsParks(borders)) added.push(...parkLayers(extras.parkNames ?? [], borders, light))
    if (borders.level !== 'none') {
      // Ours replace the style's own, so there are never two lines.
      layers = layers.filter((l) => l['source-layer'] !== 'boundary')
      if (drawsBorders(borders)) added.push(...borderLayers(borders, borderColors(borders, light)))
    }
    if (added.some((l) => l.source === OFM_SOURCE)) sources[OFM_SOURCE] ??= OFM_TILES
    // Over the ground, roads and water; under the names.
    const at = layers.findIndex((l) => l.type === 'symbol')
    layers = at < 0 ? [...layers, ...added] : [...layers.slice(0, at), ...added, ...layers.slice(at)]
  }
  return { ...base, sources, layers }
}

export function creditFor(settings: Pick<MapSettings, 'styleId' | 'hillshade'> & Partial<Pick<MapSettings, 'kind' | 'borders' | 'sketch'>>): string {
  // The sketch is drawn from OpenFreeMap's tiles too.
  if (settings.kind === 'sketch') return settings.sketch?.peaks || settings.sketch?.tint ? `${OFM_CREDIT}, ${HILLSHADE_CREDIT}` : OFM_CREDIT
  if (settings.kind === 'paper' || settings.kind === 'embroidery') return `${OFM_CREDIT}, ${HILLSHADE_CREDIT}`
  const style = mapStyle(settings.styleId)
  // The satellite's borders come from OpenFreeMap's tiles.
  const credit = typeof style.url !== 'string' && (drawsBorders(bordersOf(settings)) || drawsParks(bordersOf(settings))) ? `${style.credit}, ${OFM_CREDIT}` : style.credit
  return settings.hillshade ? `${credit}, ${HILLSHADE_CREDIT}` : credit
}

// What the slides need: the map behind them, the models of the land, or both, each source once.
export function creditShown(map: Parameters<typeof creditFor>[0] | null, models: boolean, photos = false): string {
  const own = map ? creditFor(map) : ''
  const more = models ? [...(photos ? [SATELLITE_CREDIT] : []), OFM_CREDIT, HILLSHADE_CREDIT].filter((c) => !own.includes(c)) : []
  return [own, ...more].filter(Boolean).join(', ')
}

export function mapFilter(settings: Pick<MapSettings, 'dim' | 'saturation' | 'blur'>, pixelScale = 1): string {
  const parts: string[] = []
  if (settings.saturation !== 1) parts.push(`saturate(${settings.saturation})`)
  if (settings.blur > 0) parts.push(`blur(${settings.blur * pixelScale}px)`)
  return parts.join(' ') || 'none'
}
