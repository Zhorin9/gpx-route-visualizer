import type { MapPalette } from '../types'
import type { LayerJson, StyleJson } from './styles'

type Rank = 'major' | 'mid' | 'minor' | 'path' | 'rail'
type Widths = [zoom: number, width: number][]
type Paint = Record<string, unknown>

interface Look {
  palette: MapPalette
  // A road rank left out is not drawn.
  roads: Partial<Record<Rank, { color: string; widths: Widths }>>
  glow?: string
  landFill?: string
  building?: Paint
  shore?: string
  waterway: string
  boundary: string
  // Which names stay; left out, the style has none.
  names?: (layer: LayerJson) => boolean
  text?: Paint
  font?: string
}

const byZoom = (widths: Widths, times = 1) => ['interpolate', ['exponential', 1.4], ['zoom'], ...widths.flatMap(([zoom, width]) => [zoom, width * times])]

// Read from the layer's id: OpenMapTiles styles split roads into layers by class and name them after it.
function rankOf(id: string): Rank | null {
  if (/casing|hatching|pattern|arrow|pier/.test(id)) return null
  if (/rail/.test(id)) return 'rail'
  if (/path|pedestrian|track/.test(id)) return 'path'
  // A slip road belongs to the small ones, whatever it leads to.
  if (/link|secondary|tertiary/.test(id)) return 'mid'
  if (/motorway|trunk|primary/.test(id)) return 'major'
  return 'minor'
}

// OpenFreeMap may rename or drop layers, so everything is decided per layer by what it draws; what is not asked for goes.
function restyle(layer: LayerJson, look: Look): LayerJson[] {
  const p = look.palette
  const from = layer['source-layer']
  const painted = (paint: Paint): LayerJson[] => [{ ...layer, paint }]
  const dashed = (paint: Paint) => (layer.paint?.['line-dasharray'] ? { ...paint, 'line-dasharray': layer.paint['line-dasharray'] } : paint)

  if (layer.type === 'background') return painted({ 'background-color': p.land })
  if (layer.type === 'symbol') {
    const { 'icon-image': icon, ...layout } = layer.layout ?? {}
    // Road shields are text on an icon; without the icon they would be bare numbers.
    if (!look.names?.(layer) || !('text-field' in layout) || (icon && /shield/.test(layer.id))) return []
    return [
      {
        ...layer,
        layout: look.font ? { ...layout, 'text-font': [look.font] } : layout,
        paint: { 'text-color': p.label, 'text-halo-color': p.land, 'text-halo-width': 1.2, ...look.text },
      },
    ]
  }
  if (layer.paint?.['fill-pattern']) return []
  if (layer.type === 'fill') {
    if (from === 'water') return painted({ 'fill-color': p.water, ...(look.shore ? { 'fill-outline-color': look.shore } : {}) })
    if (from === 'building') return look.building ? painted(look.building) : []
    if (from === 'landcover' || from === 'park') return look.landFill ? painted({ 'fill-color': p.green, 'fill-opacity': 0.7 }) : []
    if (from === 'landuse') return look.landFill ? painted({ 'fill-color': look.landFill, 'fill-opacity': 0.6 }) : []
    return []
  }
  if (layer.type !== 'line') return []
  if (from === 'waterway') return painted(dashed({ 'line-color': look.waterway, 'line-width': byZoom([[8, 0.6], [14, 1.2], [20, 5]]) }))
  if (from === 'boundary') return painted(dashed({ 'line-color': look.boundary, 'line-width': byZoom([[3, 0.8], [12, 2]]) }))
  if (from !== 'transportation' && from !== 'aeroway') return []
  const rank = from === 'aeroway' ? 'minor' : rankOf(layer.id)
  const road = rank && look.roads[rank]
  if (!road) return []
  const line = painted(dashed({ 'line-color': road.color, 'line-width': byZoom(road.widths) }))[0]
  if (!look.glow || from !== 'transportation' || rank === 'path' || rank === 'rail') return [line]
  return [
    { ...line, id: `${layer.id}-glow`, paint: { 'line-color': look.glow, 'line-width': byZoom(road.widths, 5), 'line-blur': byZoom(road.widths, 4), 'line-opacity': 0.35 } },
    line,
  ]
}

function transformWith(look: Look) {
  return (style: StyleJson): StyleJson => {
    const layers = style.layers.flatMap((l) => restyle(l, look))
    // All the glow lies under all the roads, so no road is veiled by its neighbour's.
    const glow = layers.filter((l) => l.id.endsWith('-glow'))
    if (glow.length) {
      const rest = layers.filter((l) => !l.id.endsWith('-glow'))
      const at = rest.findIndex((l) => l['source-layer'] === 'transportation')
      return { ...style, layers: [...rest.slice(0, at), ...glow, ...rest.slice(at)] }
    }
    return { ...style, layers }
  }
}

const roadWidths = (major: number): Record<Rank, Widths> => ({
  major: [[5, major * 0.4], [10, major], [14, major * 1.8], [20, major * 8]],
  mid: [[8, major * 0.25], [11, major * 0.6], [14, major * 1.2], [20, major * 6]],
  minor: [[12, major * 0.2], [14, major * 0.6], [20, major * 4]],
  path: [[14, major * 0.35], [20, major * 2]],
  rail: [[11, major * 0.3], [20, major * 1.5]],
})

function roads(colors: Partial<Record<Rank, string>>, major: number): Look['roads'] {
  const widths = roadWidths(major)
  return Object.fromEntries(Object.entries(colors).map(([rank, color]) => [rank, { color, widths: widths[rank as Rank] }]))
}

const PLACE_OR_WATER = (l: LayerJson) => ['place', 'water_name', 'waterway', 'transportation_name'].includes(l['source-layer'] ?? '')

const VINTAGE: Look = {
  palette: { land: '#f1e6cb', water: '#b4c2b1', green: '#d9d3a8', road: '#8a6a47', label: '#4a3520' },
  roads: roads({ major: '#7a4f2a', mid: '#8a6a47', minor: '#a98f6c', path: '#a98f6c', rail: '#6b5740' }, 2),
  landFill: '#e6d6b0',
  building: { 'fill-color': '#ddcaa2' },
  shore: '#8d9a86',
  waterway: '#94a794',
  boundary: '#9a6f4c',
  names: PLACE_OR_WATER,
  // The server has no serif; the italic is the closest to an engraved map.
  font: 'Noto Sans Italic',
}

const BLUEPRINT: Look = {
  palette: { land: '#1d4e89', water: '#17406f', green: '#1d4e89', road: '#d6e8ff', label: '#eef6ff' },
  roads: roads({ major: '#ffffff', mid: '#d6e8ff', minor: '#a9c8ee', path: '#8fb4e0', rail: '#d6e8ff' }, 1.1),
  building: { 'fill-color': 'rgba(0,0,0,0)', 'fill-outline-color': '#6f9bd1' },
  shore: '#d6e8ff',
  waterway: '#a9c8ee',
  boundary: '#a9c8ee',
  names: PLACE_OR_WATER,
  // No monospaced face on the server: spaced capitals read as drafting instead.
  text: { 'text-halo-width': 1.5 },
  font: 'Noto Sans Regular',
}

const NIGHT: Look = {
  palette: { land: '#0e1422', water: '#05070d', green: '#111a27', road: '#ffb347', label: '#8f99ad' },
  roads: roads({ major: '#ffc061', mid: '#d99a45', minor: '#7d6038' }, 1.6),
  glow: '#ff9d2e',
  waterway: '#05070d',
  boundary: '#46526b',
  names: (l) => l['source-layer'] === 'place' && /city|town|country|state/.test(l.id),
}

const INK: Look = {
  palette: { land: '#ffffff', water: '#d8d8d5', green: '#ffffff', road: '#141414', label: '#141414' },
  roads: roads({ major: '#141414', mid: '#4a4a4a' }, 1.8),
  shore: '#141414',
  waterway: '#8c8c89',
  boundary: '#141414',
}

const blueprintLayers = transformWith(BLUEPRINT)
const capitals = (s: StyleJson): StyleJson => {
  const style = blueprintLayers(s)
  return { ...style, layers: style.layers.map((l) => (l.type === 'symbol' ? { ...l, layout: { ...l.layout, 'text-transform': 'uppercase', 'text-letter-spacing': 0.14 } } : l)) }
}

export const FIXED_LOOKS = {
  vintage: { palette: VINTAGE.palette, transform: transformWith(VINTAGE) },
  blueprint: { palette: BLUEPRINT.palette, transform: capitals },
  night: { palette: NIGHT.palette, transform: transformWith(NIGHT) },
  ink: { palette: INK.palette, transform: transformWith(INK) },
}
