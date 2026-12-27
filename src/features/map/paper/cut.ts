import { memoOne } from '../../../utils/memo'
import { blurred, type Heights } from '../terrain/heights'
import { blurRadius, layerLevels } from './levels'
import { contourRings, ringArea } from './contours'

// Coordinates are terrain cells, counted from the rectangle's corner.
export interface Peak {
  name: string
  ele: number
  x: number
  y: number
}

export interface PaperGround {
  heights: Heights
  // Heights around the whole route, sorted: the sheets are cut the same however the view moves.
  range: Float32Array
  // Lakes and the sea, filled under the nonzero rule.
  water: Float32Array[]
  peaks: Peak[]
}

export function polygonPath(rings: Float32Array[]): Path2D {
  const path = new Path2D()
  for (const ring of rings) {
    path.moveTo(ring[0], ring[1])
    for (let i = 2; i < ring.length; i += 2) path.lineTo(ring[i], ring[i + 1])
    path.closePath()
  }
  return path
}

export interface PaperSheets {
  // From the lowest up, in cells.
  sheets: Path2D[]
  water: Path2D | null
}

// Scraps smaller than this (in cells) are noise.
const MIN_SCRAP = 24

// Every other point is enough for a smoothed line and halves the work of drawing it. Picked by the cell it lies in,
// not by its turn, so the same place is cut the same in any area.
export function thinned(ring: Float32Array): Float32Array {
  const out: number[] = []
  for (let i = 0; i < ring.length; i += 2) if (((Math.floor(ring[i]) + Math.floor(ring[i + 1])) & 1) === 0) out.push(ring[i], ring[i + 1])
  return out.length >= 12 ? Float32Array.from(out) : ring
}

// Through the middles of the sides, with the corners as controls: a line cut in one move of the scissors.
function cutPath(rings: Float32Array[]): Path2D {
  const path = new Path2D()
  for (const full of rings) {
    if (Math.abs(ringArea(full)) < MIN_SCRAP) continue
    const ring = thinned(full)
    const n = ring.length
    path.moveTo((ring[n - 2] + ring[0]) / 2, (ring[n - 1] + ring[1]) / 2)
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n
      path.quadraticCurveTo(ring[i], ring[i + 1], (ring[i] + ring[j]) / 2, (ring[i + 1] + ring[j + 1]) / 2)
    }
    path.closePath()
  }
  return path
}

const smoothed = memoOne((data: Float32Array, cols: number, rows: number, radius: number) => blurred(data, cols, rows, radius))

const cut = new WeakMap<PaperGround, Map<number, PaperSheets>>()

export function paperSheets(ground: PaperGround, layers: number): PaperSheets {
  let known = cut.get(ground)
  if (!known) cut.set(ground, (known = new Map()))
  let result = known.get(layers)
  if (!result) {
    const { data, cols, rows } = ground.heights
    const levels = layerLevels(ground.range, layers)
    const smooth = levels.length ? smoothed(data, cols, rows, blurRadius(levels)) : data
    result = {
      sheets: levels.map((level) => cutPath(contourRings(smooth, cols, rows, level))),
      water: ground.water.length ? polygonPath(ground.water) : null,
    }
    known.set(layers, result)
  }
  return result
}
