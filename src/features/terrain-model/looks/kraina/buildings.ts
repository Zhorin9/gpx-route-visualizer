import { BUILT, landAt, ROADS, SLOPE, WATER, WOOD, type Land } from '../../data/land'
import { districtsAt, KINDS, type Kind, type Shares } from '../../data/districts'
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

interface Build {
  // Width, height and depth of the form, how tall it comes out, and how far its middle line reaches to each side.
  size: readonly [number, number, number]
  tall: number
  reach: number
}

const BUILDS: Record<Kind, Build> = {
  house: { size: [0.0112, 0.0112, 0.0112], tall: 2.2, reach: 0 },
  tenement: { size: [0.0112, 0.0112, 0.0118], tall: 3.3, reach: 0 },
  block: { size: [0.0235, 0.0135, 0.0225], tall: 2.4, reach: 0.0165 },
  high: { size: [0.0155, 0.0122, 0.0235], tall: 4.7, reach: 0.0085 },
  hall: { size: [0.0215, 0.0205, 0.0205], tall: 0.9, reach: 0.012 },
}
const LARGE: readonly Kind[] = ['hall', 'block', 'high']

const COLOURS: Record<Kind, readonly [string, string]> = {
  house: ['wall', 'roof'],
  tenement: ['front', 'roof'],
  block: ['panel', 'accent'],
  high: ['panel', 'accent'],
  hall: ['shed', 'shedRoof'],
}

type Point = readonly [number, number]

// How much of the wider surroundings is built up: a village is all houses, a city only here and there.
export const cityAround = (land: Land) => (x: number, z: number) => {
  let sum = 0
  for (let k = 0; k < WIDE; k++) {
    const r = 0.13 * Math.sqrt((k + 0.5) / WIDE)
    sum += landAt(land, land.cover, x + r * Math.cos(k * 2.4), z + r * Math.sin(k * 2.4), BUILT) / 255
  }
  return sum / WIDE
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
  const sharesAt = districtsAt(land, cityAt)
  // On a wide block a whole town is smaller than the softened edge.
  const builtUp = mix(0.55, 0.2, smooth(10_000, 60_000, land.block.metresPerUnit))
  const { hx, hz } = land.block

  const free = ([x, z]: Point) =>
    Math.abs(x) < hx - 0.018 * scale && Math.abs(z) < hz - 0.018 * scale && cover(x, z, BUILT) >= builtUp && cover(x, z, WOOD) <= 0.2 && cover(x, z, WATER) <= 0.05 && toWay(x, z) >= FROM_WAY * scale &&
    !taken(x, z, 0.014 * scale) && !onStream(land, x, z, 0.014 * scale) && ways(x, z, ROADS) <= 0.25 && ways(x, z, SLOPE) <= 0.6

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
        const { size, tall } = BUILDS[kind]
        const reach = short ? 0 : BUILDS[kind].reach * scale
        // All of an estate stands in rows.
        const turn = large(kind) ? STREET + (hash(Math.round(x * 4), Math.round(z * 4), 31) - 0.5) * 1.2 + (random(4) < 0.2 ? Math.PI / 2 : 0) : STREET + (random(4) < 0.45 ? Math.PI / 2 : 0) + (kind === 'house' ? 0.35 : 0.08) * (random(5) - 0.5)
        const line = (reach ? [-reach, 0, reach] : [0]).map((d): Point => [x + d * Math.cos(turn), z - d * Math.sin(turn)])
        if (!line.every(free) || line.some(([a, b]) => standing.some(({ at: [c, d], long }) => Math.hypot(a - c, b - d) < (long || reach ? BESIDE_LONG : apart) * scale))) return false
        const higher = kind === 'house' && random(2) < 0.3
        const w = scale * (short ? SHORT : size[0]) * (1 + (large(kind) ? 0.12 : 0.35) * random(3))
        const h = scale * size[1] * (kind === 'house' ? 1 : 0.9 + 0.25 * random(10))
        const [first, second] = COLOURS[kind]
        const form = higher ? 'tallHouse' : kind === 'hall' && random(11) < 0.5 ? 'store' : kind
        standing.push(...line.map((at) => ({ at, long: reach > 0 })))
        if (random(20) < share) kept.push({ line, prop: { kind: form, x, z, size: [w, h, size[2] * scale], turn, paint: [{ name: first, pick: random(6) }, { name: second, pick: random(7) }], seed: random(8), tall: h * (higher ? 2.8 : tall), wide: w * 1.15 } })
        return true
      }
      // Where a long one doesn't fit, a short one may.
      if (!put(kind) && large(kind)) put(kind === 'hall' ? 'house' : kind, true)
    }
  }
  return { props: kept.map((k) => k.prop), footings: kept.flatMap((k) => k.line.flat()) }
}
