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
// The work is cut into pieces about this long, so that the page goes on answering.
const PIECE_MS = 16
// Half of the belt's edge.
export const EDGE = 0.009
const LIP = 0.026
// Low land is raised more than high mountains, by how tall it is on the model.
const RAISE = { low: 1.45, high: 0.95, from: 0.18, to: 0.34 }
// Off the ends of the sheet.
const MARGIN = 0.04
// At the bottom of the sheet, for the title.
const TITLE_STRIP = 0.21
// Further from the ride than this the edge of the belt needs no waves.
const CALM = { from: 0.34, to: 0.42 }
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

// In dots, to the nearest dot marked with `mark`.
function distances(cols: number, rows: number, marks: Uint8Array, mark = 1): Float32Array {
  const d = new Float32Array(cols * rows)
  for (let k = 0; k < d.length; k++) d[k] = marks[k] === mark ? 0 : 1e6
  const pass = (from: number, step: number) => {
    const row = step * cols
    for (let n = 0, k = from; n < d.length; n++, k += step) {
      let v = d[k]
      if (!v) continue
      const i = n % cols
      if (i > 0) v = Math.min(v, d[k - step] + 1)
      if (n >= cols) {
        v = Math.min(v, d[k - row] + 1)
        if (i > 0) v = Math.min(v, d[k - row - step] + Math.SQRT2)
        if (i + 1 < cols) v = Math.min(v, d[k - row + step] + Math.SQRT2)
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

// Stops for a moment wherever it yields.
function* build(land: Land, longer: number): Generator<void, Belt> {
  const { block, line, cover, low, metre } = land
  const { hx, hz } = block
  const cols = Math.round(longer * hx)
  const rows = Math.round(longer * hz)
  const dot = (2 * hx) / (cols - 1)
  const total = cols * rows
  const u = (k: number) => (k % cols) / (cols - 1)
  const v = (k: number) => Math.floor(k / cols) / (rows - 1)
  const marks = (on: (k: number) => boolean) => {
    const out = new Uint8Array(total)
    for (let k = 0; k < total; k++) if (on(k)) out[k] = 1
    return out
  }

  const ride = new Uint8Array(total)
  for (let i = 0; i < line.length; i += 2) ride[Math.round((line[i + 1] / hz / 2 + 0.5) * (rows - 1)) * cols + Math.round((line[i] / hx / 2 + 0.5) * (cols - 1))] = 1
  const near = distances(cols, rows, ride)
  yield
  const rim: number[] = []
  for (let i = 0; i < cols; i++) rim.push(i, total - 1 - i)
  for (let j = 0; j < rows; j++) rim.push(j * cols, (j + 1) * cols - 1)
  const outside = new Uint8Array(total)
  spread(cols, rim, outside, (k) => near[k] * dot > CLOSED)
  yield
  const away = distances(cols, rows, marks((k) => !!ride[k] || (!outside[k] && near[k] * dot > CLOSED)))
  yield

  const water = marks((k) => sample(cover, u(k), v(k), WATER) > 127)
  yield
  const seen = new Uint8Array(total)
  const sea = new Uint8Array(total)
  for (let k = 0; k < total; k++) {
    if (!water[k] || seen[k]) continue
    const all = spread(cols, [k], seen, (n) => !!water[n])
    if (all.length < total * LEAST_SEA) continue
    let deep = 0
    for (const n of all) if (low + sample(land.heights, u(n), v(n)) <= SEA_LEVEL) deep++
    if (deep * 2 > all.length) for (const n of all) sea[n] = 1
    yield
  }
  function* signed(on: Uint8Array): Generator<void, Float32Array> {
    // Very far; the shader needs no exact number.
    if (!on.includes(1)) return new Float32Array(total).fill(9)
    const to = distances(cols, rows, on)
    yield
    const from = distances(cols, rows, on, 0)
    yield
    return to.map((far, k) => (on[k] ? 0.5 - from[k] : far - 0.5) * dot)
  }
  const toSea = yield* signed(sea)
  const toLake = yield* signed(marks((k) => !!water[k] && !sea[k]))

  const range = land.heights.data.reduce((a, b) => Math.max(a, b), 0)
  const contour = CONTOURS.find((m) => range / m < MOST_CONTOURS) ?? CONTOURS[CONTOURS.length - 1]
  const raise = mix(RAISE.low, RAISE.high, smooth(RAISE.from, RAISE.to, range * metre))
  const data = new Float32Array(total)
  const fields = new Float32Array(total * 4)
  for (let k = 0; k < total; k++) {
    if (k % cols === 0) yield
    const [x, z] = [(u(k) * 2 - 1) * hx, (v(k) * 2 - 1) * hz]
    const far = away[k] * dot
    const waves = 1 - smooth(CALM.from, CALM.to, far)
    const wavy = waves && waves * (0.17 * (fbm(x * 5 + 20, z * 5 + 31) - 0.45) + 0.012 * (noise(x * 60, z * 60) - 0.5))
    const depth = Math.min(REACH - far - wavy, Math.min(hx - Math.abs(x), hz - Math.abs(z)) - MARGIN, hz - z - TITLE_STRIP - 0.3 * Math.max(0, wavy))
    const height = sample(land.heights, u(k), v(k))
    fields[k * 4] = Math.min(9, toSea[k])
    fields[k * 4 + 1] = Math.min(9, toLake[k])
    fields[k * 4 + 2] = depth
    fields[k * 4 + 3] = height / contour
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

// Works the belt out ahead, a piece at a time; without it the first to ask waits for the whole.
export async function readyBelt(land: Land, longer = COLS): Promise<void> {
  if (known.has(land)) return
  const work = build(land, longer)
  let from = performance.now()
  for (let piece = work.next(); ; piece = work.next()) {
    if (piece.done) return void known.set(land, piece.value)
    if (performance.now() - from < PIECE_MS) continue
    await new Promise((r) => setTimeout(r, 0))
    from = performance.now()
  }
}

export function beltOf(land: Land): Belt {
  const ready = known.get(land)
  if (ready) return ready
  const work = build(land, COLS)
  for (;;) {
    const piece = work.next()
    if (!piece.done) continue
    known.set(land, piece.value)
    return piece.value
  }
}
