import { BARE, BUILT, ICE, landAt, SLOPE, WATER, WOOD, type Land } from '../../data/land'
import { hash, mix } from '../../data/noise'
import type { Folded } from '../look'

// The side of a face.
const STEP = 0.05
const ROW = STEP * 0.87
// More than this and the net would tangle.
const LOOSE = 0.3
const COLS = 900

export const SHEETS = ['meadow', 'forest', 'water', 'town', 'rock', 'ice'] as const

type Point = [x: number, z: number]

// Corners lie where the land has them to give: on the shore, else on a top or in a hollow.
function corner(land: Land, x: number, z: number, i: number, j: number): Point {
  const wet = (a: number, b: number) => landAt(land, land.cover, a, b, WATER) / 255 - 0.5
  const tries = Array.from({ length: 12 }, (_, k): Point => {
    const a = (k / 12 + hash(i, j, 1)) * Math.PI * 2
    const r = LOOSE * STEP * (0.35 + 0.65 * hash(i, j, 2 + k))
    return [x + Math.cos(a) * r, z + Math.sin(a) * r]
  })
  const here = wet(x, z)
  for (let k = 0; k < tries.length; k++) {
    const [a, b] = tries[k]
    if (wet(a, b) > 0 === here > 0) continue
    let [from, to] = [0, 1]
    for (let n = 0; n < 6; n++) {
      const t = (from + to) / 2
      if (wet(mix(x, a, t), mix(z, b, t)) > 0 === here > 0) from = t
      else to = t
    }
    return [mix(x, a, to), mix(z, b, to)]
  }
  const heights = tries.map(([a, b]) => landAt(land, land.heights, a, b))
  const mean = heights.reduce((s, h) => s + h, 0) / heights.length
  let best = 0
  heights.forEach((h, k) => Math.abs(h - mean) > Math.abs(heights[best] - mean) && (best = k))
  return tries[best]
}

export function fold(land: Land): Folded {
  const { hx, hz } = land.block
  const [across, down] = [Math.max(2, Math.round((2 * hx) / STEP)), Math.max(2, Math.round((2 * hz) / ROW))]
  const net = Array.from({ length: down + 1 }, (_, j) => {
    const z = -hz + (2 * hz * j) / down
    // Every other row is shifted by half a step; the walls stay straight.
    const odd = j % 2
    return Array.from({ length: across + 1 + odd }, (_, i): Point => {
      const x = odd ? Math.min(hx, Math.max(-hx, -hx + (2 * hx * (i - 0.5)) / across)) : -hx + (2 * hx * i) / across
      const [side, end] = [i === 0 || i === across + odd, j === 0 || j === down]
      if (side && end) return [x, z]
      const slide = (hash(i, j, 3) - 0.5) * LOOSE
      if (end) return [x + slide * STEP, z]
      return side ? [x, z + slide * ROW] : corner(land, x, z, i, j)
    })
  })
  const faces: [Point, Point, Point][] = []
  for (let j = 0; j < down; j++) {
    const [even, odd] = j % 2 ? [net[j + 1], net[j]] : [net[j], net[j + 1]]
    for (let i = 0; i <= across; i++) {
      faces.push([even[i], odd[i], odd[i + 1]])
      if (i < across) faces.push([even[i], odd[i + 1], even[i + 1]])
    }
  }

  const rows = Math.round((COLS * hz) / hx)
  const data = new Float32Array(COLS * rows)
  const corners = new Float32Array(faces.length * 9)
  const sheets = new Float32Array(faces.length * 4)
  faces.forEach((face, f) => {
    const high = face.map(([x, z]) => landAt(land, land.heights, x, z))
    face.forEach(([x, z], k) => corners.set([x, z, high[k]], f * 9 + k * 3))
    const [a, b, c] = face.map(([x, z]): Point => [((x / hx + 1) / 2) * (COLS - 1), ((z / hz + 1) / 2) * (rows - 1)])
    const area = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    const span = (k: 0 | 1, most: number) => [Math.max(0, Math.ceil(Math.min(a[k], b[k], c[k]) - 0.01)), Math.min(most, Math.floor(Math.max(a[k], b[k], c[k]) + 0.01))]
    const [[left, right], [top, bottom]] = [span(0, COLS - 1), span(1, rows - 1)]
    for (let q = top; q <= bottom; q++) {
      for (let p = left; p <= right; p++) {
        const u = ((b[1] - c[1]) * (p - c[0]) + (c[0] - b[0]) * (q - c[1])) / area
        const v = ((c[1] - a[1]) * (p - c[0]) + (a[0] - c[0]) * (q - c[1])) / area
        if (u > -0.01 && v > -0.01 && u + v < 1.01) data[q * COLS + p] = u * high[0] + v * high[1] + (1 - u - v) * high[2]
      }
    }
    sheets.set([SHEETS.indexOf(sheetOf(land, face)), hash(f, 5), hash(f, 6), 0], f * 4)
  })
  return { heights: { cols: COLS, rows, channels: 1, data }, corners, sheets }
}

const INSIDE = [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4], [3, 3, 1], [3, 1, 3], [1, 3, 3]].map((w) => w.map((v) => v / (w[0] + w[1] + w[2])))

// What the most of a face is.
function sheetOf(land: Land, face: readonly Point[]): (typeof SHEETS)[number] {
  const mean = (read: (x: number, z: number) => number) => INSIDE.reduce((s, w) => s + read(...([0, 1].map((k) => w.reduce((t, v, i) => t + v * face[i][k], 0)) as Point)), 0) / INSIDE.length / 255
  const cover = (k: number) => mean((x, z) => landAt(land, land.cover, x, z, k))
  const ways = (k: number) => mean((x, z) => landAt(land, land.ways, x, z, k))
  if (cover(WATER) > 0.5) return 'water'
  if (ways(ICE) > 0.5) return 'ice'
  if (cover(WOOD) > 0.45) return 'forest'
  if (cover(BARE) > 0.45 || ways(SLOPE) > 0.72) return 'rock'
  return cover(BUILT) > 0.4 ? 'town' : 'meadow'
}
