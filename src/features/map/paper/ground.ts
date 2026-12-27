import { blurred, covers, fetchHeights, MAX_TERRAIN_ZOOM, tileCount, TILE, tilesOf, wrapped, type Heights, type TileRect } from '../terrain/heights'
import { fetchVectorTile } from '../vectorTiles'
import { newCanvas } from '../../../utils/image'
import type { GpxPoint } from '../../../types'
import { mercatorX, mercatorY } from '../../../utils/gpx'
import { clamp } from '../../../utils/math'
import { sketchBbox } from '../sketch/tiles'
import { tilesIn } from './area'
import { ringArea, ringLength } from './contours'
import { polygonPath, type PaperGround, type Peak } from './cut'

interface VectorGround {
  sea: Float32Array[]
  lakes: Float32Array[]
  peaks: Peak[]
}

const MAX_VECTOR_TILES = 30
const MAX_VECTOR_ZOOM = 14
const NOT_CUT = new Set(['swimming_pool', 'dock'])

async function fetchVectors(rect: TileRect): Promise<VectorGround> {
  // One zoom closer than the terrain where that is not too many tiles: small lakes only appear there.
  const closer: TileRect = { z: rect.z + 1, x0: rect.x0 * 2, y0: rect.y0 * 2, x1: rect.x1 * 2 + 1, y1: rect.y1 * 2 + 1 }
  const from = closer.z <= MAX_VECTOR_ZOOM && tileCount(closer) <= MAX_VECTOR_TILES ? closer : rect
  const cells = TILE * 2 ** (rect.z - from.z)
  const out: VectorGround = { sea: [], lakes: [], peaks: [] }
  const tiles = tilesOf(from)
  const read = await Promise.all(tiles.map((t) => fetchVectorTile(wrapped(t))))
  read.forEach((tile, i) => {
    const { x, y } = tiles[i]
    const each = (name: string, fn: (props: Record<string, unknown>, rings: Float32Array[]) => void) => {
      const layer = tile.layers[name]
      for (let k = 0; k < (layer?.length ?? 0); k++) {
        const f = layer.feature(k)
        const rings = f.loadGeometry().map((ring) => Float32Array.from(ring.flatMap((p) => [(x - from.x0 + p.x / layer.extent) * cells, (y - from.y0 + p.y / layer.extent) * cells])))
        fn(f.properties, rings)
      }
    }
    each('water', (props, rings) => {
      if (props.class === 'ocean') out.sea.push(...rings)
      else if (!NOT_CUT.has(String(props.class)) && !props.intermittent && wideEnough(rings[0])) out.lakes.push(...rings)
    })
    each('mountain_peak', (props, [at]) => {
      const name = String(props['name:pl'] ?? props.name ?? '')
      const ele = Math.round(Number(props.ele))
      if (name && ele && at?.length && !out.peaks.some((p) => p.name === name && p.ele === ele)) out.peaks.push({ name, ele, x: at[0], y: at[1] })
    })
  })
  return out
}

// Scissors don't cut slits or specks: a river has to be about as wide as the thread. In cells.
const MIN_WIDTH = 1.5
const MIN_AREA = 20
function wideEnough(ring: Float32Array | undefined): boolean {
  if (!ring) return false
  const area = Math.abs(ringArea(ring))
  return area > MIN_AREA && (2 * area) / ringLength(ring) > MIN_WIDTH
}

// The tiles hold the sea floor too, which is no hill to cut out.
function levelSea(heights: Heights, sea: Float32Array[]) {
  if (!sea.length) return
  const { ctx } = newCanvas(heights.cols, heights.rows, { willReadFrequently: true })
  if (!ctx) return
  ctx.fill(polygonPath(sea), 'nonzero')
  const mask = ctx.getImageData(0, 0, heights.cols, heights.rows).data
  for (let i = 0; i < heights.data.length; i++) if (mask[i * 4 + 3] > 127) heights.data[i] = 0
}

async function fetchArea(rect: TileRect) {
  const [heights, vectors] = await Promise.all([fetchHeights(rect), fetchVectors(rect)])
  levelSea(heights, vectors.sea)
  return { heights, vectors }
}

// The route's surroundings, a few hundred cells across, for the heights to cut at.
function sampledBounds(points: GpxPoint[]): { rect: TileRect; inside: (x: number, y: number) => boolean } {
  const [s, w, n, e] = sketchBbox(points)
  const b = { x0: mercatorX(w), y0: mercatorY(n), x1: mercatorX(e), y1: mercatorY(s) }
  const z = clamp(Math.floor(Math.log2(2 / Math.max(b.x1 - b.x0, b.y1 - b.y0))), 0, MAX_TERRAIN_ZOOM)
  const rect = tilesIn(b, z)
  const cells = 2 ** z * TILE
  const x0 = b.x0 * cells - rect.x0 * TILE
  const y0 = b.y0 * cells - rect.y0 * TILE
  const x1 = b.x1 * cells - rect.x0 * TILE
  const y1 = b.y1 * cells - rect.y0 * TILE
  return { rect, inside: (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 }
}

const SAMPLE = 7

async function fetchRange(points: GpxPoint[]): Promise<Float32Array> {
  const { rect, inside } = sampledBounds(points)
  const { heights, vectors } = await fetchArea(rect)
  const smooth = blurred(heights.data, heights.cols, heights.rows, 2)
  const found: number[] = []
  for (let y = 0; y < heights.rows; y += 3)
    for (let x = (y / 3) % SAMPLE; x < heights.cols; x += SAMPLE) {
      const i = y * heights.cols + x
      if (inside(x, y) && !(vectors.sea.length && heights.data[i] === 0)) found.push(smooth[i])
    }
  return Float32Array.from(found).sort()
}

const ranges = new Map<number, Promise<Float32Array>>()
const grounds: { seed: number; ground: PaperGround }[] = []
const MAX_GROUNDS = 4

export async function paperGround(seed: number, points: GpxPoint[], needed: TileRect, wanted: TileRect): Promise<PaperGround> {
  const known = grounds.find((g) => g.seed === seed && covers(g.ground.heights.rect, needed))
  if (known) return known.ground
  let range = ranges.get(seed)
  if (!range) {
    range = fetchRange(points)
    range.catch(() => ranges.delete(seed))
    ranges.set(seed, range)
  }
  const [sorted, { heights, vectors }] = await Promise.all([range, fetchArea(wanted)])
  const ground = { heights, range: sorted, water: [...vectors.sea, ...vectors.lakes], peaks: vectors.peaks }
  grounds.unshift({ seed, ground })
  grounds.length = Math.min(grounds.length, MAX_GROUNDS)
  return ground
}
