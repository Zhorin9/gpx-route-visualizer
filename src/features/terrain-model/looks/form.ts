import { BufferAttribute, BufferGeometry } from 'three'

export type Vec3 = [number, number, number]

// What a corner is coloured with: the prop's first or second colour, the palette's `trunk` or `glass`, or one of the look's extra colours.
export const FIRST = 0
export const SECOND = 1
export const TRUNK = 2
export const GLASS = 3
export const FIRST_EXTRA = 4

// Collects the triangles of one form.
export class Form {
  private readonly position: number[] = []
  private readonly normal: number[] = []
  private readonly paint: number[] = []

  // `pane` numbers the windows from 1, so each house lights its own; below 0 is cloth that light comes through.
  corner(p: Vec3, n: Vec3, slot: number, shade = 1, pane = 0) {
    this.position.push(...p)
    this.normal.push(...n)
    this.paint.push(slot, shade, pane)
  }

  triangle(a: Vec3, b: Vec3, c: Vec3, n: Vec3, slot: number, shade = 1, pane = 0) {
    for (const p of [a, b, c]) this.corner(p, n, slot, shade, pane)
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, n: Vec3, slot: number, shade = 1, pane = 0) {
    this.triangle(a, b, c, n, slot, shade, pane)
    this.triangle(a, c, d, n, slot, shade, pane)
  }

  // A shape turned around the upright axis: rings of radius, height and how far the normal leans up, from the bottom.
  turned(rings: readonly Vec3[], sides: number, slot: number, dark: number, light: number) {
    const at = (k: number, i: number): [Vec3, Vec3] => {
      const [r, h, up] = rings[k]
      const a = (i / sides) * Math.PI * 2
      const len = Math.hypot(1, up)
      return [[Math.cos(a) * r, h, Math.sin(a) * r], [Math.cos(a) / len, up / len, Math.sin(a) / len]]
    }
    const shade = (k: number) => dark + (light - dark) * (k / (rings.length - 1))
    for (let k = 0; k + 1 < rings.length; k++) {
      for (let i = 0; i < sides; i++) for (const [a, b] of [[k, i], [k, i + 1], [k + 1, i + 1], [k, i], [k + 1, i + 1], [k + 1, i]]) if (rings[k][0] || a !== k) this.corner(...at(a, b), slot, shade(a))
    }
    return this
  }

  geometry(): BufferGeometry {
    const out = new BufferGeometry()
    out.setAttribute('position', new BufferAttribute(Float32Array.from(this.position), 3))
    out.setAttribute('normal', new BufferAttribute(Float32Array.from(this.normal), 3))
    out.setAttribute('paint', new BufferAttribute(Float32Array.from(this.paint), 3))
    return out
  }
}
