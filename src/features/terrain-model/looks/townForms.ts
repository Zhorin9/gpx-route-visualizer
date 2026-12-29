import type { BufferGeometry } from 'three'
import { FIRST, SECOND, type Vec3 } from './form'
import { Body, slot } from './kraina/body'

// How a look makes the same buildings: round and full of windows, or folded of a few large faces.
export interface Craft {
  body: () => Body
  sides: number
  // How far roofs reach over the walls.
  over: number
  // One window for so many, that much larger.
  fewer: number
}

const FOOT = -0.8

class Builder {
  readonly c: Body
  private readonly craft: Craft

  constructor(craft: Craft) {
    this.craft = craft
    this.c = craft.body()
  }

  // Windows on both long walls, and with `ends` on the short ones.
  windows(a0: number, a1: number, count: number, hs: readonly number[], b: number, half: number, tall: number, sides: readonly number[] = [-1, 1], middle = 0) {
    const { fewer } = this.craft
    const n = Math.max(1, Math.round(count / fewer))
    for (const s of sides) for (const h of hs) for (let i = 0; i < n; i++) this.c.window(a0 + ((i + 0.5) * (a1 - a0)) / n, h, middle + s * (b + 0.008), half * (n < count ? 1.35 : 1), tall)
  }

  ends(a: number, bs: readonly number[], hs: readonly number[], half: number, tall: number) {
    for (const s of [-1, 1]) for (const h of hs) for (const b of bs) this.c.window(s * (a + 0.008), h, b, half, tall, false)
  }

  round(a: number, b: number, r0: number, r1: number, h0: number, h1: number, colour: number) {
    this.c.cone(a, b, r0, r1, h0, h1, colour, this.craft.sides)
  }

  // A ridged roof along the first axis or `across` it, with the walls under its ends.
  roof(a0: number, a1: number, b0: number, b1: number, h: number, rise: number, colour: number, wall: number, across = false, over = this.craft.over) {
    const at = (u: number, y: number, v: number): Vec3 => (across ? [v, y, u] : [u, y, v])
    const [u0, u1, v0, v1] = across ? [b0, b1, a0, a1] : [a0, a1, b0, b1]
    const v = (v0 + v1) / 2
    const drop = (rise * over) / ((v1 - v0) / 2)
    const inside = at((u0 + u1) / 2, h - 3, v)
    for (const e of [v0 - over, v1 + over]) this.c.face([at(u0 - over, h - drop, e), at(u1 + over, h - drop, e), at(u1 + over, h + rise, v), at(u0 - over, h + rise, v)], colour, inside)
    for (const u of [u0, u1]) this.c.face([at(u, h, v0), at(u, h, v1), at(u, h + rise, v)], wall, at((u0 + u1) / 2, h, v))
  }

  // Four slopes; `ridge` is half the length of its top.
  hipped(a0: number, a1: number, b0: number, b1: number, h: number, rise: number, ridge: number, colour: number, over = this.craft.over) {
    const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2]
    const [w, d] = [(a1 - a0) / 2 + over, (b1 - b0) / 2 + over]
    const inside: Vec3 = [a, h - 2, b]
    const [left, right]: Vec3[] = [[a - ridge, h + rise, b], [a + ridge, h + rise, b]]
    for (const s of [-1, 1]) {
      this.c.face([[a - w, h, b + s * d], [a + w, h, b + s * d], right, left], colour, inside)
      this.c.face([[a + s * w, h, b - d], [a + s * w, h, b + d], s < 0 ? left : right], colour, inside)
    }
    this.c.face([[a - w, h, b - d], [a + w, h, b - d], [a + w, h, b + d], [a - w, h, b + d]], colour, [a, h + 1, b])
  }

  vault(a0: number, a1: number, b0: number, b1: number, h: number, rise: number, colour: number, wall: number) {
    const n = Math.round(this.craft.sides / 2)
    const [b, r] = [(b0 + b1) / 2, (b1 - b0) / 2]
    const at = (i: number): [number, number] => [h + rise * Math.sin((i / n) * Math.PI), b - r * Math.cos((i / n) * Math.PI)]
    const arch = Array.from({ length: n + 1 }, (_, i) => at(i))
    for (let i = 0; i < n; i++) this.c.face([[a0, ...arch[i]], [a1, ...arch[i]], [a1, ...arch[i + 1]], [a0, ...arch[i + 1]]], colour, [(a0 + a1) / 2, h - 0.2, b])
    for (const a of [a0, a1]) this.c.face(arch.map((p): Vec3 => [a, ...p]), wall, [(a0 + a1) / 2, h, b])
  }

  // A square bar from one point to another.
  bar(p: Vec3, q: Vec3, half: number, colour: number) {
    const d = q.map((v, i) => v - p[i])
    const long = Math.hypot(...d)
    const flat = Math.hypot(d[0], d[2])
    const u: Vec3 = flat < 1e-6 ? [half, 0, 0] : [(-d[2] / flat) * half, 0, (d[0] / flat) * half]
    const v: Vec3 = flat < 1e-6 ? [0, 0, half] : [(-d[1] * d[0]) / flat / long * half, (flat / long) * half, (-d[1] * d[2]) / flat / long * half]
    const at = (o: Vec3, i: number, j: number) => o.map((c, k) => c + i * u[k] + j * v[k]) as Vec3
    const mid = p.map((c, i) => (c + q[i]) / 2) as Vec3
    const turns = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
    turns.forEach(([i, j], k) => {
      const [m, n] = turns[(k + 1) % 4]
      this.c.face([at(p, i, j), at(p, m, n), at(q, m, n), at(q, i, j)], colour, mid)
    })
    for (const o of [p, q]) this.c.face(turns.map(([i, j]) => at(o, i, j)), colour, mid)
  }
}

type Make = (t: Builder) => void

// The tracks, a train by the platform and a roof over it.
const railway = (t: Builder, a: number) => {
  const { c } = t
  c.box(-a, a, FOOT, 0.03, 0.34, 0.98, slot.brickDark)
  c.box(-a, a, 0, 0.09, 0.34, 0.58, slot.stone)
  for (const b of [0.7, 0.88]) c.box(-a, a, 0.03, 0.05, b - 0.015, b + 0.015, slot.flat)
  const cars = 3
  const long = (2 * a - 0.24) / cars
  for (let i = 0; i < cars; i++) {
    const from = -a + 0.12 + i * long
    c.box(from + 0.015, from + long - 0.015, 0.07, 0.29, 0.67, 0.91, SECOND)
    c.box(from + 0.03, from + long - 0.03, 0.29, 0.33, 0.69, 0.89, slot.hull)
    t.windows(from + 0.04, from + long - 0.04, 4, [0.17], 0.12, 0.045, 0.08, [-1, 1], 0.79)
  }
}

const stationHall: Make = (t) => {
  const { c } = t
  railway(t, 1.05)
  c.box(-0.95, 0.95, FOOT, 0.34, -0.5, 0.2, FIRST)
  c.box(-0.98, 0.98, 0.34, 0.39, -0.53, 0.23, slot.stone)
  c.box(-0.42, 0.42, FOOT, 0.5, -0.56, 0.26, FIRST)
  t.vault(-0.44, 0.44, -0.58, 0.28, 0.5, 0.3, slot.copper, slot.stone)
  t.windows(-0.92, -0.46, 4, [0.08], 0.35, 0.04, 0.17, [-1, 1], -0.15)
  t.windows(0.46, 0.92, 4, [0.08], 0.35, 0.04, 0.17, [-1, 1], -0.15)
  t.windows(-0.36, 0.36, 4, [0.07], 0.41, 0.06, 0.33, [-1, 1], -0.15)
  c.box(0.62, 0.84, FOOT, 0.82, -0.3, -0.08, FIRST)
  c.box(0.59, 0.87, 0.82, 0.86, -0.33, -0.05, slot.stone)
  c.cone(0.73, -0.19, 0.17, 0, 0.86, 1.06, slot.copper, 4)
  for (const s of [-1, 1]) c.window(0.73, 0.64, -0.19 + s * 0.118, 0.06, 0.12)
}

const stationHouse: Make = (t) => {
  const { c } = t
  railway(t, 1.05)
  c.box(-0.48, 0.48, FOOT, 0.46, -0.48, 0.02, FIRST)
  t.roof(-0.48, 0.48, -0.48, 0.02, 0.46, 0.3, slot.tile, FIRST)
  c.box(-0.86, 0.86, FOOT, 0.24, -0.4, -0.04, FIRST)
  for (const [a0, a1] of [[-0.86, -0.48], [0.48, 0.86]]) t.roof(a0, a1, -0.4, -0.04, 0.24, 0.17, slot.tile, FIRST)
  t.windows(-0.44, 0.44, 4, [0.05, 0.27], 0.25, 0.05, 0.13, [-1, 1], -0.23)
  for (const [a0, a1] of [[-0.82, -0.5], [0.5, 0.82]]) t.windows(a0, a1, 2, [0.05], 0.18, 0.05, 0.12, [-1, 1], -0.22)
  c.box(-0.8, 0.8, 0.3, 0.34, 0.16, 0.6, slot.wood)
  for (const a of [-0.72, -0.24, 0.24, 0.72]) c.box(a - 0.018, a + 0.018, 0, 0.3, 0.46, 0.5, slot.wood)
}

const oval = (n: number, ra: number, rb: number, h: number) => Array.from({ length: n }, (_, i): Vec3 => [ra * Math.cos((i / n) * Math.PI * 2), h, rb * Math.sin((i / n) * Math.PI * 2)])

const field = (t: Builder, a: number, b: number, h: number) => {
  t.c.box(-a, a, h - 0.1, h, -b, b, SECOND)
  t.c.box(-0.012, 0.012, h, h + 0.008, -b, b, slot.hull)
  for (const s of [-1, 1]) t.c.box(s * a * 0.94 - 0.012, s * a * 0.94 + 0.012, h, h + 0.05, -0.08, 0.08, slot.hull)
}

const lights = (t: Builder, a: number, b: number, h: number) => {
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      t.c.box(i * a - 0.02, i * a + 0.02, FOOT, h, j * b - 0.02, j * b + 0.02, slot.flat)
      t.c.box(i * a - 0.09, i * a + 0.09, h, h + 0.13, j * b - 0.015, j * b + 0.015, slot.flat)
      for (const s of [-1, 1]) t.c.window(i * a, h + 0.02, j * b + s * 0.022, 0.075, 0.09)
    }
  }
}

const stadium = (sides: number): Make => (t) => {
  const { c } = t
  const top = 0.42
  const [foot, edge, rim, inner] = [oval(sides, 0.88, 0.7, FOOT), oval(sides, 1, 0.8, top), oval(sides, 0.93, 0.73, top + 0.03), oval(sides, 0.62, 0.44, 0.14)]
  const band = (from: Vec3[], to: Vec3[], colour: number, inside: (p: Vec3) => Vec3) => from.forEach((p, i) => c.face([p, from[(i + 1) % sides], to[(i + 1) % sides], to[i]], colour, inside(p)))
  band(foot, edge, slot.stone, () => [0, 0.2, 0])
  band(edge, rim, slot.hull, ([a, , b]) => [a, -2, b])
  band(rim, inner, FIRST, ([a, , b]) => [a, -2, b])
  c.face(inner, slot.tile, [0, -1, 0])
  field(t, 0.43, 0.26, 0.16)
  const lit = Math.max(6, Math.round(sides / 2))
  for (const s of [-1, 1]) for (let i = 1; i < lit / 2; i++) c.window(-0.6 + (1.2 * i) / (lit / 2), 0.12, s * 0.8, 0.07, 0.14)
  lights(t, 0.8, 0.66, 0.8)
}

const stands: Make = (t) => {
  const { c } = t
  c.box(-0.98, 0.98, FOOT, 0.1, -0.76, 0.76, slot.stone)
  c.box(-0.72, 0.72, 0, 0.13, -0.46, 0.46, slot.tile)
  field(t, 0.6, 0.35, 0.16)
  for (const s of [-1, 1]) {
    const inside: Vec3 = [0, -1, s * 0.7]
    c.box(-0.8, 0.8, 0, 0.46, s > 0 ? 0.74 : -0.8, s > 0 ? 0.8 : -0.74, slot.hull)
    c.face([[-0.8, 0.12, s * 0.47], [0.8, 0.12, s * 0.47], [0.8, 0.4, s * 0.75], [-0.8, 0.4, s * 0.75]], FIRST, inside)
    for (const a of [-0.8, 0.8]) c.face([[a, 0.1, s * 0.47], [a, 0.1, s * 0.75], [a, 0.4, s * 0.75]], slot.hull, [0, 0.1, s * 0.6])
    c.face([[-0.84, 0.62, s * 0.5], [0.84, 0.62, s * 0.5], [0.84, 0.56, s * 0.84], [-0.84, 0.56, s * 0.84]], slot.flat, inside)
    for (const a of [-0.8, -0.27, 0.27, 0.8]) t.bar([a, 0.4, s * 0.77], [a, 0.59, s * 0.68], 0.018, slot.flat)
    t.windows(-0.74, 0.74, 7, [0.16], 0.8, 0.06, 0.12, [s])
    const e = s * 0.87
    c.face([[s * 0.74, 0.12, -0.42], [s * 0.74, 0.12, 0.42], [e, 0.26, 0.42], [e, 0.26, -0.42]], FIRST, [s * 0.8, -1, 0])
    c.box(Math.min(e, e + s * 0.03), Math.max(e, e + s * 0.03), 0, 0.26, -0.42, 0.42, slot.hull)
  }
  lights(t, 0.92, 0.7, 0.68)
}

// Two wings of large windows around a playing field.
const school: Make = (t) => {
  const { c } = t
  const top = 0.56
  c.box(-0.95, 0.55, FOOT, top, -0.7, -0.24, FIRST)
  c.box(-0.98, 0.58, top, top + 0.05, -0.73, -0.21, slot.flat)
  c.box(-0.95, -0.5, FOOT, top, -0.24, 0.62, FIRST)
  c.box(-0.98, -0.47, top, top + 0.05, -0.21, 0.65, slot.flat)
  c.box(-0.6, -0.36, FOOT, 0.7, -0.5, -0.14, slot.brick)
  c.box(0.55, 0.96, FOOT, 0.4, -0.72, -0.12, slot.brick)
  t.vault(0.53, 0.98, -0.74, -0.1, 0.4, 0.13, slot.slate, slot.brick)
  t.windows(-0.32, 0.52, 6, [0.06, 0.32], 0.23, 0.055, 0.16, [-1, 1], -0.47)
  t.windows(-0.92, -0.64, 2, [0.06, 0.32], 0.23, 0.055, 0.16, [-1], -0.47)
  t.windows(-0.92, -0.53, 3, [0.06, 0.32], 0.62, 0.05, 0.16, [1])
  const n = [-0.1, 0.14, 0.4]
  for (const b of n) for (const h of [0.06, 0.32]) {
    c.window(-0.958, h, b, 0.08, 0.16, false)
    c.window(-0.492, h, b, 0.08, 0.16, false)
  }
  c.box(-0.3, 0.92, FOOT, 0.06, 0.02, 0.66, slot.tile)
  c.box(-0.22, 0.84, 0, 0.075, 0.09, 0.59, SECOND)
  c.box(0.3, 0.32, 0, 0.083, 0.09, 0.59, slot.hull)
}

const schoolOld: Make = (t) => {
  const { c } = t
  const top = 0.62
  c.box(-0.95, 0.95, FOOT, top, -0.32, 0.26, FIRST)
  c.box(-0.98, 0.98, top - 0.03, top + 0.02, -0.35, 0.29, slot.stone)
  t.hipped(-0.95, 0.95, -0.32, 0.26, top + 0.02, 0.27, 0.68, SECOND)
  c.box(-0.26, 0.26, FOOT, 0.78, -0.4, 0.38, FIRST)
  t.roof(-0.26, 0.26, -0.4, 0.38, 0.78, 0.22, SECOND, FIRST, true)
  for (const [a0, a1] of [[-0.92, -0.3], [0.3, 0.92]]) t.windows(a0, a1, 4, [0.06, 0.34], 0.29, 0.045, 0.18, [-1, 1], -0.03)
  t.windows(-0.23, 0.23, 2, [0.36, 0.6], 0.39, 0.06, 0.14, [-1, 1], -0.01)
  t.windows(-0.1, 0.1, 1, [0], 0.39, 0.08, 0.24, [-1, 1], -0.01)
  t.ends(0.95, [-0.18, 0.1], [0.06, 0.34], 0.05, 0.18)
  c.box(-0.09, 0.09, 0.9, 1.1, -0.1, 0.08, slot.stone)
  c.cone(0, -0.01, 0.15, 0, 1.1, 1.3, slot.copper, 4)
  c.box(-0.7, 0.7, FOOT, 0.03, 0.42, 0.66, slot.flat)
}

const fireStation = (country: boolean): Make => (t) => {
  const { c } = t
  const top = country ? 0.5 : 0.56
  const gates = country ? [-0.18, 0.4] : [-0.32, 0.1, 0.52]
  const [left, deep] = [-0.55, 0.42]
  c.box(left, 0.85, FOOT, top, -deep, deep, FIRST)
  if (country) t.roof(left, 0.85, -deep, deep, top, 0.42, slot.tile, FIRST)
  else c.box(left - 0.03, 0.88, top, top + 0.06, -deep - 0.03, deep + 0.03, slot.flat)
  const half = country ? 0.21 : 0.16
  for (const g of gates) for (const s of [-1, 1]) {
    c.box(g - half, g + half, FOOT, 0.36, s > 0 ? deep : -deep - 0.02, s > 0 ? deep + 0.02 : -deep, SECOND)
    c.window(g, 0.2, s * (deep + 0.028), half * 0.75, 0.08)
  }
  c.box(-0.86, -0.46, FOOT, 1.16, -0.2, 0.2, country ? FIRST : slot.brick)
  for (const h of [0.45, 0.92]) for (const s of [-1, 1]) c.window(-0.66, h, s * 0.208, country ? 0.07 : 0.12, 0.13)
  if (country) c.cone(-0.66, 0, 0.35, 0, 1.16, 1.5, slot.tile, 4)
  else c.box(-0.89, -0.43, 1.16, 1.22, -0.23, 0.23, slot.flat)
  if (!country) c.box(-0.67, -0.65, 1.22, 1.46, -0.01, 0.01, slot.flat)
  c.box(-0.5, 0.85, FOOT, 0.03, deep, deep + 0.26, slot.flat)
}

// Boxes in rows, some on others.
const containers = (t: Builder, a: number, bs: readonly number[]) => {
  const colours = [SECOND, slot.slate, slot.tile, slot.stone]
  bs.forEach((b, i) => {
    for (let h = 0; h <= (i * 7) % 3; h++) t.c.box(a - 0.17, a + 0.17, h ? h * 0.13 : FOOT, (h + 1) * 0.13 - 0.008, b - 0.06, b + 0.06, colours[(i + h) % 4])
  })
}

// The boom goes out over the water, along the first axis.
const quayCrane: Make = (t) => {
  const { c } = t
  c.box(-0.95, 0.72, FOOT, 0.02, -0.62, 0.62, slot.flat)
  for (const a of [-0.02, 0.52]) {
    for (const b of [-0.3, 0.3]) t.bar([a, 0, b], [a, 1.02, b], 0.038, FIRST)
    t.bar([a, 0.42, -0.3], [a, 0.42, 0.3], 0.03, FIRST)
    t.bar([a, 1.02, -0.3], [a, 1.02, 0.3], 0.035, FIRST)
  }
  for (const b of [-0.3, 0.3]) {
    t.bar([-0.02, 0.42, b], [0.52, 0.42, b], 0.03, FIRST)
    t.bar([-0.02, 0.42, b], [0.52, 1, b], 0.02, FIRST)
    t.bar([0.52, 1.02, b], [0.4, 1.62, 0], 0.03, FIRST)
  }
  for (const b of [-0.08, 0.08]) t.bar([-0.72, 1.08, b], [1.5, 1.08, b], 0.032, FIRST)
  for (const a of [-0.7, 0.2, 0.85, 1.48]) t.bar([a, 1.08, -0.08], [a, 1.08, 0.08], 0.028, FIRST)
  t.bar([0.4, 1.6, 0], [1.3, 1.1, 0], 0.016, FIRST)
  t.bar([0.4, 1.6, 0], [-0.6, 1.1, 0], 0.016, FIRST)
  c.box(-0.66, -0.22, 1.1, 1.3, -0.14, 0.14, slot.hull)
  t.windows(-0.62, -0.26, 2, [1.16], 0.14, 0.06, 0.08)
  c.box(0.62, 0.76, 0.88, 1.02, -0.06, 0.06, slot.hull)
  t.windows(0.63, 0.75, 1, [0.91], 0.06, 0.05, 0.08)
  t.bar([1.05, 0.6, 0], [1.05, 1.05, 0], 0.01, slot.band)
  c.box(0.97, 1.13, 0.48, 0.6, -0.17, 0.17, SECOND)
  containers(t, -0.68, [-0.48, -0.33, -0.18, -0.03, 0.12, 0.27, 0.42])
}

const jibCrane: Make = (t) => {
  const { c } = t
  c.box(-0.9, 0.72, FOOT, 0.02, -0.6, 0.6, slot.flat)
  for (const a of [-0.06, 0.46]) for (const b of [-0.26, 0.26]) t.bar([a, 0, b], [0.2 + (a - 0.2) * 0.4, 0.62, b * 0.4], 0.038, FIRST)
  c.box(0, 0.4, 0.6, 0.68, -0.2, 0.2, FIRST)
  t.round(0.2, 0, 0.13, 0.13, 0.68, 0.76, slot.band)
  c.box(-0.14, 0.4, 0.76, 1.02, -0.16, 0.16, slot.hull)
  t.windows(0.2, 0.38, 1, [0.84], 0.16, 0.07, 0.11)
  c.window(0.408, 0.84, 0, 0.1, 0.11, false)
  c.box(-0.3, -0.14, 0.78, 0.96, -0.14, 0.14, slot.band)
  for (const b of [-0.1, 0.1]) {
    t.bar([0.36, 0.96, b], [1.18, 1.74, 0], 0.026, FIRST)
    t.bar([0.02, 1.02, b], [0.1, 1.5, 0], 0.026, FIRST)
  }
  t.bar([0.1, 1.48, 0], [1.16, 1.72, 0], 0.014, FIRST)
  t.bar([0.1, 1.48, 0], [-0.2, 0.98, 0], 0.016, FIRST)
  t.bar([1.18, 0.62, 0], [1.18, 1.72, 0], 0.011, slot.band)
  c.box(1.12, 1.24, 0.52, 0.63, -0.06, 0.06, SECOND)
  containers(t, -0.62, [-0.42, -0.27, -0.12, 0.03, 0.18, 0.33])
}

const hut = (cross: boolean): Make => (t) => {
  const { c } = t
  const deep = 0.56
  c.box(-0.92, 0.92, -1.4, 0.3, -deep, deep, slot.stone)
  c.box(-0.95, 0.95, 0.3, 0.6, -deep - 0.02, deep + 0.02, slot.wood)
  t.roof(-0.95, 0.95, -deep - 0.02, deep + 0.02, 0.6, 0.72, SECOND, slot.wood, false, 0.13)
  t.windows(-0.86, 0.86, 6, [0.03], deep, 0.065, 0.17)
  t.windows(-0.86, 0.86, 6, [0.37], deep + 0.02, 0.065, 0.16)
  t.ends(0.95, [-0.24, 0.24], [0.37, 0.74], 0.07, 0.17)
  if (cross) {
    c.box(-0.3, 0.3, -1.4, 0.74, -0.78, 0.78, slot.wood)
    t.roof(-0.3, 0.3, -0.78, 0.78, 0.74, 0.56, SECOND, slot.wood, true, 0.1)
    t.windows(-0.26, 0.26, 2, [0.08, 0.42, 0.74], 0.78, 0.07, 0.17)
  } else {
    for (const s of [-1, 1]) for (const a of [-0.5, 0, 0.5]) {
      const [b0, b1] = s > 0 ? [0.1, 0.46] : [-0.46, -0.1]
      c.box(a - 0.13, a + 0.13, 0.6, 0.92, b0, b1, slot.wood)
      t.roof(a - 0.13, a + 0.13, b0, b1, 0.92, 0.16, SECOND, slot.wood, true, 0.05)
      c.window(a, 0.76, s * 0.468, 0.075, 0.14)
    }
  }
  c.box(0.6, 0.76, 1, 1.5, -0.2, -0.04, slot.stone)
  c.box(-1.08, -1.05, FOOT, 1.16, 0.5, 0.53, slot.wood)
  c.box(-1.05, -0.8, 0.98, 1.14, 0.51, 0.52, slot.tile)
}

// Banded near the top, as anything high has to be.
const stack = (t: Builder, a: number, b: number, r: number, h: number) => {
  const at = (y: number) => r * (1 - 0.32 * (y / h))
  const bands = [0, 0.52, 0.64, 0.76, 0.88, 1].map((k) => k * h)
  for (let i = 0; i + 1 < bands.length; i++) t.round(a, b, at(bands[i]), at(bands[i + 1]), i ? bands[i] : FOOT, bands[i + 1], i % 2 ? SECOND : slot.hull)
  for (const s of [-1, 1]) t.c.window(a, h * 0.9, b + s * (at(h * 0.9) + 0.012), 0.035, 0.07)
}

const works = (t: Builder) => {
  const { c } = t
  c.box(-0.9, 0.5, FOOT, 0.46, 0.06, 0.6, FIRST)
  c.box(-0.93, 0.53, 0.46, 0.51, 0.03, 0.63, slot.flat)
  c.box(-0.9, -0.36, FOOT, 0.78, 0.1, 0.56, FIRST)
  c.box(-0.93, -0.33, 0.78, 0.83, 0.07, 0.59, slot.flat)
  t.windows(-0.3, 0.46, 5, [0.14], 0.27, 0.05, 0.2, [-1, 1], 0.33)
  t.windows(-0.86, -0.4, 3, [0.14, 0.52], 0.23, 0.05, 0.17, [-1, 1], 0.33)
}

const stacks: Make = (t) => {
  works(t)
  stack(t, -0.3, -0.3, 0.14, 2.3)
  stack(t, 0.24, -0.34, 0.12, 1.9)
  for (const b of [-0.22, 0.24]) t.round(0.78, b, 0.19, 0.19, FOOT, 0.34, slot.hull)
}

const coolingTower: Make = (t) => {
  works(t)
  const rings: [number, number][] = [[0.42, FOOT], [0.36, 0.3], [0.28, 0.78], [0.27, 0.98], [0.3, 1.2]]
  for (let i = 0; i + 1 < rings.length; i++) t.round(0.5, -0.34, rings[i][0], rings[i + 1][0], rings[i][1], rings[i + 1][1], slot.stone)
  t.round(0.5, -0.34, 0.25, 0.25, 1.2, 1.206, slot.band)
  stack(t, -0.42, -0.34, 0.12, 1.9)
}

// From here on the ordinary houses, in the sizes of those there were.
const villa: Make = (t) => {
  const { c } = t
  c.box(-0.92, 0.92, -1.6, 1.25, -0.72, 0.72, FIRST)
  t.hipped(-0.92, 0.92, -0.72, 0.72, 1.25, 0.72, 0.24, SECOND, 0.16)
  c.box(-0.36, 0.36, -1.6, 0.66, 0.72, 0.96, FIRST)
  c.box(-0.42, 0.42, 0.66, 0.74, 0.7, 1.02, slot.stone)
  t.windows(-0.8, 0.8, 3, [0.84], 0.72, 0.15, 0.3)
  t.windows(-0.8, 0.8, 3, [0.2], 0.72, 0.15, 0.3, [-1])
  t.windows(-0.26, 0.26, 2, [0.2], 0.96, 0.1, 0.3, [1])
  for (const a of [-0.64, 0.64]) c.window(a, 0.2, 0.728, 0.13, 0.3)
  t.ends(0.92, [-0.32, 0.32], [0.2, 0.84], 0.13, 0.3)
  c.box(0.42, 0.62, 1.4, 2.1, -0.32, -0.12, slot.brickDark)
}

const homestead: Make = (t) => {
  const { c } = t
  c.box(-1, 1, -1.6, 0.72, -0.6, 0.5, FIRST)
  t.roof(-1, 1, -0.6, 0.5, 0.72, 0.8, SECOND, FIRST, false, 0.14)
  c.box(-0.3, 0.3, -1.6, 0.6, 0.5, 0.72, FIRST)
  t.roof(-0.3, 0.3, 0, 0.76, 0.72, 0.42, SECOND, FIRST, true, 0.09)
  t.windows(-0.96, -0.32, 2, [0.22], 0.5, 0.11, 0.3, [1])
  t.windows(0.32, 0.96, 2, [0.22], 0.5, 0.11, 0.3, [1])
  t.windows(-0.96, 0.96, 4, [0.22], 0.6, 0.11, 0.3, [-1])
  c.window(0, 0.06, 0.728, 0.13, 0.46)
  t.ends(1, [-0.05], [0.22, 0.84], 0.14, 0.28)
  c.box(0.5, 0.68, 1, 1.72, -0.16, 0.02, slot.brickDark)
}

const barn: Make = (t) => {
  const { c } = t
  c.box(-1, 1, -1.6, 0.86, -0.66, 0.66, FIRST)
  t.roof(-1, 1, -0.66, 0.66, 0.86, 0.86, SECOND, FIRST, false, 0.16)
  for (const s of [-1, 1]) {
    c.box(-0.32, 0.32, -1.6, 0.72, s > 0 ? 0.66 : -0.69, s > 0 ? 0.69 : -0.66, slot.shingle)
    for (const [p, q] of [[-0.3, 0.3], [0.3, -0.3]]) t.bar([p, 0.04, s * 0.7], [q, 0.7, s * 0.7], 0.025, slot.plaster)
    for (const a of [-0.68, 0.68]) c.window(a, 0.44, s * 0.668, 0.1, 0.16)
  }
  t.ends(1, [0], [0.96], 0.13, 0.2)
}

const chalet: Make = (t) => {
  const { c } = t
  c.box(-0.9, 0.9, -1.8, 0.5, -0.78, 0.78, FIRST)
  c.box(-0.96, 0.96, 0.5, 1.02, -0.84, 0.84, SECOND)
  t.roof(-0.96, 0.96, -0.84, 0.84, 1.02, 1.42, slot.shingle, SECOND, false, 0.24)
  t.windows(-0.8, 0.8, 3, [0.08], 0.78, 0.13, 0.28)
  t.windows(-0.8, 0.8, 3, [0.64], 0.84, 0.13, 0.26)
  t.ends(0.96, [-0.4, 0.4], [0.62], 0.13, 0.26)
  t.ends(0.96, [0], [1.25], 0.17, 0.32)
  c.box(0.3, 0.54, 1.7, 2.6, -0.14, 0.1, slot.stone)
}

const HIGH = [0.72, 1.24, 1.76]

const townHouse = (t: Builder) => {
  const { c } = t
  c.box(-1, 1, -0.6, 2.3, -0.8, 0.8, FIRST)
  c.box(-1.03, 1.03, 0.5, 0.57, -0.84, 0.84, slot.stone)
  t.windows(-0.93, 0.93, 3, HIGH, 0.8, 0.13, 0.32)
  t.windows(-0.93, 0.93, 3, [0.02], 0.8, 0.21, 0.36)
  t.ends(1, [-0.36, 0.36], HIGH, 0.12, 0.32)
}

// Its stepped gable faces the street.
const gabled: Make = (t) => {
  const { c } = t
  townHouse(t)
  t.roof(-1, 1, -0.76, 0.76, 2.3, 0.94, SECOND, FIRST, true, 0.02)
  for (const s of [-1, 1]) {
    const [b0, b1] = s > 0 ? [0.72, 0.84] : [-0.84, -0.72]
    for (const [half, h0, h1] of [[1.02, 2.3, 2.52], [0.72, 2.52, 2.84], [0.42, 2.84, 3.16], [0.16, 3.16, 3.42]]) c.box(-half, half, h0, h1, b0, b1, FIRST)
    for (const a of [-0.3, 0.3]) c.window(a, 2.42, s * 0.848, 0.12, 0.3)
  }
}

const corner: Make = (t) => {
  const { c } = t
  townHouse(t)
  c.box(-1.05, 1.05, 2.3, 2.39, -0.87, 0.87, slot.stone)
  t.hipped(-1, 1, -0.8, 0.8, 2.39, 0.66, 0.4, SECOND, 0.04)
  t.round(0.82, 0.66, 0.36, 0.36, 0.5, 2.86, FIRST)
  t.round(0.82, 0.66, 0.42, 0.42, 2.86, 2.95, slot.stone)
  t.round(0.82, 0.66, 0.43, 0.24, 2.95, 3.25, slot.copper)
  t.round(0.82, 0.66, 0.24, 0, 3.25, 3.75, slot.copper)
  for (const h of [...HIGH, 2.4]) c.window(0.82, h, 1.03, 0.11, 0.32)
  for (const h of [...HIGH, 2.4]) c.window(1.19, h, 0.66, 0.11, 0.32, false)
}

// Four storeys, with balconies hung in rows.
const balconies: Make = (t) => {
  const { c } = t
  const [step, deep] = [0.47, 0.33]
  const top = 4 * step
  c.box(-1, 1, -0.6, top, -deep, deep, FIRST)
  t.roof(-1, 1, -deep, deep, top, 0.2, slot.slate, FIRST)
  const at = [-0.72, -0.24, 0.24, 0.72]
  for (let i = 0; i < 4; i++) {
    const h = 0.12 + i * step
    if (i) for (const a of at) c.box(a - 0.15, a + 0.15, h - 0.07, h + 0.09, deep, deep + 0.09, SECOND)
    for (const a of at) c.window(a, h + (i ? 0.1 : 0), deep + 0.008, 0.1, i ? 0.16 : 0.22)
    t.windows(-0.94, 0.94, 6, [h], deep, 0.085, 0.21, [-1])
  }
  t.ends(1, [0], [0.12 + step, 0.12 + 2 * step, 0.12 + 3 * step], 0.08, 0.2)
}

const twoHigh: Make = (t) => {
  const { c } = t
  for (const [a0, a1, b0, b1, storeys] of [[-0.92, -0.02, -0.5, 0.32, 11], [0.02, 0.92, -0.3, 0.52, 8]]) {
    const top = storeys * 0.44
    const middle = (b0 + b1) / 2
    c.box(a0, a1, -0.6, top, b0, b1, FIRST)
    c.box(a0 - 0.02, a1 + 0.02, top, top + 0.07, b0 - 0.02, b1 + 0.02, slot.flat)
    c.box((a0 + a1) / 2 - 0.17, (a0 + a1) / 2 + 0.17, top, top + 0.24, middle - 0.15, middle + 0.15, SECOND)
    for (const b of [b0 - 0.012, b1]) c.box((a0 + a1) / 2 - 0.09, (a0 + a1) / 2 + 0.09, -0.6, top, b, b + 0.012, SECOND)
    const hs = Array.from({ length: storeys }, (_, i) => 0.12 + i * 0.44)
    for (const s of [-1, 1]) for (const h of hs) for (const e of [-0.28, 0.28]) c.window((a0 + a1) / 2 + e, h, middle + s * ((b1 - b0) / 2 + 0.008), 0.11, 0.2)
  }
}

const silos: Make = (t) => {
  const { c } = t
  c.box(-1, 0.14, -0.6, 0.44, -0.56, 0.56, FIRST)
  t.roof(-1, 0.14, -0.56, 0.56, 0.44, 0.22, SECOND, FIRST)
  for (const s of [-1, 1]) c.box(-0.62, -0.26, -0.6, 0.3, s > 0 ? 0.56 : -0.575, s > 0 ? 0.575 : -0.56, slot.slate)
  t.windows(-0.98, -0.66, 1, [0.14], 0.56, 0.1, 0.13)
  for (const [a, b] of [[0.42, -0.3], [0.42, 0.3], [0.84, 0]]) {
    t.round(a, b, 0.23, 0.23, -0.6, 0.86, slot.hull)
    t.round(a, b, 0.25, 0, 0.86, 1, SECOND)
  }
  t.bar([0.1, 0.5, 0], [0.62, 1.04, 0], 0.03, slot.flat)
  t.windows(0.02, 0.12, 1, [0.14], 0.56, 0.07, 0.13)
}

const FORMS = { stacks, coolingTower, quayCrane, jibCrane, stands, stationHall, stationHouse, hut: hut(false), hutCross: hut(true), fireHouse: fireStation(true), fireStation: fireStation(false), school, schoolOld, villa, homestead, barn, chalet, gabled, corner, balconies, twoHigh, silos }

type FormName = keyof typeof FORMS | 'stadium'

export function townForms(craft: Craft): Record<FormName, () => BufferGeometry> {
  const made = (make: Make) => () => {
    const t = new Builder(craft)
    make(t)
    return t.c.geometry()
  }
  return { ...(Object.fromEntries(Object.entries(FORMS).map(([name, make]) => [name, made(make)])) as Record<keyof typeof FORMS, () => BufferGeometry>), stadium: made(stadium(craft.sides * 2)) }
}
