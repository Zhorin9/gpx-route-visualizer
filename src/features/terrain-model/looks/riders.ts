import type { BufferGeometry } from 'three'
import type { RiderKind } from '../types'
import { FIRST, GLASS, SECOND, TRUNK, type Vec3 } from './form'
import { Body, slot } from './kraina/body'
import type { Prop } from './look'

const { sail, band, wood, brick, gold, flat } = slot
// Radians for each of its own sizes ridden.
const PACE = { steps: 0.6, bikeWheel: 0.8, pedals: 0.62, carWheel: 0.9 }

type Flat = [a: number, h: number]

// Everything faces the first axis and stands on 0.
class Figure extends Body {
  private readonly sides: number

  constructor(sides: number) {
    super()
    this.sides = sides
  }

  private get round() {
    return this.sides > 6
  }

  // From one point to another, its ends rounded off unless `cut`; `wide` stretches it sideways.
  limb(p: Vec3, q: Vec3, r0: number, r1: number, colour: number, { wide = 1, cut = false } = {}) {
    const way = q.map((v, i) => v - p[i]) as Vec3
    const long = Math.hypot(...way) || 1
    const w = way.map((v) => v / long) as Vec3
    const aside: Vec3 = Math.abs(w[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1]
    const along = aside.reduce((s, v, i) => s + v * w[i], 0)
    const flatly = aside.map((v, i) => v - along * w[i])
    const v = flatly.map((c) => c / Math.hypot(...flatly)) as Vec3
    const u: Vec3 = [v[1] * w[2] - v[2] * w[1], v[2] * w[0] - v[0] * w[2], v[0] * w[1] - v[1] * w[0]]
    const cap = cut ? [] : this.round ? [[0.35, 0.9], [0.8, 0.5]] : [[0.5, 0.7]]
    const rings = [...cap.map(([t, r]) => [-t * r0, r * r0]).reverse(), [0, r0], [long, r1], ...cap.map(([t, r]) => [long + t * r1, r * r1])]
    const at = ([t, r]: number[], i: number) => {
      const a = ((i + 0.5) / this.sides) * Math.PI * 2
      return p.map((c, k) => c + w[k] * t + u[k] * Math.cos(a) * r + v[k] * Math.sin(a) * r * wide) as Vec3
    }
    const middle = p.map((c, i) => (c + q[i]) / 2) as Vec3
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < this.sides; i++) this.face([at(rings[j], i), at(rings[j], i + 1), at(rings[j + 1], i + 1), at(rings[j + 1], i)], colour, middle)
    for (const ring of [rings[0], rings[rings.length - 1]]) this.face(Array.from({ length: this.sides }, (_, i) => at(ring, i)), colour, middle)
  }

  // `from` -1 is a whole ball, 0 its upper half.
  ball([a, h, b]: Vec3, r: number, colour: number, from = -1) {
    const rows = this.round ? 6 : 3
    const at = (j: number, i: number): Vec3 => {
      const up = from + ((1 - from) * j) / rows
      const q = Math.sqrt(Math.max(0, 1 - up * up)) * r
      const turn = (i / this.sides) * Math.PI * 2
      return [a + q * Math.cos(turn), h + up * r, b + q * Math.sin(turn)]
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < this.sides; i++) {
        const [p, q, s, t] = [at(j, i), at(j, i + 1), at(j + 1, i + 1), at(j + 1, i)]
        this.face(j === 0 && from === -1 ? [p, s, t] : j === rows - 1 ? [p, q, s] : [p, q, s, t], colour, [a, h, b])
      }
    }
    if (from > -1) this.face(Array.from({ length: this.sides }, (_, i) => at(0, i)), colour, [a, h + r, b])
  }

  // An outline seen from the side, as thick as `half` says at each height.
  slab(points: readonly Flat[], half: number | ((h: number) => number), colour: number, b = 0) {
    const reach = typeof half === 'number' ? () => half : half
    const mean = (k: 0 | 1) => points.reduce((s, p) => s + p[k], 0) / points.length
    const middle: Vec3 = [mean(0), mean(1), b]
    for (const s of [-1, 1]) this.face(points.map(([a, h]): Vec3 => [a, h, b + s * reach(h)]), colour, middle)
    points.forEach(([a, h], i) => {
      const [c, g] = points[(i + 1) % points.length]
      this.face([[a, h, b - reach(h)], [c, g, b - reach(g)], [c, g, b + reach(g)], [a, h, b + reach(h)]], colour, middle)
    })
  }

  tyre(a: number, h: number, r: number, thick: number, half: number, colour: number) {
    const count = this.round ? 22 : 10
    const at = (i: number, q: number, b: number): Vec3 => [a + Math.cos((i / count) * 2 * Math.PI) * q, h + Math.sin((i / count) * 2 * Math.PI) * q, b]
    for (let i = 0; i < count; i++) {
      const middle = at(i + 0.5, r - thick / 2, 0)
      for (const b of [-half, half]) this.face([at(i, r, b), at(i + 1, r, b), at(i + 1, r - thick, b), at(i, r - thick, b)], colour, middle)
      for (const q of [r, r - thick]) this.face([at(i, q, -half), at(i + 1, q, -half), at(i + 1, q, half), at(i, q, half)], colour, middle)
    }
  }

  hat(a: number, h: number, colour: number, ribbon: number) {
    const sides = this.round ? 16 : 6
    this.cone(a, 0, 0.33, 0.3, h, h + 0.04, colour, sides)
    this.cone(a, 0, 0.21, 0.16, h + 0.04, h + 0.2, colour, sides)
    this.cone(a, 0, 0.215, 0.21, h + 0.04, h + 0.08, ribbon, sides)
  }
}

// The knee or the elbow between two points; `way` 1 bends it forwards.
function joint(p: Vec3, q: Vec3, upper: number, lower: number, way: 1 | -1): Vec3 {
  const [a, h] = [q[0] - p[0], q[1] - p[1]]
  const long = Math.hypot(a, h)
  const reach = Math.min(long, upper + lower - 0.001)
  const down = (upper * upper - lower * lower + reach * reach) / (2 * reach)
  const out = Math.sqrt(Math.max(0, upper * upper - down * down)) * way
  return [p[0] + (a * down - h * out) / long, p[1] + (h * down + a * out) / long, (p[2] + q[2]) / 2]
}

function walker(sides: number, stride: number): BufferGeometry {
  const c = new Figure(sides)
  const step = stride * PACE.steps
  for (const [b, phase] of [[0.13, step], [-0.13, step + Math.PI]]) {
    const lifted = Math.max(0, -Math.sin(phase))
    const hip: Vec3 = [0, 0.86, b * 0.9]
    const foot: Vec3 = [0.33 * Math.cos(phase), 0.13 + 0.17 * lifted, b]
    const knee = joint(hip, foot, 0.41, 0.42, 1)
    c.limb(hip, knee, 0.15, 0.125, band)
    c.limb(knee, foot, 0.125, 0.1, band)
    const toes = 0.036 * Math.cos(phase)
    c.limb([foot[0] - 0.03, foot[1] - 0.05, b], [foot[0] + 0.16, foot[1] - 0.05 + toes, b], 0.1, 0.085, wood)
  }
  c.limb([0, 0.9, 0], [0.07, 1.36, 0], 0.2, 0.21, FIRST, { wide: 1.3 })

  const swing = Math.cos(step)
  const pole = 0.12 * Math.max(0, Math.sin(step))
  const front = 0.36 - 0.15 * swing
  for (const [side, a, h] of [[1, front, 1.08 + pole / 2], [-1, 0.06 + 0.24 * swing, 0.95]]) {
    const shoulder: Vec3 = [0.07, 1.4, side * 0.3]
    const hand: Vec3 = [a, h, side * 0.36]
    const [ea, eh] = joint(shoulder, hand, 0.31, 0.31, -1)
    const elbow: Vec3 = [ea, eh, side * 0.37]
    c.limb(shoulder, elbow, 0.095, 0.085, FIRST)
    c.limb(elbow, hand, 0.085, 0.07, FIRST)
    c.ball([a + 0.04, h, side * 0.36], 0.08, brick)
  }
  c.limb([front, 1.24 + pole, 0.36], [0.42 - 0.3 * swing, pole, 0.38], 0.032, 0.026, TRUNK, { cut: true })

  c.slab([[-0.17, 0.92], [-0.45, 0.95], [-0.47, 1.4], [-0.38, 1.56], [-0.14, 1.52]], 0.25, SECOND)
  c.slab([[-0.45, 0.99], [-0.55, 1.01], [-0.55, 1.2], [-0.46, 1.23]], 0.17, SECOND)
  c.limb([-0.3, 1.64, -0.27], [-0.3, 1.64, 0.27], 0.095, 0.095, sail)
  c.ball([0.12, 1.74, 0], 0.2, brick)
  c.hat(0.12, 1.79, sail, SECOND)
  return c.geometry()
}

function bike(sides: number, stride: number): BufferGeometry {
  const c = new Figure(sides)
  const r = 0.4
  for (const a of [-0.62, 0.62]) {
    c.tyre(a, r, r, 0.085, 0.05, band)
    c.limb([a, r, -0.07], [a, r, 0.07], 0.05, 0.05, flat, { cut: true })
    for (let k = 0; k < 3; k++) {
      const turn = (k / 3) * Math.PI - stride * PACE.bikeWheel
      const [x, y] = [Math.cos(turn) * 0.33, Math.sin(turn) * 0.33]
      c.limb([a - x, r - y, 0], [a + x, r + y, 0], 0.013, 0.013, flat, { cut: true })
    }
  }
  const [rear, crank, saddle, post, head, front]: Vec3[] = [[-0.62, r, 0], [-0.08, 0.36, 0], [-0.26, 0.92, 0], [-0.24, 0.84, 0], [0.42, 0.92, 0], [0.62, r, 0]]
  for (const [p, q] of [[rear, crank], [rear, post], [crank, saddle], [post, head], [crank, head], [front, [0.4, 1.04, 0] as Vec3]]) c.limb(p, q, 0.043, 0.043, SECOND, { cut: true })
  c.limb([-0.38, 0.97, 0], [-0.14, 0.96, 0], 0.07, 0.045, band)
  c.limb([0.4, 1.04, 0], [0.5, 1.06, 0], 0.035, 0.035, band)
  c.limb([0.5, 1.06, -0.24], [0.5, 1.06, 0.24], 0.035, 0.035, band)

  for (const [b, turn] of [[0.15, -stride * PACE.pedals], [-0.15, Math.PI - stride * PACE.pedals]]) {
    const [a, h] = [-0.08 + 0.17 * Math.cos(turn), 0.38 + 0.17 * Math.sin(turn)]
    const hip: Vec3 = [-0.22, 1.05, b * 0.9]
    const ankle: Vec3 = [a - 0.03, h + 0.05, b]
    const knee = joint(hip, ankle, 0.44, 0.46, 1)
    c.limb(hip, knee, 0.135, 0.11, band)
    c.limb(knee, ankle, 0.095, 0.07, brick)
    c.limb([a - 0.05, h, b], [a + 0.14, h - 0.01, b], 0.07, 0.055, sail)
    c.limb([-0.08, 0.38, b * 0.5], [a, h - 0.05, b * 0.6], 0.03, 0.03, flat, { cut: true })
  }
  c.limb([-0.22, 1.1, 0], [0.18, 1.5, 0], 0.18, 0.18, FIRST, { wide: 1.25 })
  for (const s of [-1, 1]) {
    c.limb([0.2, 1.5, s * 0.23], [0.34, 1.24, s * 0.28], 0.085, 0.07, FIRST)
    c.limb([0.34, 1.24, s * 0.28], [0.5, 1.1, s * 0.22], 0.06, 0.055, brick)
  }
  c.ball([0.36, 1.74, 0], 0.17, brick)
  c.ball([0.34, 1.76, 0], 0.215, sail, 0.05)
  return c.geometry()
}

function car(sides: number, stride: number): BufferGeometry {
  const c = new Figure(sides)
  c.slab([[-1.2, 0.24], [1.2, 0.24], [1.28, 0.42], [1.25, 0.64], [1.12, 0.74], [0.62, 0.82], [-1.12, 0.84], [-1.26, 0.7], [-1.28, 0.42]], 0.6, FIRST)
  const cabin = (h: number) => 0.56 - (h - 0.82) * 0.24
  c.slab([[0.68, 0.81], [0.3, 1.27], [-0.86, 1.29], [-1.08, 0.83]], cabin, sail)
  const sideGlass: Flat[][] = [[[0.52, 0.87], [0.24, 1.2], [-0.12, 1.21], [-0.12, 0.87]], [[-0.2, 0.87], [-0.2, 1.21], [-0.8, 1.22], [-0.96, 0.87]]]
  for (const s of [-1, 1]) for (const pane of sideGlass) c.face(pane.map(([a, h]): Vec3 => [a, h, s * (cabin(h) + 0.012)]), GLASS, [0, 1, 0])
  for (const [[a, h], [e, g]] of [[[0.638, 0.88], [0.368, 1.21]], [[-1.073, 0.88], [-0.918, 1.21]]]) {
    const [low, high] = [cabin(h) - 0.07, cabin(g) - 0.07]
    c.face([[a, h, -low], [a, h, low], [e, g, high], [e, g, -high]], GLASS, [0, 0.9, 0])
  }

  const r = 0.27
  for (const a of [-0.78, 0.78]) {
    for (const s of [-1, 1]) {
      c.limb([a, r, s * 0.46], [a, r, s * 0.64], r, r, band, { cut: true })
      c.limb([a, r, s * 0.62], [a, r, s * 0.665], 0.17, 0.16, sail, { cut: true })
      for (let k = 0; k < 2; k++) {
        const turn = (k / 2) * Math.PI - stride * PACE.carWheel
        const [x, y] = [Math.cos(turn), Math.sin(turn)]
        const at = (long: number, wide: number): Flat => [a + x * long - y * wide, r + y * long + x * wide]
        c.slab([at(-0.17, -0.035), at(0.17, -0.035), at(0.17, 0.035), at(-0.17, 0.035)], 0.01, band, s * 0.672)
      }
    }
  }
  for (const s of [-1, 1]) {
    c.limb([1.24, 0.58, s * 0.42], [1.3, 0.58, s * 0.42], 0.09, 0.08, gold, { cut: true })
    c.box(-1.3, -1.24, 0.52, 0.66, s * 0.44 - 0.09, s * 0.44 + 0.09, SECOND)
    c.box(s * 1.28 - 0.06, s * 1.28 + 0.06, 0.3, 0.4, -0.58, 0.58, flat)
  }

  for (const a of [-0.65, 0]) c.box(a - 0.025, a + 0.025, 1.28, 1.34, -0.42, 0.42, band)
  c.box(-0.7, 0.08, 1.34, 1.52, -0.3, 0.16, wood)
  c.box(-0.42, -0.36, 1.335, 1.535, -0.31, 0.17, gold)
  c.box(-0.6, 0.1, 1.34, 1.46, 0.2, 0.4, SECOND)
  return c.geometry()
}

interface RiderForm {
  // `stride`: how far it has come, in its own sizes.
  form: (sides: number, stride: number) => BufferGeometry
  // Of the land, where the block is about 2 across.
  size: number
  // Half of what it stands on, in its own sizes.
  half: number
  // With the slope; people stand upright.
  leans: boolean
  paint: Prop['paint']
}

export const RIDERS: Record<RiderKind, RiderForm> = {
  walker: { form: walker, size: 0.037, half: 0.35, leans: false, paint: [{ name: 'crane', pick: 0 }, { name: 'signal', pick: 0 }] },
  bike: { form: bike, size: 0.04, half: 0.8, leans: true, paint: [{ name: 'signal', pick: 0 }, { name: 'crane', pick: 0 }] },
  car: { form: car, size: 0.033, half: 1.1, leans: true, paint: [{ name: 'train', pick: 0.5 }, { name: 'signal', pick: 0 }] },
}
