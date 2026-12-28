import { GLASS, SECOND, FIRST, type Vec3 } from '../form'
import { Body } from '../kraina/body'

// Shapes one could cut out and fold: few faces, few windows.
export class Paper extends Body {
  // A folded sheet for a roof, hanging over the walls and thick enough to be seen from below.
  roof(a0: number, a1: number, h: number, rise: number, b0: number, b1: number, colour: number, wall: number, over = 0.08) {
    const b = (b0 + b1) / 2
    const drop = (rise * over) / ((b1 - b0) / 2)
    const inside: Vec3 = [(a0 + a1) / 2, h - 3, b]
    for (const e of [b0 - over, b1 + over]) this.face([[a0 - over, h - drop, e], [a1 + over, h - drop, e], [a1 + over, h + rise, b], [a0 - over, h + rise, b]], colour, inside)
    for (const a of [a0, a1]) this.face([[a, h, b0], [a, h, b1], [a, h + rise, b]], wall, [(a0 + a1) / 2, h, b])
  }

  // Four sides, each folded down the middle.
  spire(a: number, b: number, half: number, h: number, rise: number, colour: number, across = half) {
    const foot = [[-1, -1], [0, -0.86], [1, -1], [0.86, 0], [1, 1], [0, 0.86], [-1, 1], [-0.86, 0]].map(([i, j]): Vec3 => [a + i * half, h, b + j * across])
    foot.forEach((p, i) => this.face([p, foot[(i + 1) % 8], [a, h + rise, b]], colour, [a, h - 1, b]))
  }

  lantern(a: number, b: number, r: number, h: number, colour: number) {
    this.cone(a, b, r * 0.55, r, h, h + r * 0.75, colour, 6)
    this.cone(a, b, r, 0, h + r * 0.75, h + r * 2.4, colour, 6)
  }

  crown(a0: number, a1: number, b0: number, b1: number, h: number, colour: number, size = 0.07) {
    const count = Math.max(2, Math.round(Math.hypot(a1 - a0, b1 - b0) / 0.25))
    for (let i = 0; i <= count; i++) {
      const [a, b] = [a0 + ((a1 - a0) * i) / count, b0 + ((b1 - b0) * i) / count]
      this.box(a - size, a + size, h, h + 0.11, b - size * 0.6, b + size * 0.6, colour)
    }
  }

  // The same windows on both long sides.
  rows(as: readonly number[], hs: readonly number[], b: number, half: number, tall: number) {
    for (const side of [-1, 1]) for (const h of hs) for (const a of as) this.window(a, h, side * b, half, tall)
  }
}

export { FIRST, GLASS, SECOND }
