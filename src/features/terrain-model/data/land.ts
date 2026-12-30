import { newCanvas } from '../../../utils/image'
import { clamp } from '../../../utils/math'
import type { LatLon } from '../../../utils/gpx'
import { blurred, fetchHeights, MAX_TERRAIN_ZOOM, TILE, tilesOf, wrapped, type Heights } from '../../map/terrain/heights'
import { fetchVectorTile } from '../../map/vectorTiles'
import { TerrainModelError } from '../types'
import { fitRoute, heightScale, toModel, type Block } from './block'
import { drawRivers, drawTile, WIDE_BLOCK, wideRivers, type Paper } from './mapLayers'
import { readDistricts } from './districts'
import { mix } from './noise'
import type { Photo } from './photo'
import { readPlaces, type Place } from './places'
import { readTowns, rideEnds, townsAlong, type Town } from './towns'
import { CASTLES, judgeCastles, mergeSights, readBuildings, readSights, SITE, type Sight } from './sights'

// One value (or `channels` of them) per dot, row by row over the whole block, its edges included.
export interface Grid<T extends Float32Array | Uint8Array> {
  cols: number
  rows: number
  channels: number
  data: T
}

export const WOOD = 0
export const WATER = 1
export const BUILT = 2
export const BARE = 3
export const ROADS = 0
export const WAY = 1
export const ICE = 2
export const SLOPE = 3

export interface Land {
  block: Block
  line: Float32Array
  // Metres above the lowest place of the block.
  heights: Grid<Float32Array>
  // Metres above the sea.
  low: number
  // Model units for one metre, before the user's own setting.
  metre: number
  // Wood, water, built-up land and bare ground, with calm edges.
  cover: Grid<Uint8Array>
  // Main roads, the ride's own way, ice and steepness (255 is 1:1).
  ways: Grid<Uint8Array>
  // Rivers too narrow to be drawn as wide water.
  streams: Grid<Uint8Array>
  // Castles, churches and the like near the ride, where the map has them.
  sights: Sight[]
  // Named places the ride goes through, in its order.
  towns: Town[]
  // What kinds of buildings stand where, by `KINDS`.
  districts: Grid<Float32Array>
  // Stations, schools, harbours and the like, see `LANDMARKS`.
  places: Place[]
  // The places where the ride starts and ends, when the map names any.
  ends?: readonly [string, string]
  // Only once a look has asked for it, see `addPhoto`.
  photo?: Photo
  // Only for a look that stands on a printed map, see `addPrint`.
  print?: HTMLCanvasElement
}

const HEIGHT_COLS = 720
const COVER_COLS = 1024
const WAYS_COLS = 2048
const WAY_WIDTH = 0.0166
const MAX_VECTOR_ZOOM = 14
// How many tiles of the map lie across the block, and their closest zoom.
export const MAP_TILES = [5, MAX_VECTOR_ZOOM] as const
const SIGHTS_REACH = 0.12
const MAX_SIGHT_TILES = 48

function noNetwork(cause: unknown): never {
  throw new TerrainModelError('network', { cause })
}

const gridRows = (cols: number, { hx, hz }: Block) => [Math.round(cols * hx), Math.round(cols * hz)] as const

export function sample({ cols, rows, channels, data }: Grid<Float32Array | Uint8Array>, u: number, v: number, channel = 0): number {
  const x = clamp(u, 0, 1) * (cols - 1)
  const y = clamp(v, 0, 1) * (rows - 1)
  const i = Math.min(cols - 2, Math.floor(x))
  const j = Math.min(rows - 2, Math.floor(y))
  const at = (a: number, b: number) => data[(b * cols + a) * channels + channel]
  return mix(mix(at(i, j), at(i + 1, j), x - i), mix(at(i, j + 1), at(i + 1, j + 1), x - i), y - j)
}

// At a place of the model.
export const landAt = (land: Pick<Land, 'block'>, grid: Grid<Float32Array | Uint8Array>, x: number, z: number, channel = 0) =>
  sample(grid, x / land.block.hx / 2 + 0.5, z / land.block.hz / 2 + 0.5, channel)

export const tileZoom = (b: Block, tilesAcross: number, max: number) => clamp(Math.round(Math.log2(tilesAcross / (2 * b.unit))), 0, max)

export function tileRect({ cx, cy, unit, hx, hz }: Block, z: number, pad = 0) {
  const n = 2 ** z
  const row = (y: number) => clamp(Math.floor(y * n), 0, n - 1)
  return { z, x0: Math.floor((cx - hx * unit) * n - pad), x1: Math.floor((cx + hx * unit) * n + pad), y0: row(cy - hz * unit - pad / n), y1: row(cy + hz * unit + pad / n) }
}

const cubic = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))

function resample(dem: Heights, block: Block): Grid<Float32Array> {
  const [cols, rows] = gridRows(HEIGHT_COLS, block)
  const n = 2 ** dem.rect.z * TILE
  const data = new Float32Array(cols * rows)
  const at = (x: number, y: number) => dem.data[clamp(y, 0, dem.rows - 1) * dem.cols + clamp(x, 0, dem.cols - 1)]
  for (let j = 0; j < rows; j++) {
    const y = (block.cy + ((j / (rows - 1)) * 2 - 1) * block.hz * block.unit) * n - dem.rect.y0 * TILE - 0.5
    const b = Math.floor(y)
    for (let i = 0; i < cols; i++) {
      const x = (block.cx + ((i / (cols - 1)) * 2 - 1) * block.hx * block.unit) * n - dem.rect.x0 * TILE - 0.5
      const a = Math.floor(x)
      const line = (k: number) => cubic(at(a - 1, k), at(a, k), at(a + 1, k), at(a + 2, k), x - a)
      data[j * cols + i] = cubic(line(b - 1), line(b), line(b + 1), line(b + 2), y - b)
    }
  }
  return { cols, rows, channels: 1, data }
}

const lowestOf = (data: Float32Array) => data.reduce((a, b) => Math.min(a, b), Infinity)

async function loadHeights({ block, line }: { block: Block; line: Float32Array }) {
  const raw = await fetchHeights(tileRect(block, tileZoom(block, HEIGHT_COLS / TILE, MAX_TERRAIN_ZOOM), 2 / TILE)).catch(noNetwork)
  const heights = resample(raw, block)
  // The heights go on under the sea; its surface is where the ride can still be.
  let floor = 0
  for (let i = 0; i < line.length; i += 2) floor = Math.min(floor, landAt({ block }, heights, line[i], line[i + 1]))
  for (let i = 0; i < heights.data.length; i++) heights.data[i] = Math.max(floor, heights.data[i])
  let low = lowestOf(heights.data)
  let range = heights.data.reduce((a, b) => Math.max(a, b), -Infinity) - low
  // Low land is raised a lot, and with it every bump of the measurement.
  const scale = heightScale(range, block.metresPerUnit)
  if (scale > 2) {
    heights.data = blurred(heights.data, heights.cols, heights.rows, scale > 5 ? 2 : 1)
    low = lowestOf(heights.data)
    range = heights.data.reduce((a, b) => Math.max(a, b), -Infinity) - low
  }
  for (let i = 0; i < heights.data.length; i++) heights.data[i] -= low
  return { heights, low, metre: heightScale(range, block.metresPerUnit) / block.metresPerUnit }
}

function paper(cols: number, block: Block): Paper {
  const [w, h] = gridRows(cols, block)
  const { ctx } = newCanvas(w, h, { willReadFrequently: true })
  if (!ctx) throw new Error('no canvas')
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'lighter'
  ctx.lineCap = ctx.lineJoin = 'round'
  return { ctx, w, h, perUnit: w / block.hx / 2, at: (x, z) => [(x / block.hx / 2 + 0.5) * w, (z / block.hz / 2 + 0.5) * h] }
}

const pixels = ({ ctx, w, h }: Paper) => ctx.getImageData(0, 0, w, h).data

export async function vectorTile(tile: { z: number; x: number; y: number }) {
  try {
    return await fetchVectorTile(wrapped(tile))
  } catch {
    return fetchVectorTile(wrapped(tile))
  }
}

function mapTiles(block: Block, zoom: number) {
  const n = 2 ** zoom
  return Promise.all(
    tilesOf(tileRect(block, zoom)).map(async (at) => ({ tile: await vectorTile(at), place: (px: number, py: number) => toModel(block, (at.x + px) / n, (at.y + py) / n) })),
  )
}

async function loadMap(block: Block, line: Float32Array, ground: Promise<{ heights: Grid<Float32Array> }>) {
  const zoom = tileZoom(block, ...MAP_TILES)
  const all = mapTiles(block, zoom)
  const [tiles, riverTiles] = await Promise.all([all, block.metresPerUnit > WIDE_BLOCK ? mapTiles(block, Math.max(0, zoom - 3)) : all]).catch(noNetwork)
  const main = paper(COVER_COLS, block)
  const bare = paper(COVER_COLS, block)
  const ways = paper(WAYS_COLS, block)
  for (const { tile, place } of tiles) drawTile(tile, place, { main, bare, ways }, block.metresPerUnit)
  const streams = paper(WAYS_COLS, block)
  // On a wide block the tiles hold only great rivers anyway.
  const onlyGreat = block.metresPerUnit > WIDE_BLOCK
  const wide = wideRivers(onlyGreat ? [] : tiles.map((t) => t.tile), block.metresPerUnit / block.unit / 2 ** zoom)
  for (const { tile, place } of riverTiles) drawRivers(tile, place, { main, streams }, (p) => onlyGreat || wide.has(String(p.name)))

  ways.ctx.strokeStyle = '#0f0'
  ways.ctx.lineWidth = WAY_WIDTH * ways.perUnit
  ways.ctx.beginPath()
  for (let i = 0; i < line.length; i += 2) ways.ctx.lineTo(...ways.at(line[i], line[i + 1]))
  ways.ctx.stroke()

  const cover = new Uint8Array(main.w * main.h * 4)
  const [a, b] = [pixels(main), pixels(bare)]
  for (const [channel, from, offset] of [[WOOD, a, 0], [WATER, a, 1], [BUILT, a, 2], [BARE, b, 0]] as const) {
    const plane = new Float32Array(main.w * main.h)
    for (let i = 0; i < plane.length; i++) plane[i] = from[i * 4 + offset]
    const soft = blurred(plane, main.w, main.h, 3)
    for (let i = 0; i < plane.length; i++) cover[i * 4 + channel] = soft[i]
  }

  const streamPixels = pixels(streams)
  const { heights: land } = await ground
  const waysData = new Uint8Array(pixels(ways).buffer)
  const stepM = (block.metresPerUnit * 2 * block.hx) / (land.cols - 1)
  const slope: Grid<Float32Array> = { ...land, data: new Float32Array(land.data.length) }
  for (let j = 0; j < land.rows; j++) {
    for (let i = 0; i < land.cols; i++) {
      const at = (x: number, y: number) => land.data[clamp(y, 0, land.rows - 1) * land.cols + clamp(x, 0, land.cols - 1)]
      slope.data[j * land.cols + i] = Math.min(255, (Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * stepM)) * 255)
    }
  }
  for (let j = 0; j < ways.h; j++) for (let i = 0; i < ways.w; i++) waysData[(j * ways.w + i) * 4 + SLOPE] = sample(slope, i / (ways.w - 1), j / (ways.h - 1))
  const streamData = Uint8Array.from({ length: streams.w * streams.h }, (_, i) => streamPixels[i * 4])
  const named = tiles.flatMap(({ tile, place }) => readTowns(tile, place))
  return { towns: townsAlong(named, line, block), ends: rideEnds(named, line, block), streams: { cols: streams.w, rows: streams.h, channels: 1, data: streamData }, cover: { cols: main.w, rows: main.h, channels: 4, data: cover }, ways: { cols: ways.w, rows: ways.h, channels: 4, data: waysData } }
}

// Only the closest tiles name single buildings, so just those along the ride are fetched, and on a long one only some.
async function loadBuildings(block: Block, line: Float32Array): Promise<Pick<Land, 'sights' | 'districts' | 'places'>> {
  const n = 2 ** MAX_VECTOR_ZOOM
  const wanted = new Map<string, { z: number; x: number; y: number }>()
  for (let i = 0; i < line.length; i += 2) {
    for (const dx of [-SIGHTS_REACH, 0, SIGHTS_REACH]) {
      for (const dz of [-SIGHTS_REACH, 0, SIGHTS_REACH]) {
        const x = Math.floor((block.cx + (line[i] + dx) * block.unit) * n)
        const y = clamp(Math.floor((block.cy + (line[i + 1] + dz) * block.unit) * n), 0, n - 1)
        wanted.set(`${x},${y}`, { z: MAX_VECTOR_ZOOM, x, y })
      }
    }
  }
  // A small block is read whole.
  const whole = tilesOf(tileRect(block, MAX_VECTOR_ZOOM))
  if (whole.length <= MAX_SIGHT_TILES) for (const at of whole) wanted.set(`${at.x},${at.y}`, at)
  const step = Math.max(1, wanted.size / MAX_SIGHT_TILES)
  const all = [...wanted.values()]
  const chosen = Array.from({ length: Math.min(all.length, MAX_SIGHT_TILES) }, (_, i) => all[Math.floor(i * step)])
  const read = (tiles: readonly { z: number; x: number; y: number }[]) =>
    Promise.all(
      tiles.map(async (at) => {
        const tile = await vectorTile(at)
        const place = (px: number, py: number) => toModel(block, (at.x + px) / n, (at.y + py) / n)
        return { sights: readSights(tile, place), buildings: readBuildings(tile, place, block.metresPerUnit), places: readPlaces(tile, place, block.metresPerUnit / block.unit / n) }
      }),
    )
  const found = await read(chosen)
  const sights = found.flatMap((f) => f.sights)

  // A castle at the edge of its tile has some of its buildings in the next one.
  const reach = SITE / block.metresPerUnit
  const beside = new Map<string, { z: number; x: number; y: number }>()
  for (const s of sights) {
    if (!CASTLES.includes(s.kind)) continue
    for (const dx of [-reach, reach]) {
      for (const dz of [-reach, reach]) {
        const x = Math.floor((block.cx + (s.x + dx) * block.unit) * n)
        const y = clamp(Math.floor((block.cy + (s.z + dz) * block.unit) * n), 0, n - 1)
        if (!chosen.some((c) => c.x === x && c.y === y)) beside.set(`${x},${y}`, { z: MAX_VECTOR_ZOOM, x, y })
      }
    }
  }
  const more = await read([...beside.values()])
  const buildings = [...found, ...more].flatMap((f) => f.buildings)
  return { sights: mergeSights(judgeCastles(sights, buildings, block.metresPerUnit), block.metresPerUnit), districts: readDistricts(buildings, block), places: found.flatMap((f) => f.places) }
}

export async function loadLand(points: readonly LatLon[], area = 1, sheet = false): Promise<Land> {
  const fitted = fitRoute(points, area, sheet)
  const ground = loadHeights(fitted)
  const [{ heights, low, metre }, map, buildings] = await Promise.all([ground, loadMap(fitted.block, fitted.line, ground), loadBuildings(fitted.block, fitted.line).catch(noNetwork)])
  return { ...fitted, heights, low, metre, ...map, ...buildings }
}
