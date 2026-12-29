import { BUILT, landAt, ROADS, SLOPE, WATER, WOOD, type Land } from '../../data/land'
import { districtsAt, KINDS, type Kind, type Shares } from '../../data/districts'
import { pickVariant, TOWN, type TownKind } from '../../data/kinds'
import { hash, mix, noise, smooth } from '../../data/noise'
import type { Prop } from '../look'
import { nearest, onStream, spots } from './spots'

const STEP = 0.034
const FROM_WAY = 0.034
const APART = 0.019
const BESIDE_LONG = 0.0215
const SHORT = 0.0115
const WIDE = 24
const STREET = 0.31

const LARGE: readonly Kind[] = ['hall', 'block', 'high']
const VILLAGE = 0.3
const VILLAGE_REACH_M = 1500
// Metres above the sea.
const MOUNTAINS = 480

type Point = readonly [number, number]

// How much of the wider surroundings is built up: a village is all houses, a city only here and there.
export const cityAround = (land: Land, reach = 0.13) => (x: number, z: number) => {
  let sum = 0
  for (let k = 0; k < WIDE; k++) {
    const r = reach * Math.sqrt((k + 0.5) / WIDE)
    sum += landAt(land, land.cover, x + r * Math.cos(k * 2.4), z + r * Math.sin(k * 2.4), BUILT) / 255
  }
  return sum / WIDE
}

// Told by true distances, or close up any village would fill the land like a city.
export function cityTest(land: Land) {
  const cityAt = cityAround(land, Math.max(0.13, VILLAGE_REACH_M / land.block.metresPerUnit))
  return (x: number, z: number) => cityAt(x, z) >= VILLAGE
}

// The leading kind takes most of its district, so estates and old towns hold together.
function pickKind(shares: Shares, at: number): Kind {
  const strong = shares.map((s) => s * s)
  let left = at * strong.reduce((a, b) => a + b, 0)
  return KINDS[strong.findIndex((s) => (left -= s) < 0)] ?? 'house'
}

// Also gives the points that trees keep away from.
export function placeBuildings(land: Land, much: number, taken: (x: number, z: number, r: number) => boolean, scale = 1): { props: Prop[]; footings: number[] } {
  const cover = (x: number, z: number, k: number) => landAt(land, land.cover, x, z, k) / 255
  const ways = (x: number, z: number, k: number) => landAt(land, land.ways, x, z, k) / 255
  const toWay = nearest(land.line, 0.05 * scale)
  const cityAt = cityAround(land)
  const isCity = cityTest(land)
  const sharesAt = districtsAt(land, cityAt)
  // On a wide block a whole town is smaller than the softened edge.
  const builtUp = mix(0.55, 0.2, smooth(10_000, 60_000, land.block.metresPerUnit))
  const { hx, hz } = land.block

  const free = ([x, z]: Point) =>
    Math.abs(x) < hx - 0.018 * scale && Math.abs(z) < hz - 0.018 * scale && cover(x, z, BUILT) >= builtUp && cover(x, z, WOOD) <= 0.2 && cover(x, z, WATER) <= 0.05 && toWay(x, z) >= FROM_WAY * scale &&
    !taken(x, z, 0.014 * scale) && !onStream(land, x, z, 0.014 * scale) && ways(x, z, ROADS) <= 0.25 && ways(x, z, SLOPE) <= 0.6

  const townKind = (kind: Kind, x: number, z: number): TownKind => {
    if (kind !== 'house' || isCity(x, z)) return kind
    return land.low + landAt(land, land.heights, x, z) > MOUNTAINS ? 'highland' : 'cottage'
  }

  const standing: { at: Point; long: boolean }[] = []
  const kept: { prop: Prop; line: Point[] }[] = []

  // Everything that could stand is placed first and only then thinned out, so fewer or more never moves the rest.
  for (const [salt, shift, share, apart] of [[100, 0, much, 0], [1100, 0.5, much - 1, APART]]) {
    if (share <= 0) continue
    const wanted = spots(land, STEP * scale, STEP * scale, 0.6, 0.022 * scale, salt, shift)
      .filter(({ x, z }) => free([x, z]) && noise(x * 5.5 + 21, z * 5.5 + 4) >= 0.52 * smooth(0.25, 0.7, cityAt(x, z)))
      .map((spot) => ({ ...spot, kind: pickKind(sharesAt(spot.x, spot.z), spot.random(9)) }))
    const large = (kind: Kind) => LARGE.includes(kind)
    for (const { x, z, random, kind } of [...wanted.filter((s) => large(s.kind)), ...wanted.filter((s) => !large(s.kind))]) {
      const put = (kind: Kind, short = false) => {
        const row = TOWN[townKind(kind, x, z)]
        const { form, size, tall, colours } = pickVariant(row.variants, random(2))!
        const reach = short ? 0 : row.reach * scale
        // All of an estate stands in rows.
        const turn = large(kind) ? STREET + (hash(Math.round(x * 4), Math.round(z * 4), 31) - 0.5) * 1.2 + (random(4) < 0.2 ? Math.PI / 2 : 0) : STREET + (random(4) < 0.45 ? Math.PI / 2 : 0) + (kind === 'house' ? 0.35 : 0.08) * (random(5) - 0.5)
        const line = (reach ? [-reach, 0, reach] : [0]).map((d): Point => [x + d * Math.cos(turn), z - d * Math.sin(turn)])
        if (!line.every(free) || line.some(([a, b]) => standing.some(({ at: [c, d], long }) => Math.hypot(a - c, b - d) < (long || reach ? BESIDE_LONG : apart) * scale))) return false
        const w = scale * (short ? SHORT : size[0]) * (1 + (large(kind) ? 0.12 : 0.35) * random(3))
        const h = scale * size[1] * (kind === 'house' ? 1 : 0.9 + 0.25 * random(10))
        const [first, second] = colours
        standing.push(...line.map((at) => ({ at, long: reach > 0 })))
        if (random(20) < share) kept.push({ line, prop: { kind: form, x, z, size: [w, h, size[2] * scale], turn, paint: [{ name: first, pick: random(6) }, { name: second, pick: random(7) }], seed: random(8), tall: h * tall, wide: w * 1.15 } })
        return true
      }
      // Where a long one doesn't fit, a short one may.
      if (!put(kind) && large(kind)) put(kind === 'hall' ? 'house' : kind, true)
    }
  }
  return { props: kept.map((k) => k.prop), footings: kept.flatMap((k) => k.line.flat()) }
}
