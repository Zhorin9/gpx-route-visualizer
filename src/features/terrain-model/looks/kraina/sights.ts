import { landAt, SLOPE, WATER, type Land } from '../../data/land'
import { hash } from '../../data/noise'
import type { Sight, SightKind } from '../../data/sights'
import { DEFAULT_VIEW } from '../../types'
import type { Prop } from '../look'
import { cityAround } from './buildings'
import { nearest, onStream, ring, spots } from './spots'

// Far larger than life. `wide` is the ground each one needs, `tall` its height, `most` how many of a kind a block takes.
const SIZES: Record<SightKind, { size: number; wide: number; tall: number; most: number }> = {
  sailship: { size: 0.05, wide: 0.052, tall: 0.07, most: 1 },
  castle: { size: 0.054, wide: 0.072, tall: 0.078, most: 2 },
  keep: { size: 0.038, wide: 0.042, tall: 0.065, most: 2 },
  ruin: { size: 0.038, wide: 0.041, tall: 0.04, most: 2 },
  tower: { size: 0.03, wide: 0.02, tall: 0.075, most: 2 },
  church: { size: 0.03, wide: 0.034, tall: 0.068, most: 4 },
}
const APART = 0.2
const FROM_WAY = 0.012
// How far one may be moved from its real place to stand clear of the ride and the shore.
const MOVE = 0.14
const BOAT = 0.021
const BOAT_ROOM = 0.03
const MOST_BOATS = 7
// A ship shows its side in the first view.
const BROADSIDE = -0.75

const PLAIN = { name: 'wall', pick: 0 }
const NAMED_TOWER = /wież|tower|turm|latarni|lighthouse|rozhledn/i

function afloat(land: Land, x: number, z: number, room: number) {
  const { hx, hz } = land.block
  return [[x, z], ...ring(x, z, room), ...ring(x, z, room / 2)].every(([a, b]) => Math.abs(a) < hx && Math.abs(b) < hz && landAt(land, land.cover, a, b, WATER) > 200)
}

const CHURCHES = ['church', 'churchTwin', 'churchBrick']

// Each church on a block is different as long as there are enough of them.
function churchForm(land: Land, { make, x, z }: Sight, seed: number, used: readonly string[]) {
  if (make === 'eastern') return 'churchEastern'
  const village = cityAround(land)(x, z) < 0.3
  const mountains = land.low + landAt(land, land.heights, x, z) > 480
  if (make === 'wooden' || (village && mountains && seed < 0.5)) return 'churchWood'
  const fitting = mountains ? CHURCHES.slice(0, 2) : CHURCHES
  const from = Math.floor(seed * 97) % fitting.length
  const order = fitting.map((_, i) => fitting[(from + i) % fitting.length])
  return order.find((k) => !used.includes(k)) ?? order[0]
}

export function placeSights(land: Land): Prop[] {
  const { hx, hz } = land.block
  const near = nearest(land.line, 0.12)
  const yaw = (DEFAULT_VIEW.yaw * Math.PI) / 180
  const steep = Math.tan((DEFAULT_VIEW.pitch * Math.PI) / 180)
  const out: Prop[] = []

  const fits = (kind: SightKind, x: number, z: number) => {
    const { wide, tall } = SIZES[kind]
    if (Math.abs(x) > hx - wide || Math.abs(z) > hz - wide || out.some((p) => Math.hypot(p.x - x, p.z - z) < p.wide + wide)) return false
    // In the first view it hides none of the ride.
    for (let t = 0; t <= tall / steep; t += 0.01) if (near(x - Math.sin(yaw) * t, z - Math.cos(yaw) * t) < wide * 0.8 + FROM_WAY) return false
    if (near(x, z) < wide + FROM_WAY) return false
    if (kind === 'sailship') return afloat(land, x, z, wide * 0.8)
    return [[x, z], ...ring(x, z, wide * 0.8)].every(([a, b]) => landAt(land, land.cover, a, b, WATER) < 40) && !onStream(land, x, z, wide * 0.8) && !onStream(land, x, z, wide * 0.4) && landAt(land, land.ways, x, z, SLOPE) < 150
  }

  for (const kind of ['sailship', 'castle', 'keep', 'ruin', 'tower', 'church'] as const) {
    const { size, wide, tall, most } = SIZES[kind]
    const found = land.sights
      .filter((s) => s.kind === kind && Math.abs(s.x) < hx && Math.abs(s.z) < hz)
      .map((s) => ({ ...s, order: Math.min(0.2, near(s.x, s.z)) + s.rank * 0.004 - (kind === 'tower' && NAMED_TOWER.test(s.name) ? 1 : 0) }))
      .sort((a, b) => a.order - b.order || a.x - b.x || a.z - b.z)
    let count = 0
    for (const s of found) {
      if (count >= most) break
      if (out.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < APART * (p.kind.startsWith(kind) ? 1 : 0.4))) continue
      const spot = around(s.x, s.z, (x, z) => fits(kind, x, z))
      if (!spot) continue
      count++
      const seed = hash(Math.round(s.x * 1000), Math.round(s.z * 1000), 300)
      const form = kind === 'church' ? churchForm(land, s, seed, out.map((p) => p.kind)) : kind
      out.push({ kind: form, x: spot[0], z: spot[1], size: [size, size, size], turn: (kind === 'sailship' ? BROADSIDE : -0.3) + (seed - 0.5) * 0.4, paint: [PLAIN, PLAIN], seed, tall, wide, stays: true })
    }
  }
  return out
}

function around(x: number, z: number, good: (x: number, z: number) => boolean): [number, number] | null {
  for (let r = 0; r <= MOVE; r += 0.01) {
    const steps = Math.max(1, Math.round(r / 0.0016))
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2
      const at: [number, number] = [x + r * Math.cos(a), z + r * Math.sin(a)]
      if (good(...at)) return at
    }
  }
  return null
}

// Made up, like the fields: a few boats where there is room to sail.
export function boats(land: Land, sights: readonly Prop[]): Prop[] {
  const near = nearest(land.line, 0.06)
  const out: Prop[] = []
  const free = spots(land, 0.05, 0.05, 0.8, BOAT_ROOM, 400).filter(({ x, z }) => near(x, z) > 0.05 && afloat(land, x, z, BOAT_ROOM))
  for (const { x, z, random } of free.sort((a, b) => a.random(2) - b.random(2))) {
    if (out.length >= MOST_BOATS) break
    if (sights.some((s) => Math.hypot(s.x - x, s.z - z) < s.wide + 0.05) || out.some((b) => Math.hypot(b.x - x, b.z - z) < 0.17)) continue
    const s = BOAT * (0.85 + 0.35 * random(3))
    const hull = { name: 'boat', pick: random(4) }
    out.push({ kind: 'boat', x, z, size: [s, s, s], turn: BROADSIDE + (random(5) - 0.5) * 1.6, paint: [hull, hull], seed: random(6), tall: s * 1.75, wide: s })
  }
  return out
}
