import { landAt, ROADS, SLOPE, WATER, WOOD, type Land } from '../../data/land'
import { hash } from '../../data/noise'
import { LANDMARKS, landmarkOf, pickVariant } from '../../data/kinds'
import type { Place } from '../../data/places'
import { DEFAULT_VIEW } from '../../types'
import type { Prop, Room } from '../look'
import { cityTest } from './buildings'
import { nearest, onStream, ring } from './spots'

const FROM_WAY = 0.012
// How far one may stand from its real place.
const MOVE = 0.05
const UNEVEN = 0.8
const STREET = 0.31

// Of the place on Earth, so it stays with it whatever part of the land is shown.
const seedOf = ({ block: { cx, cy, unit } }: Land, { x, z }: Place, salt: number) => hash(Math.round((cx + x * unit) * 2 ** 22), Math.round((cy + z * unit) * 2 ** 22), salt)

// Stations, schools, cranes and the like: part of the town, but each at its real place. The ordinary houses make room for them.
export function placeLandmarks(land: Land, taken: (x: number, z: number, r: number) => boolean, scale = 1, room?: Room): Prop[] {
  const { hx, hz } = land.block
  const near = nearest(land.line, 0.25)
  const isCity = cityTest(land)
  const yaw = (DEFAULT_VIEW.yaw * Math.PI) / 180
  const steep = Math.tan((DEFAULT_VIEW.pitch * Math.PI) / 180)
  const out: Prop[] = []

  const fits = (x: number, z: number, wide: number, uneven: number) => {
    if (room && !room(x, z, wide)) return false
    if (Math.abs(x) > hx - wide || Math.abs(z) > hz - wide || near(x, z) < wide + FROM_WAY * scale) return false
    if (taken(x, z, wide) || out.some((p) => Math.hypot(p.x - x, p.z - z) < p.wide + wide)) return false
    if (landAt(land, land.ways, x, z, ROADS) > 64 || landAt(land, land.ways, x, z, SLOPE) > 153) return false
    const around = [[x, z], ...ring(x, z, wide * 0.8)]
    if (!around.every(([a, b]) => landAt(land, land.cover, a, b, WATER) < 40 && landAt(land, land.cover, a, b, WOOD) < 90)) return false
    const heights = around.map(([a, b]) => landAt(land, land.heights, a, b) * land.metre)
    return Math.max(...heights) - Math.min(...heights) < uneven * wide && !onStream(land, x, z, wide * 0.8)
  }
  // In the first view it would sink for the ride to be seen.
  const inFront = (x: number, z: number, wide: number, tall: number) => {
    for (let t = 0; t <= tall / steep; t += 0.01) if (near(x - Math.sin(yaw) * t, z - Math.cos(yaw) * t) < wide + 0.013) return true
    return false
  }
  const toWater = (x: number, z: number) => {
    const [a, b] = [...ring(0, 0, 0.05), ...ring(0, 0, 0.1)].reduce(([a, b], [i, j]) => [a + i * landAt(land, land.cover, x + i, z + j, WATER), b + j * landAt(land, land.cover, x + i, z + j, WATER)], [0, 0])
    return a || b ? Math.atan2(-b, a) : STREET
  }

  for (const kind of Object.keys(LANDMARKS)) {
    const { most, apart, wide, uneven = UNEVEN, toWater: turned, variants } = landmarkOf(kind)!
    const found = land.places
      .filter((p) => p.kind === kind && Math.abs(p.x) < hx && Math.abs(p.z) < hz)
      .map((place) => ({ place, order: Math.min(0.25, near(place.x, place.z)) - 0.2 * place.weight }))
      .sort((a, b) => a.order - b.order || a.place.x - b.place.x || a.place.z - b.place.z)
    const own: Prop[] = []
    for (const { place } of found) {
      if (own.length >= most) break
      if (own.some((p) => Math.hypot(p.x - place.x, p.z - place.z) < apart)) continue
      const [at, city] = [seedOf(land, place, 500), isCity(place.x, place.z)]
      // Different ones as long as there are enough.
      const variant = pickVariant(variants.filter((v) => !own.some((p) => p.kind === v.form)), at, city) ?? pickVariant(variants, at, city)
      if (!variant) continue
      const size = variant.size.map((s) => s * scale) as [number, number, number]
      const [w, tall] = [wide * scale, size[1] * variant.tall]
      const spot = around(place, (x, z) => fits(x, z, w, uneven) && !inFront(x, z, w, tall)) ?? around(place, (x, z) => fits(x, z, w, uneven))
      if (!spot) continue
      const [x, z] = spot
      const paint = variant.colours.map((name, i) => ({ name, pick: seedOf(land, place, 501 + i) })) as unknown as Prop['paint']
      const prop: Prop = { kind: variant.form, x, z, size, turn: turned ? toWater(x, z) : STREET + (seedOf(land, place, 503) - 0.5) * 0.6, paint, seed: seedOf(land, place, 504), tall, wide: w }
      own.push(prop)
      out.push(prop)
    }
  }
  return out
}

function around({ x, z }: Place, good: (x: number, z: number) => boolean): [number, number] | null {
  for (let r = 0; r <= MOVE; r += 0.006) {
    const steps = Math.max(1, Math.round(r / 0.0016))
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2
      const at: [number, number] = [x + r * Math.cos(a), z + r * Math.sin(a)]
      if (good(...at)) return at
    }
  }
  return null
}
