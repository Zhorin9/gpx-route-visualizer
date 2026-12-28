import { newCanvas } from '../../../utils/image'
import { clamp } from '../../../utils/math'
import { SATELLITE_TILES } from '../../map/model/styles'
import { TILE, tilesOf, wrapped } from '../../map/terrain/heights'
import { TerrainModelError } from '../types'
import type { Block } from './block'
import { sample, tileRect, WATER, type Grid, type Land } from './land'

// The land from above, dot by dot like the other grids.
export interface Photo extends Grid<Uint8Array> {
  // The power its brightness is raised to, so that dark mountains and pale fields come out alike.
  tone: number
}

interface Tile {
  z: number
  x: number
  y: number
}

const GIVE_UP_MS = 20_000
// How far up a coarser picture is looked for where there is no finer one.
const MOST_UP = 6
const USUAL_GREY = 0.31
const EVERY = 97

export const photoZoom = (b: Block, cols: number) => clamp(Math.ceil(Math.log2(cols / TILE / (2 * b.unit)) - 0.4), 0, SATELLITE_TILES.most)

async function fetchPicture(tile: Tile): Promise<ImageBitmap | null> {
  const { z, x, y } = wrapped(tile)
  const ask = () => fetch(SATELLITE_TILES.at(z, x, y), { signal: AbortSignal.timeout(GIVE_UP_MS) })
  const res = await ask().catch(ask)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`photo ${res.status}`)
  return createImageBitmap(await res.blob())
}

// The tile's picture and the part of it to take: all of it, or a piece of a coarser one.
async function pictureOf(tile: Tile, fetched: (tile: Tile) => Promise<ImageBitmap | null>) {
  for (let up = 0; up <= Math.min(MOST_UP, tile.z); up++) {
    const n = 2 ** up
    const picture = await fetched({ z: tile.z - up, x: Math.floor(tile.x / n), y: Math.floor(tile.y / n) })
    if (picture) return { picture, side: TILE / n, left: (tile.x / n - Math.floor(tile.x / n)) * TILE, top: (tile.y / n - Math.floor(tile.y / n)) * TILE }
  }
  return null
}

export function toneOf(photo: Grid<Uint8Array>, cover: Grid<Uint8Array>): number {
  const greys: number[] = []
  for (let k = 0; k < photo.cols * photo.rows; k += EVERY) {
    if (sample(cover, (k % photo.cols) / (photo.cols - 1), Math.floor(k / photo.cols) / (photo.rows - 1), WATER) > 90) continue
    const [r, g, b] = photo.data.subarray(k * 4, k * 4 + 3)
    greys.push((0.3 * r + 0.59 * g + 0.11 * b) / 255)
  }
  if (!greys.length) return 1
  const middle = clamp(greys.sort((a, b) => a - b)[greys.length >> 1], 0.02, 0.9)
  // Not all the way: a dark place stays a little darker.
  return clamp(1 + (Math.log(USUAL_GREY) / Math.log(middle) - 1) * 0.8, 0.6, 1.1)
}

async function load({ block, cover }: Land, width: number): Promise<Photo> {
  const [cols, rows] = [Math.round(width * block.hx), Math.round(width * block.hz)]
  const { ctx } = newCanvas(cols, rows, { willReadFrequently: true })
  if (!ctx) throw new Error('no canvas')
  ctx.imageSmoothingQuality = 'high'
  const z = photoZoom(block, width)
  const n = 2 ** z
  const perTile = cols / (2 * block.hx * block.unit * n)
  const [left, top] = [(block.cx - block.hx * block.unit) * n, (block.cy - block.hz * block.unit) * n]
  const known = new Map<string, Promise<ImageBitmap | null>>()
  const fetched = (tile: Tile) => {
    const key = `${tile.z}/${tile.x}/${tile.y}`
    const picture = known.get(key) ?? fetchPicture(tile)
    known.set(key, picture)
    return picture
  }
  try {
    await Promise.all(
      tilesOf(tileRect(block, z)).map(async (tile) => {
        const found = await pictureOf(tile, fetched)
        // A dot over each edge, or thin lines would show between them.
        if (found) ctx.drawImage(found.picture, found.left, found.top, found.side, found.side, (tile.x - left) * perTile, (tile.y - top) * perTile, perTile + 1, perTile + 1)
      }),
    )
  } catch (cause) {
    throw new TerrainModelError('network', { cause })
  }
  for (const picture of known.values()) void picture.then((p) => p?.close(), () => {})
  const photo = { cols, rows, channels: 4, data: new Uint8Array(ctx.getImageData(0, 0, cols, rows).data.buffer) }
  return { ...photo, tone: toneOf(photo, cover) }
}

const loading = new WeakMap<Land, Promise<void>>()

// Puts the photo on the land, once; one that didn't come is asked for again next time.
export function addPhoto(land: Land, width: number): Promise<void> {
  const known = loading.get(land)
  if (known) return known
  const job = load(land, width).then((photo) => void (land.photo = photo))
  loading.set(land, job)
  job.catch(() => loading.delete(land))
  return job
}
