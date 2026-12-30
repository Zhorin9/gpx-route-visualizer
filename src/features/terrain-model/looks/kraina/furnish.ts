import { BARE, BUILT, ICE, landAt, ROADS, SLOPE, WATER, WAY, WOOD, type Land } from '../../data/land'
import { noise, smooth } from '../../data/noise'
import type { SightChoice } from '../../types'
import type { Prop, Room } from '../look'
import { placeBuildings } from './buildings'
import { placeLandmarks } from './landmarks'
import { boats, placeSights } from './sights'
import { nearest, onStream, spots } from './spots'

const TREE_STEP = 0.0205
const TREE = 0.0102
const TREE_FROM_WAY = 0.024
const TREE_FROM_HOUSE = 0.026

// A second set of places between the usual ones takes what is over 1.
function* places(land: Land, much: number, step: [number, number], loose: number, edge: number, salt: number) {
  for (const spot of spots(land, ...step, loose, edge, salt)) if (spot.random(20) < much) yield spot
  if (much > 1) for (const spot of spots(land, ...step, loose, edge, salt + 1000, 0.5)) if (spot.random(20) < much - 1) yield spot
}

// `size` is for looks with larger and fewer things.
export function furnish(land: Land, { trees, houses, sights: chosen }: { trees: number; houses: number; sights?: readonly SightChoice[] } = { trees: 1, houses: 1 }, size = 1, room?: Room): Prop[] {
  const cover = (x: number, z: number, k: number) => landAt(land, land.cover, x, z, k) / 255
  const ways = (x: number, z: number, k: number) => landAt(land, land.ways, x, z, k) / 255
  const toWay = nearest(land.line, 0.04 * size)
  const sights = placeSights(land, chosen, room)
  const near = (all: readonly Prop[]) => (x: number, z: number, r: number) => all.some((s) => Math.hypot(s.x - x, s.z - z) < s.wide + r)
  // Closer in size to the sights than to the houses.
  const landmarks = houses > 0 ? placeLandmarks(land, near(sights), Math.sqrt(size), room) : []
  const taken = near([...sights, ...landmarks])
  const { props: buildings, footings } = placeBuildings(land, houses, taken, size)
  const props: Prop[] = [...sights, ...boats(land, sights, room), ...landmarks, ...(room ? buildings.filter((p) => room(p.x, p.z, p.wide)) : buildings)]

  const toHome = nearest(footings, TREE_FROM_HOUSE * size)
  const scattered = trees > 1 ? 1 + 4 * (trees - 1) : 1
  for (const { x, z, random } of places(land, trees, [TREE_STEP * size, TREE_STEP * 0.87 * size], 0.75, 0.012, 200)) {
    if (cover(x, z, WATER) > 0.12 || toWay(x, z) < TREE_FROM_WAY * size || toHome(x, z) < TREE_FROM_HOUSE * size) continue
    if (taken(x, z, 0.007 * size) || onStream(land, x, z, 0.0075 * size) || ways(x, z, ROADS) > 0.2 || ways(x, z, WAY) > 0.02) continue
    const metres = land.low + landAt(land, land.heights, x, z)
    if (cover(x, z, WOOD) < 0.45) {
      if (cover(x, z, BARE) > 0.15 || ways(x, z, ICE) > 0.05 || ways(x, z, SLOPE) > 0.5) continue
      if (random(2) > (cover(x, z, BUILT) > 0.5 ? 0.05 : 0.028) * scattered * smooth(2000, 1300, metres)) continue
    }
    // Firs take over with height.
    const high = 0.22 * smooth(500, 1100, metres)
    const fir = noise(x * 5 + 40, z * 5 + 7) + 0.25 * (random(3) - 0.5) + high > 0.56
    const turning = noise(x * 6 + 80, z * 6 + 30) > 0.71
    const s = TREE * size * (0.8 + 0.45 * random(4))
    const w = s * (0.9 + 0.25 * random(5))
    const h = s * (fir ? 0.92 + 0.27 * random(6) : 0.88 + 0.25 * random(6))
    if (room && !room(x, z, w * 0.88)) continue
    const paint = { name: fir ? 'fir' : turning ? 'turning' : 'leaf', pick: random(7) }
    props.push({ kind: fir ? 'fir' : 'leafy', x, z, size: [w, h, w], turn: random(8) * 6.28, paint: [paint, paint], seed: random(9), tall: h * (fir ? 2.95 : 2.45), wide: w * 0.88 })
  }
  return props
}
