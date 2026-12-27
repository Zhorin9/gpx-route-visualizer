import { newCanvas } from '../../../utils/image'
import { TERRARIUM } from '../model/styles'

export const TILE = 256
export const MAX_TERRAIN_ZOOM = 14

// Tile numbers, both ends included.
export interface TileRect {
  z: number
  x0: number
  y0: number
  x1: number
  y1: number
}

// Metres, one per terrain pixel, row by row over the whole rectangle of tiles.
export interface Heights {
  rect: TileRect
  cols: number
  rows: number
  data: Float32Array
}

export const tileCount = (r: TileRect) => (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1)

export const covers = (outer: TileRect, r: TileRect) => outer.z === r.z && outer.x0 <= r.x0 && outer.y0 <= r.y0 && outer.x1 >= r.x1 && outer.y1 >= r.y1

export const tilesOf = ({ z, x0, y0, x1, y1 }: TileRect) => {
  const tiles: { z: number; x: number; y: number }[] = []
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles.push({ z, x, y })
  return tiles
}

// Past the date line the world starts over.
export const wrapped = <T extends { z: number; x: number }>(t: T): T => ({ ...t, x: ((t.x % 2 ** t.z) + 2 ** t.z) % 2 ** t.z })

const GIVE_UP_MS = 20_000

export function readTerrarium(rgba: ArrayLike<number>): Float32Array {
  const out = new Float32Array(rgba.length / 4)
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4] * 256 + rgba[i * 4 + 1] + rgba[i * 4 + 2] / 256 - 32768
  return out
}

async function fetchTile({ z, x, y }: { z: number; x: number; y: number }): Promise<Float32Array> {
  const res = await fetch(TERRARIUM.replace('{z}', `${z}`).replace('{x}', `${x}`).replace('{y}', `${y}`), { signal: AbortSignal.timeout(GIVE_UP_MS) })
  if (!res.ok) throw new Error(`Terrarium ${res.status}`)
  // The colours are numbers here, so nothing may adjust them.
  const bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const { ctx } = newCanvas(TILE, TILE, { willReadFrequently: true })
  if (!ctx) throw new Error('no canvas')
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  return readTerrarium(ctx.getImageData(0, 0, TILE, TILE).data)
}

const MAX_KEPT = 128
const kept = new Map<string, Promise<Float32Array>>()

function tileHeights(tile: { z: number; x: number; y: number }): Promise<Float32Array> {
  const key = `${tile.z}/${tile.x}/${tile.y}`
  const known = kept.get(key)
  if (known) return known
  const loading = fetchTile(tile)
  loading.catch(() => kept.delete(key))
  if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value!)
  kept.set(key, loading)
  return loading
}

export async function fetchHeights(rect: TileRect): Promise<Heights> {
  const cols = (rect.x1 - rect.x0 + 1) * TILE
  const rows = (rect.y1 - rect.y0 + 1) * TILE
  const data = new Float32Array(cols * rows)
  await Promise.all(
    tilesOf(rect).map(async (tile) => {
      const heights = await tileHeights(wrapped(tile))
      const left = (tile.x - rect.x0) * TILE
      const top = (tile.y - rect.y0) * TILE
      for (let y = 0; y < TILE; y++) data.set(heights.subarray(y * TILE, (y + 1) * TILE), (top + y) * cols + left)
    }),
  )
  return { rect, cols, rows, data }
}

// Three box blurs, close to a Gaussian; the edge repeats outwards.
export function blurred(src: Float32Array, cols: number, rows: number, radius: number): Float32Array {
  const span = 2 * radius + 1
  let from = src
  const pass = (lines: number, length: number, step: number, lineStep: number) => {
    const out = new Float32Array(from.length)
    for (let line = 0; line < lines; line++) {
      const at = (k: number) => from[line * lineStep + Math.min(length - 1, Math.max(0, k)) * step]
      let sum = 0
      for (let k = -radius; k <= radius; k++) sum += at(k)
      for (let k = 0; k < length; k++) {
        out[line * lineStep + k * step] = sum / span
        sum += at(k + radius + 1) - at(k - radius)
      }
    }
    from = out
  }
  for (let i = 0; i < 3; i++) {
    pass(rows, cols, 1, cols)
    pass(cols, rows, cols, 1)
  }
  return from
}
