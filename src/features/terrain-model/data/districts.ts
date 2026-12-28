import { hash, noise } from './noise'
import type { Building } from './sights'
import type { Block } from './block'
import type { Grid } from './land'

// What a part of a town is made of. `block` is a slab of flats of a few storeys, `high` one of ten or so.
export const KINDS = ['house', 'tenement', 'block', 'high', 'hall'] as const
export type Kind = (typeof KINDS)[number]

const COLS = 100
// Smaller than this a cell holds too few buildings to tell a housing estate from an old town.
const MIN_CELL_M = 110
const OLD_TOWN = 0.32
// Nothing on the map is this low but what has no height given.
const UNKNOWN_HEIGHT = 5
const MOST = 1500

const [HOUSE, TENEMENT, BLOCK, HIGH] = [0, 1, 2, 3]

const slab = (b: Building) => b.long >= 34 && b.wide >= 8.5 && b.wide <= 22 && b.long / b.wide >= 2.2

// Which kind it is by its size alone; null for one that only its neighbours can tell.
export function kindOf(b: Building): Kind | null {
  if (b.height >= 26 && b.area >= 180) return 'high'
  if (b.height >= 10.5) return slab(b) ? 'block' : 'tenement'
  if (b.height <= UNKNOWN_HEIGHT && slab(b) && b.wide <= 17) return null
  return b.area >= MOST && b.wide >= 18 ? 'hall' : 'house'
}

// How much of each kind stands in each cell, in square metres; all zeros where the map wasn't read.
export function readDistricts(buildings: readonly Building[], { hx, hz, metresPerUnit }: Block): Grid<Float32Array> {
  const cell = Math.max((2 * hx) / COLS, MIN_CELL_M / metresPerUnit)
  const cols = Math.max(2, Math.round((2 * hx) / cell))
  const rows = Math.max(2, Math.round((2 * hz) / cell))
  const channels = KINDS.length
  const raw = new Float32Array(cols * rows * channels)
  const unsure = new Float32Array(cols * rows)
  const ground = new Float32Array(cols * rows)
  for (const b of buildings) {
    // Sheds and courtyards say nothing.
    if (b.area < 40) continue
    const i = Math.round((b.x / hx / 2 + 0.5) * (cols - 1))
    const j = Math.round((b.z / hz / 2 + 0.5) * (rows - 1))
    if (i < 0 || j < 0 || i >= cols || j >= rows) continue
    const at = j * cols + i
    const kind = kindOf(b)
    ground[at] += b.area
    if (kind) raw[at * channels + KINDS.indexOf(kind)] += Math.min(b.area, MOST)
    else unsure[at] += Math.min(b.area, MOST)
  }
  const cellArea = ((2 * hx * metresPerUnit) / (cols - 1)) * ((2 * hz * metresPerUnit) / (rows - 1))
  for (let at = 0; at < ground.length; at++) {
    const k = at * channels
    raw[k + (raw[k + BLOCK] + raw[k + HIGH] > 0 ? BLOCK : HOUSE)] += unsure[at]
    // Long fronts in a close-built town are its tenements.
    if (ground[at] / cellArea > OLD_TOWN) {
      raw[k + TENEMENT] += raw[k + BLOCK]
      raw[k + BLOCK] = 0
    } else if (raw[k + BLOCK] + raw[k + HIGH] > raw[k + TENEMENT]) {
      // And what stands loosely among slabs is flats too.
      raw[k + BLOCK] += raw[k + TENEMENT]
      raw[k + TENEMENT] = 0
    }
  }
  const data = new Float32Array(raw.length)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      for (let b = Math.max(0, j - 1); b <= Math.min(rows - 1, j + 1); b++) {
        for (let a = Math.max(0, i - 1); a <= Math.min(cols - 1, i + 1); a++) {
          const share = (a === i ? 2 : 1) * (b === j ? 2 : 1)
          for (let c = 0; c < channels; c++) data[(j * cols + i) * channels + c] += (raw[(b * cols + a) * channels + c] * share) / 16
        }
      }
    }
  }
  return { cols, rows, channels, data }
}

export type Shares = readonly number[]
const ONLY_HOUSES: Shares = [1, 0, 0, 0, 0]
const TOO_FEW = 60
const ALIKE = 0.15

// The kinds at a place as parts of 1. Where the map wasn't read, the town goes on like some part of it that was read and
// is built up as closely.
export function districtsAt({ block: { hx, hz }, districts }: { block: Block; districts: Grid<Float32Array> }, cityAt: (x: number, z: number) => number): (x: number, z: number) => Shares {
  const { cols, rows, channels, data } = districts
  const known = new Map<number, { shares: Shares; city: number }>()
  for (let at = 0; at < cols * rows; at++) {
    const own = Array.from(data.subarray(at * channels, (at + 1) * channels))
    const sum = own.reduce((a, b) => a + b, 0)
    if (sum < TOO_FEW) continue
    const [x, z] = [((at % cols) / (cols - 1) - 0.5) * 2 * hx, (Math.floor(at / cols) / (rows - 1) - 0.5) * 2 * hz]
    known.set(at, { shares: own.map((v) => v / sum), city: cityAt(x, z) })
  }
  const list = [...known.values()]
  return (x, z) => {
    const at = Math.round((z / hz / 2 + 0.5) * (rows - 1)) * cols + Math.round((x / hx / 2 + 0.5) * (cols - 1))
    const own = known.get(at)
    if (own) return own.shares
    if (!list.length) return ONLY_HOUSES
    const city = cityAt(x, z)
    const alike = list.filter((c) => Math.abs(c.city - city) < ALIKE)
    if (!alike.length) return ONLY_HOUSES
    // Slowly changing over the land, so whole districts come out alike.
    const pick = (noise(x * 4 + 3, z * 4 + 9) * 4 + hash(Math.round(x * 5), Math.round(z * 5), 7)) % 1
    return alike[Math.floor(pick * alike.length)].shares
  }
}
