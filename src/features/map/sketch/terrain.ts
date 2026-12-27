import { blurred } from '../terrain/heights'
import { clamp01 } from '../../../utils/math'

// Heights over a rectangle of Web Mercator (0–1 across the world).
export interface TerrainGrid {
  cols: number
  rows: number
  data: Float32Array
  x0: number
  y0: number
  x1: number
  y1: number
}

export interface Top {
  // Mercator.
  x: number
  y: number
  ele: number
  // Metres above the lowest ground around.
  relief: number
}

const MIN_RELIEF = 110
const MAX_TOPS = 900

export function downsampled(src: Float32Array, cols: number, rows: number, max: number) {
  const step = Math.max(1, Math.ceil(Math.max(cols, rows) / max))
  const w = Math.floor(cols / step)
  const h = Math.floor(rows / step)
  const data = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0
      for (let j = 0; j < step; j++) for (let i = 0; i < step; i++) sum += src[(y * step + j) * cols + x * step + i]
      data[y * w + x] = sum / (step * step)
    }
  return { data, cols: w, rows: h, step }
}

// The summits: points nothing around stands above, high enough over their surroundings. Flat country has none.
export function findTops(grid: TerrainGrid): Top[] {
  const { cols, rows } = grid
  const data = blurred(grid.data, cols, rows, 1)
  const r = Math.max(2, Math.round(Math.min(cols, rows) / 80))
  const tops: Top[] = []
  const at = (x: number, y: number) => data[Math.min(rows - 1, Math.max(0, y)) * cols + Math.min(cols - 1, Math.max(0, x))]
  for (let y = 1; y < rows - 1; y++)
    for (let x = 1; x < cols - 1; x++) {
      const h = data[y * cols + x]
      // Sea level and below is water or a polder.
      if (h <= 1 || h < at(x - 1, y) || h < at(x + 1, y) || h < at(x, y - 1) || h < at(x, y + 1)) continue
      let max = true
      for (let j = -r; j <= r && max; j++) for (let i = -r; i <= r; i++) if (at(x + i, y + j) > h) { max = false; break }
      if (!max) continue
      let low = h
      for (let a = 0; a < 16; a++) for (const d of [r * 2, r * 4]) low = Math.min(low, at(Math.round(x + Math.cos((a * Math.PI) / 8) * d), Math.round(y + Math.sin((a * Math.PI) / 8) * d)))
      if (h - low < MIN_RELIEF) continue
      tops.push({ x: grid.x0 + ((x + 0.5) / cols) * (grid.x1 - grid.x0), y: grid.y0 + ((y + 0.5) / rows) * (grid.y1 - grid.y0), ele: h, relief: h - low })
    }
  return tops.sort((a, b) => b.ele - a.ele || a.x - b.x || a.y - b.y).slice(0, MAX_TOPS)
}

const MIN_RANGE = 180

// How warm the watercolour of the slopes is, 0–255 per cell; null where the ground is too level to shade.
export function slopeTint(grid: TerrainGrid): { cols: number; rows: number; alpha: Uint8ClampedArray } | null {
  const sample = grid.data.filter((_, i) => i % 17 === 0).sort()
  const low = sample[Math.floor(sample.length * 0.02)]
  const high = sample[Math.floor(sample.length * 0.99)]
  if (high - low < MIN_RANGE) return null
  const soft = blurred(grid.data, grid.cols, grid.rows, 2)
  const alpha = new Uint8ClampedArray(soft.length)
  for (let i = 0; i < soft.length; i++) {
    const t = (soft[i] - low) / (high - low)
    alpha[i] = 255 * (0.65 * clamp01((t - 0.45) / 0.2) + 0.35 * clamp01((t - 0.75) / 0.15))
  }
  return { cols: grid.cols, rows: grid.rows, alpha }
}
