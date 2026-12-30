import { landAt, sample, WATER, type Grid, type Land } from './land'
import { mix, noise, smooth } from './noise'

// The land that stands up from a printed map: a belt along the ride with all that the ride goes around.
export interface Belt {
  // How far inside the belt a place is; below 0 it is only printed.
  depth: (x: number, z: number) => number
  // From the shore, below 0 on the sea.
  shore: (x: number, z: number) => number
  // Metres above the paper.
  heights: Grid<Float32Array>
  // For the ground's shader: the way to the sea, the way to a lake, the depth, and the height counted in contour lines.
  fields: Grid<Float32Array>
}

export const REACH = 0.15
const COLS = 1024
// Half of the belt's edge.
export const EDGE = 0.009
const LIP = 0.026
// Low land is raised more than high mountains, by how tall it is on the model.
const RAISE = { low: 1.45, high: 0.95, from: 0.18, to: 0.34 }
// Off the ends of the sheet.
const MARGIN = 0.04
// Ends of a ride this close count as a loop.
const CLOSED = 1.2 * REACH
// Metres above the sea; water that lies higher is a lake, however large.
const SEA_LEVEL = 4
const LEAST_SEA = 0.012
const CONTOURS = [5, 10, 20, 50, 100, 200, 500]
const MOST_CONTOURS = 14

export const fbm = (x: number, y: number, octaves = 4) => {
  let [sum, part] = [0, 0.5]
  for (let i = 0; i < octaves; i++) {
    sum += part * noise(x, y)
    ;[x, y, part] = [x * 2.03 + 7.1, y * 2.03 + 3.7, part / 2]
  }
  return sum
}

// In dots, to the nearest dot that is on.
function distances(cols: number, rows: number, on: (k: number) => boolean): Float32Array {
  const d = Float32Array.from({ length: cols * rows }, (_, k) => (on(k) ? 0 : 1e6))
  const pass = (from: number, step: number) => {
    for (let n = 0, k = from; n < d.length; n++, k += step) {
      const i = k % cols
      const [before, after] = step > 0 ? [i > 0, i + 1 < cols] : [i + 1 < cols, i > 0]
      const up = k - step * cols
      let v = d[k]
      if (before) v = Math.min(v, d[k - step] + 1)
      if (up >= 0 && up < d.length) {
        v = Math.min(v, d[up] + 1)
        if (before) v = Math.min(v, d[up - step] + Math.SQRT2)
        if (after) v = Math.min(v, d[up + step] + Math.SQRT2)
      }
      d[k] = v
    }
  }
  pass(0, 1)
  pass(d.length - 1, -1)
  return d
}

// All that can be reached from the first dots over dots that are `open`.
function spread(cols: number, first: readonly number[], seen: Uint8Array, open: (k: number) => boolean): number[] {
  const all: number[] = []
  const go = (k: number) => {
    if (k < 0 || k >= seen.length || seen[k] || !open(k)) return
    seen[k] = 1
    all.push(k)
  }
  first.forEach(go)
  for (let q = 0; q < all.length; q++) {
    const k = all[q]
    if (k % cols) go(k - 1)
    if ((k + 1) % cols) go(k + 1)
    go(k - cols)
    go(k + cols)
  }
  return all
}

function build(land: Land): Belt {
  const { block, line, cover, low, metre } = land
  const { hx, hz } = block
  const cols = Math.round(COLS * hx)
  const rows = Math.round(COLS * hz)
  const dot = (2 * hx) / (cols - 1)
  const total = cols * rows
  const part = (k: number) => [(k % cols) / (cols - 1), Math.floor(k / cols) / (rows - 1)] as const

  const ride = new Uint8Array(total)
  for (let i = 0; i < line.length; i += 2) ride[Math.round((line[i + 1] / hz / 2 + 0.5) * (rows - 1)) * cols + Math.round((line[i] / hx / 2 + 0.5) * (cols - 1))] = 1
  const near = distances(cols, rows, (k) => !!ride[k])
  const rim = Array.from({ length: total }, (_, k) => k).filter((k) => k < cols || k >= total - cols || k % cols === 0 || k % cols === cols - 1)
  const outside = new Uint8Array(total)
  spread(cols, rim, outside, (k) => near[k] * dot > CLOSED)
  const away = distances(cols, rows, (k) => !!ride[k] || (!outside[k] && near[k] * dot > CLOSED))

  const water = new Uint8Array(total)
  for (let k = 0; k < total; k++) water[k] = sample(cover, ...part(k), WATER) > 127 ? 1 : 0
  const seen = new Uint8Array(total)
  const sea = new Uint8Array(total)
  for (let k = 0; k < total; k++) {
    if (!water[k] || seen[k]) continue
    const all = spread(cols, [k], seen, (n) => !!water[n])
    if (all.length < total * LEAST_SEA) continue
    const levels = all.map((n) => low + sample(land.heights, ...part(n))).sort((a, b) => a - b)
    if (levels[levels.length >> 1] <= SEA_LEVEL) for (const n of all) sea[n] = 1
  }
  const signed = (on: (k: number) => boolean) => {
    const [to, from] = [distances(cols, rows, on), distances(cols, rows, (k) => !on(k))]
    return to.map((v, k) => (on(k) ? 0.5 - from[k] : v - 0.5) * dot)
  }
  const toSea = signed((k) => !!sea[k])
  const toLake = signed((k) => !!water[k] && !sea[k])

  const range = land.heights.data.reduce((a, b) => Math.max(a, b), 0)
  const contour = CONTOURS.find((m) => range / m < MOST_CONTOURS) ?? CONTOURS[CONTOURS.length - 1]
  const raise = mix(RAISE.low, RAISE.high, smooth(RAISE.from, RAISE.to, range * metre))
  const data = new Float32Array(total)
  const fields = new Float32Array(total * 4)
  for (let k = 0; k < total; k++) {
    const [u, v] = part(k)
    const [x, z] = [(u * 2 - 1) * hx, (v * 2 - 1) * hz]
    const wavy = 0.17 * (fbm(x * 5 + 20, z * 5 + 31) - 0.45) + 0.012 * (noise(x * 60, z * 60) - 0.5)
    const depth = Math.min(REACH - away[k] * dot - wavy, Math.min(hx - Math.abs(x), hz - Math.abs(z)) - MARGIN)
    const height = sample(land.heights, u, v)
    // Very far from both seas and lakes the shader needs no exact number.
    fields.set([Math.min(9, toSea[k]), Math.min(9, toLake[k]), depth, height / contour], k * 4)
    const stands = smooth(-EDGE, EDGE, depth) * smooth(-0.001, 0.016, toSea[k])
    if (!stands) continue
    const lip = (LIP / metre) * (0.75 + 0.5 * fbm(x * 22, z * 22, 3))
    // It comes down to the paper and to the sea.
    data[k] = stands * (lip + height * raise * (0.22 + 0.78 * smooth(0, 0.15, depth)) * (0.35 + 0.65 * smooth(0, 0.1, toSea[k])))
  }
  const grid: Grid<Float32Array> = { cols, rows, channels: 4, data: fields }
  return {
    depth: (x, z) => landAt(land, grid, x, z, 2),
    shore: (x, z) => landAt(land, grid, x, z, 0),
    heights: { cols, rows, channels: 1, data },
    fields: grid,
  }
}

const known = new WeakMap<Land, Belt>()

export function beltOf(land: Land): Belt {
  const belt = known.get(land) ?? build(land)
  known.set(land, belt)
  return belt
}
