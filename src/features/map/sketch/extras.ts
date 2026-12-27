import { mercatorX, mercatorY } from '../../../utils/gpx'
import type { GpxPoint } from '../../../types'
import { clamp } from '../../../utils/math'
import type { Pt } from '../../../utils/pen'
import { fetchHeights, TILE, type TileRect } from '../terrain/heights'
import { fetchVectorTile } from '../vectorTiles'
import { clipLine } from './lines'
import { sketchBbox, type LonLat, type TileLayers } from './tiles'
import { downsampled, findTops, slopeTint, type TerrainGrid, type Top } from './terrain'

export type Water = { rings: LonLat[][]; shores: LonLat[][] }

// What the richer sketch needs beyond the plain one, read closer in.
export interface SketchExtras {
  // One entry per forest, its rings filled even-odd.
  wood: LonLat[][][]
  // Lakes and wide rivers, and apart from them the sea. Holes wind against their outline.
  lakes: Water[]
  sea: Water[]
  streams: LonLat[][]
  summits: { name: string; at: LonLat; ele: number }[]
  tops: Top[]
  tint: (Pick<TerrainGrid, 'cols' | 'rows' | 'x0' | 'y0' | 'x1' | 'y1'> & { alpha: Uint8ClampedArray }) | null
}

export const emptyExtras = (): SketchExtras => ({ wood: [], lakes: [], sea: [], streams: [], summits: [], tops: [], tint: null })

// The closest zoom at which the area still takes no more than `budget` tiles.
export function areaTiles([s, w, n, e]: [number, number, number, number], maxZoom: number, budget: number): TileRect {
  for (let z = maxZoom; ; z--) {
    const n2 = 2 ** z
    const rect = {
      z,
      x0: Math.floor(mercatorX(w) * n2),
      y0: clamp(Math.floor(mercatorY(n) * n2), 0, n2 - 1),
      x1: Math.floor(mercatorX(e) * n2),
      y1: clamp(Math.floor(mercatorY(s) * n2), 0, n2 - 1),
    }
    if (z <= 3 || (rect.x1 - rect.x0 + 1) * (rect.y1 - rect.y0 + 1) <= budget) return rect
  }
}

const toLat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI
const LAKES = new Set(['lake', 'pond', 'river'])

export function readDetail(tile: TileLayers, { z, x, y }: { z: number; x: number; y: number }, into: SketchExtras) {
  const each = (name: string, fn: (props: Record<string, unknown>, geometry: Pt[][], extent: number) => void) => {
    const layer = tile.layers[name]
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i)
      fn(f.properties, f.loadGeometry().map((line) => line.map((p): Pt => [p.x, p.y])), layer.extent)
    }
  }
  const lonLat = (extent: number) => ([px, py]: Pt): LonLat => [((x + px / extent) / 2 ** z) * 360 - 180, toLat((y + py / extent) / 2 ** z)]
  // Cut at the tile's own edge, so nothing of its buffer draws a second line beside the neighbour's.
  const inTile = (lines: Pt[][], extent: number) => lines.flatMap((l) => clipLine(l, { x0: 0, y0: 0, x1: extent, y1: extent }))

  each('landcover', (props, rings, extent) => {
    if (props.class === 'wood') into.wood.push(rings.map((r) => r.map(lonLat(extent))))
  })
  each('water', (props, rings, extent) => {
    const list = props.class === 'ocean' ? into.sea : LAKES.has(String(props.class)) ? into.lakes : null
    list?.push({ rings: rings.map((r) => r.map(lonLat(extent))), shores: inTile(rings, extent).map((l) => l.map(lonLat(extent))) })
  })
  each('waterway', (props, lines, extent) => {
    if (props.class === 'stream') into.streams.push(...inTile(lines, extent).map((l) => l.map(lonLat(extent))))
  })
  each('mountain_peak', (props, geometry, extent) => {
    const name = String(props['name:pl'] ?? props.name ?? '')
    const ele = Number(props.ele)
    const at = geometry[0]?.[0]
    if (props.class !== 'peak' || !name || !Number.isFinite(ele) || !at || into.summits.some((p) => p.name === name && p.ele === ele)) return
    into.summits.push({ name, ele, at: lonLat(extent)(at) })
  })
}

export async function fetchSketchExtras(points: GpxPoint[]): Promise<SketchExtras> {
  const bbox = sketchBbox(points)
  const vector = areaTiles(bbox, 13, 64)
  const vectorTiles: { z: number; x: number; y: number }[] = []
  for (let y = vector.y0; y <= vector.y1; y++) for (let x = vector.x0; x <= vector.x1; x++) vectorTiles.push({ z: vector.z, x, y })
  const ground = areaTiles(bbox, 12, 20)
  const [tiles, heights] = await Promise.all([Promise.all(vectorTiles.map(fetchVectorTile)), fetchHeights(ground)])
  const extras = emptyExtras()
  tiles.forEach((tile, i) => readDetail(tile, vectorTiles[i], extras))

  const small = downsampled(heights.data, heights.cols, heights.rows, 700)
  const world = 2 ** ground.z * TILE
  const x0 = (ground.x0 * TILE) / world
  const y0 = (ground.y0 * TILE) / world
  const grid: TerrainGrid = { cols: small.cols, rows: small.rows, data: small.data, x0, y0, x1: x0 + (small.cols * small.step) / world, y1: y0 + (small.rows * small.step) / world }
  extras.tops = findTops(grid)
  const tint = slopeTint(grid)
  extras.tint = tint && { ...tint, x0: grid.x0, y0: grid.y0, x1: grid.x1, y1: grid.y1 }
  return extras
}
