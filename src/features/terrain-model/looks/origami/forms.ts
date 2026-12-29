import { Form, FIRST, SECOND, TRUNK, type Vec3 } from '../form'
import { slot } from '../kraina/body'
import { SIGHT_FORMS } from '../kraina/sightForms'
import { townForms } from '../townForms'
import { Paper } from './body'

const FOOT = -0.6

// A cone pressed into pleats, its folds light on one side and dark on the other.
function pleats(form: Form, r: number, h0: number, h1: number, folds: number, turn: number, light = 1) {
  const at = (i: number): Vec3 => {
    const a = turn + (i / (folds * 2)) * Math.PI * 2
    const q = i % 2 ? r * 0.62 : r
    return [Math.cos(a) * q, h0 + (i % 2) * Math.abs(h1 - h0) * 0.1, Math.sin(a) * q]
  }
  for (let i = 0; i < folds * 2; i++) {
    const [p, q, tip]: Vec3[] = [at(i), at(i + 1), [0, h1, 0]]
    const u = q.map((v, k) => v - p[k])
    const v = tip.map((w, k) => w - p[k])
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const out = Math.sign(n[0] * (p[0] + q[0]) + n[2] * (p[2] + q[2])) * Math.hypot(...n)
    form.triangle(p, q, tip, n.map((c) => c / out) as Vec3, FIRST, light * (i % 2 ? 1.08 : 0.93))
  }
}

const stem = () => new Form().turned([[0.13, -0.3, 0], [0.13, 0.8, 0]], 4, TRUNK, 0.9, 1)

function fir() {
  const form = stem()
  for (const [k, [r, a, b]] of [[0.9, 0.3, 1.6], [0.7, 1, 2.3], [0.48, 1.7, 2.95]].entries()) pleats(form, r, a, b, 6, k * 0.3, 0.92 + k * 0.06)
  return form.geometry()
}

function leafy() {
  const form = stem()
  pleats(form, 0.88, 1.15, 0.45, 6, 0, 0.86)
  pleats(form, 0.88, 1.15, 2.45, 6, 0)
  return form.geometry()
}

function house(storeys: number) {
  const c = new Paper()
  const top = 0.55 + storeys * 0.6
  c.box(-1, 1, -1.6, top, -0.78, 0.78, FIRST)
  c.roof(-1, 1, top, 0.95, -0.78, 0.78, SECOND, FIRST, 0.17)
  const hs = Array.from({ length: storeys }, (_, i) => 0.4 + i * 0.62)
  c.rows([-0.5, 0.5], hs, 0.79, 0.15, 0.34)
  for (const a of [-1.01, 1.01]) c.window(a, 0.4, 0, 0.15, 0.34, false)
  return c.geometry()
}

function slab(storeys: number) {
  const c = new Paper()
  const top = storeys * 0.44
  c.box(-1, 1, FOOT, top, -0.34, 0.34, FIRST)
  c.box(-1.05, 1.05, top, top + 0.09, -0.4, 0.4, slot.flat)
  for (const a of [-1, 1]) c.box(Math.min(a, a * 1.012), Math.max(a, a * 1.012), FOOT, top, -0.34, 0.34, SECOND)
  c.rows([-0.72, -0.24, 0.24, 0.72], Array.from({ length: storeys }, (_, i) => 0.12 + i * 0.44), 0.346, 0.12, 0.2)
  return c.geometry()
}

function tenement() {
  const c = new Paper()
  c.box(-1, 1, FOOT, 2.3, -0.8, 0.8, FIRST)
  c.roof(-1, 1, 2.3, 0.95, -0.8, 0.8, SECOND, FIRST, 0.1)
  c.rows([-0.6, 0, 0.6], [0.2, 0.92, 1.64], 0.81, 0.15, 0.38)
  for (const a of [-1.01, 1.01]) for (const h of [0.92, 1.64]) c.window(a, h, 0, 0.15, 0.38, false)
  return c.geometry()
}

function hall() {
  const c = new Paper()
  c.box(-1, 1, FOOT, 0.52, -0.62, 0.62, FIRST)
  for (let i = 0; i < 3; i++) {
    const [a, e] = [-1 + (i * 2) / 3, -1 + ((i + 1) * 2) / 3]
    const inside: Vec3 = [(a + e) / 2 - 0.05, 0.1, 0]
    c.face([[a, 0.84, -0.62], [e, 0.52, -0.62], [e, 0.52, 0.62], [a, 0.84, 0.62]], SECOND, inside)
    c.face([[a, 0.52, -0.62], [a, 0.52, 0.62], [a, 0.84, 0.62], [a, 0.84, -0.62]], FIRST, [a + 1, 0.5, 0])
    for (const b of [-0.62, 0.62]) c.face([[a, 0.52, b], [e, 0.52, b], [a, 0.84, b]], FIRST, [0, 0.52, 0])
  }
  c.rows([-0.66, 0, 0.66], [0.1], 0.63, 0.17, 0.22)
  return c.geometry()
}

function store() {
  const c = new Paper()
  c.box(-1, 1, FOOT, 0.46, -0.6, 0.6, FIRST)
  c.roof(-1, 1, 0.46, 0.3, -0.6, 0.6, SECOND, FIRST)
  c.rows([-0.5, 0.5], [0.02], 0.61, 0.2, 0.28)
  return c.geometry()
}

function castle() {
  const c = new Paper()
  const { brick, brickDark, tile } = slot
  for (const s of [-1, 1]) {
    c.box(-1, 1, -0.5, 0.42, s * 0.74 - 0.05, s * 0.74 + 0.05, brick)
    c.box(s - 0.05, s + 0.05, -0.5, 0.42, -0.74, 0.74, brick)
    c.crown(-0.72, 0.72, s * 0.74, s * 0.74, 0.42, brick)
    for (const b of [-0.74, 0.74]) {
      c.cone(s, b, 0.19, 0.19, -0.5, 0.78, brickDark, 6)
      c.cone(s, b, 0.26, 0, 0.78, 1.32, tile, 6)
    }
  }
  c.box(-0.62, 0.42, -0.5, 0.74, -0.5, -0.14, brickDark)
  c.roof(-0.62, 0.42, 0.74, 0.34, -0.5, -0.14, tile, brickDark, 0.05)
  for (let i = 0; i < 4; i++) for (const b of [-0.51, -0.13]) c.window(-0.46 + i * 0.22, 0.42, b, 0.045, 0.17)
  c.box(0.36, 0.72, -0.5, 1.2, -0.52, -0.16, brick)
  c.spire(0.54, -0.34, 0.23, 1.2, 0.42, tile)
  for (const b of [-0.53, -0.15]) c.window(0.54, 0.86, b, 0.05, 0.18)
  c.box(-0.2, 0.2, -0.5, 0.62, 0.62, 0.86, brickDark)
  c.roof(-0.2, 0.2, 0.62, 0.24, 0.62, 0.86, tile, brickDark, 0.04)
  c.window(0, 0, 0.87, 0.09, 0.3)
  return c.geometry()
}

function keep() {
  const c = new Paper()
  const { stone, plaster, tile } = slot
  c.cone(-0.55, -0.2, 0.31, 0.28, -0.5, 1.15, stone, 6)
  c.cone(-0.55, -0.2, 0.38, 0, 1.15, 1.7, tile, 6)
  c.box(-0.35, 0.8, -0.5, 0.56, -0.42, 0.04, plaster)
  c.roof(-0.35, 0.8, 0.56, 0.4, -0.42, 0.04, tile, plaster, 0.06)
  for (let i = 0; i < 3; i++) for (const b of [-0.43, 0.05]) c.window(0.02 + i * 0.28, 0.22, b, 0.055, 0.2)
  c.box(-0.75, 0.8, -0.5, 0.24, 0.58, 0.68, stone)
  c.crown(-0.68, 0.73, 0.63, 0.63, 0.24, stone)
  for (const a of [-0.75, 0.76]) c.box(a - 0.05, a + 0.05, -0.5, 0.24, 0, 0.68, stone)
  return c.geometry()
}

function church({ wall, tower, roof, top }: { wall: number; tower: number; roof: number; top: number }, high: number, rise: number, spire: number) {
  const c = new Paper()
  c.box(-0.5, 0.9, -0.5, 0.62, -0.36, 0.36, wall)
  c.roof(-0.5, 0.9, 0.62, rise, -0.36, 0.36, roof, wall, 0.06)
  c.box(-0.96, -0.46, -0.5, high, -0.25, 0.25, tower)
  c.spire(-0.71, 0, 0.31, high, spire, top)
  c.rows([-0.16, 0.24, 0.64], [0.12], 0.365, 0.07, 0.34)
  for (const b of [-0.255, 0.255]) c.window(-0.71, high - 0.42, b, 0.08, 0.26)
  return c
}

function churchTwin() {
  const c = new Paper()
  const { plaster, stone, copper, tile } = slot
  c.box(-0.6, 0.9, -0.5, 0.66, -0.36, 0.36, plaster)
  c.roof(-0.6, 0.9, 0.66, 0.46, -0.36, 0.36, tile, plaster, 0.06)
  c.box(-0.8, -0.58, -0.5, 1, -0.2, 0.2, stone)
  for (const b of [-0.36, 0.36]) {
    c.box(-0.94, -0.58, -0.5, 1.24, b - 0.18, b + 0.18, plaster)
    c.lantern(-0.76, b, 0.24, 1.24, copper)
    c.window(-0.76, 0.8, b + Math.sign(b) * 0.185, 0.07, 0.26)
  }
  c.rows([-0.22, 0.2, 0.62], [0.14], 0.365, 0.07, 0.34)
  return c.geometry()
}

function churchEastern() {
  const c = new Paper()
  const { plaster, copper, gold } = slot
  c.box(-0.75, 0.75, -0.5, 0.64, -0.4, 0.4, plaster)
  c.spire(0, 0, 0.82, 0.64, 0.3, copper, 0.47)
  c.cone(0.06, 0, 0.23, 0.23, 0.7, 1.16, plaster, 6)
  c.lantern(0.06, 0, 0.33, 1.16, gold)
  for (const a of [-0.52, 0.58]) {
    c.cone(a, 0, 0.13, 0.13, 0.66, 1, plaster, 6)
    c.lantern(a, 0, 0.19, 1, gold)
  }
  c.rows([-0.42, 0, 0.42], [0.12], 0.405, 0.07, 0.3)
  return c.geometry()
}

const { plaster, slate, brick, brickDark, tile, wood, shingle } = slot
const { ruin, tower, sailship, boat } = SIGHT_FORMS

export const FORMS = {
  fir,
  leafy,
  house: () => house(1),
  tallHouse: () => house(2),
  block: () => slab(5),
  high: () => slab(10),
  tenement,
  hall,
  store,
  ...townForms({ body: () => new Paper(), sides: 6, over: 0.08, fewer: 1.8 }),
  castle,
  keep,
  church: () => church({ wall: plaster, tower: plaster, roof: tile, top: slate }, 1.32, 0.52, 0.95).geometry(),
  churchBrick: () => church({ wall: brick, tower: brickDark, roof: tile, top: tile }, 1.45, 0.7, 0.6).geometry(),
  churchWood: () => church({ wall: wood, tower: wood, roof: shingle, top: shingle }, 1.1, 0.8, 0.9).geometry(),
  churchTwin,
  churchEastern,
  ruin,
  tower,
  sailship,
  boat,
}
