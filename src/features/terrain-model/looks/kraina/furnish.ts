import { BARE, BUILT, ICE, landAt, ROADS, SLOPE, WATER, WAY, WOOD, type Land } from '../../data/land'
import { mix, noise, smooth } from '../../data/noise'
import type { Prop } from '../look'
import { boats, placeSights } from './sights'
import { nearest, onStream, spots } from './spots'

const HOUSE_STEP = 0.034
const HOUSE = 0.0112
const HOUSE_FROM_WAY = 0.034
const TREE_STEP = 0.0205
const TREE = 0.0102
const TREE_FROM_WAY = 0.024
const TREE_FROM_HOUSE = 0.026
const WIDE = 24

export function furnish(land: Land): Prop[] {
  const cover = (x: number, z: number, k: number) => landAt(land, land.cover, x, z, k) / 255
  const ways = (x: number, z: number, k: number) => landAt(land, land.ways, x, z, k) / 255
  const toWay = nearest(land.line, 0.04)
  const sights = placeSights(land)
  const taken = (x: number, z: number, r: number) => sights.some((s) => Math.hypot(s.x - x, s.z - z) < s.wide + r)
  // How much of the wider surroundings is built up: a village is all houses, a city only here and there.
  const cityAt = (x: number, z: number) => {
    let sum = 0
    for (let k = 0; k < WIDE; k++) sum += cover(x + 0.13 * Math.sqrt((k + 0.5) / WIDE) * Math.cos(k * 2.4), z + 0.13 * Math.sqrt((k + 0.5) / WIDE) * Math.sin(k * 2.4), BUILT)
    return sum / WIDE
  }
  // On a wide block a whole town is smaller than the softened edge.
  const builtUp = mix(0.55, 0.2, smooth(10_000, 60_000, land.block.metresPerUnit))
  const props: Prop[] = [...sights, ...boats(land, sights)]
  const homes: number[] = []

  for (const { x, z, random } of spots(land, HOUSE_STEP, HOUSE_STEP, 0.6, 0.022, 100)) {
    if (cover(x, z, BUILT) < builtUp || cover(x, z, WOOD) > 0.2 || cover(x, z, WATER) > 0.05 || toWay(x, z) < HOUSE_FROM_WAY) continue
    if (taken(x, z, 0.014) || onStream(land, x, z, 0.014) || ways(x, z, ROADS) > 0.25 || ways(x, z, SLOPE) > 0.6) continue
    if (noise(x * 5.5 + 21, z * 5.5 + 4) < 0.52 * smooth(0.25, 0.7, cityAt(x, z))) continue
    homes.push(x, z)
    const tall = random(2) < 0.3
    const w = HOUSE * (1 + 0.35 * random(3))
    props.push({
      kind: tall ? 'tallHouse' : 'house',
      x,
      z,
      size: [w, HOUSE, HOUSE],
      turn: 0.31 + (random(4) < 0.45 ? Math.PI / 2 : 0) + 0.35 * (random(5) - 0.5),
      paint: [{ name: 'wall', pick: random(6) }, { name: 'roof', pick: random(7) }],
      seed: random(8),
      tall: HOUSE * (tall ? 2.8 : 2.2),
      wide: w * 1.15,
    })
  }

  const toHome = nearest(homes, TREE_FROM_HOUSE)
  for (const { x, z, random } of spots(land, TREE_STEP, TREE_STEP * 0.87, 0.75, 0.012, 200)) {
    if (cover(x, z, WATER) > 0.12 || toWay(x, z) < TREE_FROM_WAY || toHome(x, z) < TREE_FROM_HOUSE) continue
    if (taken(x, z, 0.007) || onStream(land, x, z, 0.0075) || ways(x, z, ROADS) > 0.2 || ways(x, z, WAY) > 0.02) continue
    const metres = land.low + landAt(land, land.heights, x, z)
    if (cover(x, z, WOOD) < 0.45) {
      if (cover(x, z, BARE) > 0.15 || ways(x, z, ICE) > 0.05 || ways(x, z, SLOPE) > 0.5) continue
      if (random(2) > (cover(x, z, BUILT) > 0.5 ? 0.05 : 0.028) * smooth(2000, 1300, metres)) continue
    }
    // Firs take over with height.
    const high = 0.22 * smooth(500, 1100, metres)
    const fir = noise(x * 5 + 40, z * 5 + 7) + 0.25 * (random(3) - 0.5) + high > 0.56
    const turning = noise(x * 6 + 80, z * 6 + 30) > 0.71
    const s = TREE * (0.8 + 0.45 * random(4))
    const w = s * (0.9 + 0.25 * random(5))
    const h = s * (fir ? 0.92 + 0.27 * random(6) : 0.88 + 0.25 * random(6))
    const paint = { name: fir ? 'fir' : turning ? 'turning' : 'leaf', pick: random(7) }
    props.push({ kind: fir ? 'fir' : 'leafy', x, z, size: [w, h, w], turn: random(8) * 6.28, paint: [paint, paint], seed: random(9), tall: h * (fir ? 2.95 : 2.45), wide: w * 0.88 })
  }
  return props
}
