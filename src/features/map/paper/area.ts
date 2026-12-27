import type { MercatorFit } from '../../../utils/gpx'
import { rotate } from '../../../utils/geometry'
import type { RouteTransform } from '../../../types'
import { clamp } from '../../../utils/math'
import { MAX_TERRAIN_ZOOM, TILE, tileCount, type TileRect } from '../terrain/heights'

// A terrain cell takes 2 to 4 frame pixels: finer than the smoothing, coarse enough to fetch quickly.
const MAX_CELL = 4
const MAX_TILES = 48

export interface Bounds {
  x0: number
  y0: number
  x1: number
  y1: number
}

export function tilesIn(b: Bounds, z: number): TileRect {
  const n = 2 ** z
  const row = (y: number) => clamp(Math.floor(y * n), 0, n - 1)
  return { z, x0: Math.floor(b.x0 * n), y0: row(b.y0), x1: Math.floor(b.x1 * n), y1: row(b.y1) }
}

// The part of the world under a rectangle of the frame, in Web Mercator.
export function boundsUnder(fit: MercatorFit, t: RouteTransform, x0: number, y0: number, x1: number, y1: number): Bounds {
  const corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => {
    const r = rotate(x - t.x, y - t.y, -t.rotation)
    return { x: fit.x0 + r.x / t.scaleX / fit.scale, y: fit.y0 + r.y / t.scaleY / fit.scale }
  })
  const xs = corners.map((c) => c.x)
  const ys = corners.map((c) => c.y)
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }
}

export interface PaperArea {
  needed: TileRect
  // With spare ground around, so small moves fetch nothing.
  wanted: TileRect
}

// `spare`: how far past the frame the ground is fetched, in frame pixels.
export function paperArea(fit: MercatorFit, transform: RouteTransform, width: number, height: number, spare: number): PaperArea {
  const around = (by: number) => boundsUnder(fit, transform, -by, -by, width + by, height + by)
  const wide = around(spare)
  let z = clamp(Math.ceil(Math.log2((fit.scale * Math.abs(transform.scaleX)) / (TILE * MAX_CELL))), 0, MAX_TERRAIN_ZOOM)
  while (z > 0 && tileCount(tilesIn(wide, z)) > MAX_TILES) z--
  // The blur and the shadows reach a little past the frame.
  return { needed: tilesIn(around(Math.min(spare, 60)), z), wanted: tilesIn(wide, z) }
}
