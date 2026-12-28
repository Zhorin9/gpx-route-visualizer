import { FIRST, GLASS, SECOND, type Vec3 } from '../form'
import { Body, slot } from './body'

const FOOT = -0.6

// A slab of flats: rows of windows, stairs marked down the front in the second colour, a flat roof.
function slab(storeys: number) {
  const c = new Body()
  const step = 0.44
  const top = storeys * step
  const deep = 0.34
  c.box(-1, 1, FOOT, top, -deep, deep, FIRST)
  c.box(-1.02, 1.02, top, top + 0.07, -deep - 0.02, deep + 0.02, slot.flat)
  const stairs = [-0.5, 0.5]
  for (const a of stairs) {
    c.box(a - 0.1, a + 0.1, FOOT, top + 0.02, deep, deep + 0.03, SECOND)
    c.box(a - 0.14, a + 0.14, top + 0.07, top + 0.27, -0.15, 0.15, FIRST)
  }
  // The gable ends of such flats are often painted.
  for (const a of [-1, 1]) c.box(Math.min(a, a * 1.012), Math.max(a, a * 1.012), FOOT, top, -deep, deep, SECOND)
  for (let i = 0; i < storeys; i++) {
    const h = 0.12 + i * step
    for (const a of [-0.84, -0.22, 0, 0.22, 0.84]) c.window(a, h, deep + 0.006, 0.075, 0.2)
    for (const a of stairs) c.window(a, h, deep + 0.036, 0.045, 0.2)
    for (const a of [-0.82, -0.5, -0.17, 0.17, 0.5, 0.82]) c.window(a, h, -deep - 0.006, 0.09, 0.2)
  }
  return c.geometry()
}

// A town house of a few storeys: shops below, a cornice, and a roof steep enough to be seen.
function tenement() {
  const c = new Body()
  const deep = 0.8
  const top = 2.3
  c.box(-1, 1, FOOT, top, -deep, deep, FIRST)
  c.box(-1.03, 1.03, 0.5, 0.57, -deep - 0.04, deep + 0.04, slot.stone)
  c.box(-1.05, 1.05, top, top + 0.09, -deep - 0.07, deep + 0.07, slot.stone)
  const [eave, high, flat, ridge] = [top + 0.09, 0.62, 0.4, 0.2]
  const foot: Vec3[] = [[-1.05, eave, -deep - 0.07], [1.05, eave, -deep - 0.07], [1.05, eave, deep + 0.07], [-1.05, eave, deep + 0.07]]
  const head: Vec3[] = [[-0.86, eave + high, -flat], [0.86, eave + high, -flat], [0.86, eave + high, flat], [-0.86, eave + high, flat]]
  const inside: Vec3 = [0, eave - 1, 0]
  foot.forEach((p, i) => c.face([p, foot[(i + 1) % 4], head[(i + 1) % 4], head[i]], SECOND, inside))
  for (const b of [-1, 1]) c.face([[-0.86, eave + high, b * flat], [0.86, eave + high, b * flat], [0.86, eave + high + ridge, 0], [-0.86, eave + high + ridge, 0]], SECOND, inside)
  for (const a of [-0.86, 0.86]) c.face([[a, eave + high, -flat], [a, eave + high, flat], [a, eave + high + ridge, 0]], SECOND, inside)
  for (const [a, b] of [[-0.6, 0.2], [0.55, -0.2]]) c.box(a - 0.1, a + 0.1, eave + 0.4, eave + high + ridge + 0.16, b - 0.12, b + 0.12, slot.brickDark)
  for (const side of [-1, 1]) {
    const b = side * (deep + 0.01)
    for (const a of [-0.62, 0, 0.62]) {
      for (const h of [0.72, 1.24, 1.76]) c.window(a, h, b, 0.13, 0.32)
      c.window(a, 0.02, b, 0.21, 0.36)
    }
    for (const h of [0.72, 1.24, 1.76]) for (const d of [-0.36, 0.36]) c.window(side * 1.01, h, d, 0.12, 0.32, false)
  }
  return c.geometry()
}

// A works hall with a saw-toothed roof, glazed on its steep sides.
function hall() {
  const c = new Body()
  const [top, rise, teeth, deep] = [0.52, 0.26, 4, 0.62]
  c.box(-1, 1, FOOT, top, -deep, deep, FIRST)
  const wide = 2 / teeth
  for (let i = 0; i < teeth; i++) {
    const [a, e] = [-1 + i * wide, -1 + (i + 1) * wide]
    const inside: Vec3 = [(a + e) / 2 - 0.05, top - 0.4, 0]
    c.face([[a, top + rise, -deep], [e, top, -deep], [e, top, deep], [a, top + rise, deep]], SECOND, inside)
    c.face([[a, top, -deep], [a, top, deep], [a, top + rise, deep], [a, top + rise, -deep]], GLASS, [a + 1, top, 0], i + 40)
    for (const b of [-deep, deep]) c.face([[a, top, b], [e, top, b], [a, top + rise, b]], FIRST, [0, top, 0])
    for (const b of [-deep - 0.006, deep + 0.006]) c.window((a + e) / 2, 0.08, b, 0.13, 0.24)
  }
  c.cone(0.72, -0.4, 0.07, 0.055, top, 1.75, slot.brick, 10)
  return c.geometry()
}

// A plain store: a long low roof and gates.
function store() {
  const c = new Body()
  const [top, deep] = [0.46, 0.6]
  c.box(-1, 1, FOOT, top, -deep, deep, FIRST)
  c.gable(-1, 1, top, 0.2, -deep, deep, SECOND, FIRST)
  for (const b of [-deep, deep]) for (const a of [-0.66, -0.22, 0.22, 0.66]) c.box(a - 0.13, a + 0.13, FOOT, 0.3, Math.min(b, b * 1.015), Math.max(b, b * 1.015), slot.slate)
  for (const a of [-0.5, 0, 0.5]) c.box(a - 0.07, a + 0.07, top + 0.1, top + 0.3, -0.07, 0.07, slot.flat)
  return c.geometry()
}

export const BUILDING_FORMS = { block: () => slab(5), high: () => slab(10), tenement, hall, store }
