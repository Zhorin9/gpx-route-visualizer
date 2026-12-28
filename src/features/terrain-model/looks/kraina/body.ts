import { FIRST_EXTRA, Form, GLASS, type Vec3 } from '../form'

export const EXTRA = ['brick', 'brickDark', 'tile', 'stone', 'plaster', 'slate', 'hull', 'band', 'sail', 'wood', 'flat', 'copper', 'shingle', 'gold'] as const

export const slot = Object.fromEntries(EXTRA.map((name, i) => [name, FIRST_EXTRA + i])) as Record<(typeof EXTRA)[number], number>
// Cloth is as bright from behind as from the front.
export const CLOTH = -1

// Straight-edged bodies put together from faces; `a` and `b` lie on the ground, `h` goes up.
export class Body extends Form {
  private pane = 0

  // Every face looks away from `inside`.
  face(points: readonly Vec3[], colour: number, inside: Vec3, pane = 0) {
    const [p, q, r] = points
    const u = q.map((v, k) => v - p[k])
    const v = r.map((w, k) => w - p[k])
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const out = n.reduce((s, c, k) => s + c * (p[k] - inside[k]), 0) < 0 ? -1 : 1
    const length = Math.hypot(...n) * out
    const normal = n.map((c) => c / length) as Vec3
    for (let i = 1; i + 1 < points.length; i++) this.triangle(p, points[i], points[i + 1], normal, colour, 1, pane)
  }

  box(a0: number, a1: number, h0: number, h1: number, b0: number, b1: number, colour: number) {
    const inside: Vec3 = [(a0 + a1) / 2, (h0 + h1) / 2, (b0 + b1) / 2]
    for (const b of [b0, b1]) this.face([[a0, h0, b], [a1, h0, b], [a1, h1, b], [a0, h1, b]], colour, inside)
    for (const a of [a0, a1]) this.face([[a, h0, b0], [a, h0, b1], [a, h1, b1], [a, h1, b0]], colour, inside)
    this.face([[a0, h1, b0], [a1, h1, b0], [a1, h1, b1], [a0, h1, b1]], colour, inside)
  }

  cone(a: number, b: number, r0: number, r1: number, h0: number, h1: number, colour: number, sides = 14) {
    const at = (i: number, r: number, h: number): Vec3 => [a + r * Math.cos((i / sides) * Math.PI * 2), h, b + r * Math.sin((i / sides) * Math.PI * 2)]
    for (let i = 0; i < sides; i++) this.face(r1 ? [at(i, r0, h0), at(i + 1, r0, h0), at(i + 1, r1, h1), at(i, r1, h1)] : [at(i, r0, h0), at(i + 1, r0, h0), [a, h1, b]], colour, [a, h0 - (h1 - h0), b])
    if (r1) this.face(Array.from({ length: sides }, (_, i) => at(i, r1, h1)), colour, [a, h0, b])
  }

  // A ridged roof along the first axis, with the walls under its ends.
  gable(a0: number, a1: number, h: number, rise: number, b0: number, b1: number, colour: number, wall: number) {
    const b = (b0 + b1) / 2
    const inside: Vec3 = [(a0 + a1) / 2, h - 1, b]
    for (const e of [b0 - 0.03, b1 + 0.03]) this.face([[a0 - 0.03, h - 0.03, e], [a1 + 0.03, h - 0.03, e], [a1 + 0.03, h + rise, b], [a0 - 0.03, h + rise, b]], colour, inside)
    for (const a of [a0, a1]) this.face([[a, h, b0], [a, h, b1], [a, h + rise, b]], wall, inside)
  }

  teeth(a0: number, a1: number, b0: number, b1: number, h: number, colour: number, size = 0.055) {
    const count = Math.max(2, Math.round(Math.hypot(a1 - a0, b1 - b0) / 0.16))
    const half = size * 0.75
    for (let i = 0; i <= count; i++) {
      const a = a0 + ((a1 - a0) * i) / count
      const b = b0 + ((b1 - b0) * i) / count
      this.box(a - half, a + half, h, h + 0.09, b - half, b + half, colour)
    }
  }

  // A window on a wall that runs along the first axis, or across it.
  window(a: number, h: number, b: number, half: number, tall: number, along = true) {
    const points: Vec3[] = along ? [[a - half, h, b], [a + half, h, b], [a + half, h + tall, b], [a - half, h + tall, b]] : [[a, h, b - half], [a, h, b + half], [a, h + tall, b + half], [a, h + tall, b - half]]
    this.face(points, GLASS, along ? [a, h, 0] : [0, h, b], ++this.pane)
  }
}
