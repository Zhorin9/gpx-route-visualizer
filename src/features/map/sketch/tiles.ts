import { VectorTile } from '@mapbox/vector-tile'
import { fetchInTime, LIST_MS, TILE_MS } from '../fetchInTime'
import { PbfReader } from 'pbf'
import { mercatorX, mercatorY } from '../../../utils/gpx'
import { clamp } from '../../../utils/math'
import { toLat, toLon, type Bbox } from './bbox'
import { clipLine } from './lines'

export type LonLat = [number, number]

export interface SketchPlace {
  name: string
  at: LonLat
  // 'water' names a sea, bay or lake.
  kind: 'city' | 'town' | 'village' | 'water'
  // The tiles' importance, 1 first; places without one come last.
  rank: number
}

export interface SketchLayers {
  // The area it covers.
  bbox: Bbox
  // Rings wind as in the tiles, so they fill under nonzero; `shores` skip the seams where tiles are cut.
  water: { ring: LonLat[]; shores: LonLat[][] }[]
  rivers: LonLat[][]
  roads: LonLat[][]
  places: SketchPlace[]
}

const TILEJSON = 'https://tiles.openfreemap.org/planet'
const ROADS = new Set(['motorway', 'trunk', 'primary'])
const PLACES = new Set(['city', 'town', 'village'])

// Zoom where a tile is about half the area (at most 3 × 3): villages on a day's ride, cities across a country.
export function sketchTiles([s, w, n, e]: SketchLayers['bbox']): { z: number; x: number; y: number }[] {
  const x0 = mercatorX(w)
  const x1 = mercatorX(e)
  const y0 = mercatorY(n)
  const y1 = mercatorY(s)
  const z = clamp(Math.floor(Math.log2(1 / Math.max(x1 - x0, y1 - y0))) + 1, 3, 13)
  const n2 = 2 ** z
  const tiles = []
  for (let x = Math.floor(x0 * n2); x <= Math.floor(x1 * n2); x++) for (let y = Math.floor(y0 * n2); y <= Math.floor(y1 * n2); y++) tiles.push({ z, x, y })
  return tiles
}

interface TilePoint {
  x: number
  y: number
}

// Just what is read of a decoded tile, so tests can hand one in.
export interface TileLayers {
  layers: Record<string, { length: number; extent: number; feature: (i: number) => { type: number; properties: Record<string, unknown>; loadGeometry: () => TilePoint[][] } }>
}

export function readTile(tile: TileLayers, { z, x, y }: { z: number; x: number; y: number }, into: SketchLayers) {
  const each = (name: string, fn: (props: Record<string, unknown>, geometry: TilePoint[][], extent: number) => void) => {
    const layer = tile.layers[name]
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i)
      fn(f.properties, f.loadGeometry(), layer.extent)
    }
  }
  const lonLat = (extent: number) => (p: TilePoint): LonLat => [toLon((x + p.x / extent) / 2 ** z), toLat((y + p.y / extent) / 2 ** z)]
  const name = (props: Record<string, unknown>) => String(props['name:pl'] ?? props.name ?? '')

  each('water', (_, rings, extent) => {
    const at = lonLat(extent)
    // A tile cuts a lake along its (buffered) edge; that edge is no shore.
    const seam = (a: TilePoint, b: TilePoint) =>
      (a.x <= 0 && b.x <= 0) || (a.x >= extent && b.x >= extent) || (a.y <= 0 && b.y <= 0) || (a.y >= extent && b.y >= extent)
    for (const ring of rings) {
      const shores: LonLat[][] = []
      let run: LonLat[] | null = null
      for (let i = 0; i < ring.length - 1; i++) {
        if (seam(ring[i], ring[i + 1])) {
          run = null
          continue
        }
        if (!run) {
          run = [at(ring[i])]
          shores.push(run)
        }
        run.push(at(ring[i + 1]))
      }
      into.water.push({ ring: ring.map(at), shores })
    }
  })
  const withinTile = (lines: TilePoint[][], extent: number): LonLat[][] => {
    const at = lonLat(extent)
    const edge = { x0: 0, y0: 0, x1: extent, y1: extent }
    return lines.flatMap((l) => clipLine(l.map((p): [number, number] => [p.x, p.y]), edge)).map((l) => l.map(([px, py]) => at({ x: px, y: py })))
  }
  each('waterway', (props, lines, extent) => {
    if (props.class === 'river') into.rivers.push(...withinTile(lines, extent))
  })
  each('transportation', (props, lines, extent) => {
    if (ROADS.has(String(props.class))) into.roads.push(...withinTile(lines, extent))
  })
  const place = (kind: SketchPlace['kind'], props: Record<string, unknown>, geometry: TilePoint[][], extent: number) => {
    const line = geometry[0]
    const label = name(props)
    if (!label || !line?.length || into.places.some((p) => p.name === label && p.kind === kind)) return
    into.places.push({ name: label, at: lonLat(extent)(line[Math.floor(line.length / 2)]), kind, rank: Number(props.rank) || 99 })
  }
  each('place', (props, geometry, extent) => PLACES.has(String(props.class)) && place(props.class as SketchPlace['kind'], props, geometry, extent))
  each('water_name', (props, geometry, extent) => place('water', props, geometry, extent))
}

let tileUrl: Promise<string> | null = null

export async function fetchSketchLayers(bbox: Bbox): Promise<SketchLayers> {
  tileUrl ??= fetchInTime(TILEJSON, LIST_MS)
    .then((r) => r.json())
    .then((j: { tiles: string[] }) => j.tiles[0])
    .catch((err) => {
      tileUrl = null
      throw err
    })
  const template = await tileUrl
  const layers: SketchLayers = { bbox, water: [], rivers: [], roads: [], places: [] }
  const tiles = sketchTiles(bbox)
  const buffers = await Promise.all(
    tiles.map(async (t) => {
      const res = await fetchInTime(template.replace('{z}', `${t.z}`).replace('{x}', `${t.x}`).replace('{y}', `${t.y}`), TILE_MS)
      if (!res.ok) throw new Error(`OpenFreeMap ${res.status}`)
      return res.arrayBuffer()
    }),
  )
  buffers.forEach((buf, i) => readTile(new VectorTile(new PbfReader(buf)), tiles[i], layers))
  return layers
}
