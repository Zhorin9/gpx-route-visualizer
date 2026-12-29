import type { LightRig } from '../looks/look'

type Vec = [number, number, number]

export interface Lamp {
  // Towards the lamp.
  to: Vec
  light: Vec
}

const unit = ([x, y, z]: Vec): Vec => {
  const l = Math.hypot(x, y, z)
  return [x / l, y / l, z / l]
}
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

// Two lamps of the sun to three of the sky; the picture is right after every whole round.
export const ROUND = 5
const SUNS = 2
export const isSun = (i: number) => i % ROUND < SUNS

export function turnedSun([x, y, z]: LightRig['sun'], degrees: number): LightRig['sun'] {
  const a = (degrees * Math.PI) / 180
  return [x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)]
}

// Points spread evenly over a square, in an order that is even from the start.
const spread = (i: number) => [(i * 0.754877666 + 0.5) % 1, (i * 0.569840291 + 0.5) % 1]

export function lampAt(i: number, rig: LightRig): Lamp {
  const place = i % ROUND
  const round = Math.floor(i / ROUND)
  if (place < SUNS) {
    const sun = unit([...rig.sun])
    const [u, v] = spread(round * SUNS + place)
    const r = rig.softness * Math.sqrt(u)
    const side = unit(cross(sun, [0, 1, 0]))
    const up = cross(side, sun)
    const [a, b] = [r * Math.cos(v * Math.PI * 2), r * Math.sin(v * Math.PI * 2)]
    return { to: unit([0, 1, 2].map((k) => sun[k] + a * side[k] + b * up[k]) as Vec), light: rig.sunLight.map((c) => (c * ROUND) / SUNS) as Vec }
  }
  const [u, v] = spread(round * (ROUND - SUNS) + place - SUNS)
  const y = 0.06 + 0.94 * u
  const r = Math.sqrt(1 - y * y)
  return { to: [r * Math.cos(v * Math.PI * 2), y, r * Math.sin(v * Math.PI * 2)], light: rig.skyLight.map((c) => (c * 2 * ROUND) / (ROUND - SUNS)) as Vec }
}
