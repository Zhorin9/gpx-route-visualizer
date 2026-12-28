import type { Vec3 } from '../form'
import { Body, slot } from './body'

// An onion on a neck, by its widest radius.
function onion(c: Body, a: number, b: number, r: number, h: number, colour: number) {
  c.cone(a, b, r * 0.62, r * 1.02, h, h + r * 0.55, colour, 10)
  c.cone(a, b, r * 1.02, r * 0.5, h + r * 0.55, h + r * 1.35, colour, 10)
  c.cone(a, b, r * 0.5, 0, h + r * 1.35, h + r * 2.3, colour, 10)
}

// Two towers with onion tops and a bright front between them.
export function churchTwin() {
  const c = new Body()
  const { plaster, stone, copper, tile } = slot
  c.box(-0.6, 0.9, -0.5, 0.66, -0.36, 0.36, plaster)
  c.gable(-0.6, 0.9, 0.66, 0.44, -0.36, 0.36, tile, plaster)
  c.cone(0.9, 0, 0.3, 0.3, -0.5, 0.6, plaster, 12)
  c.cone(0.9, 0, 0.34, 0, 0.6, 0.86, tile, 12)
  c.box(-0.78, -0.58, -0.5, 1.02, -0.2, 0.2, stone)
  c.gable(-0.78, -0.58, 1.02, 0.16, -0.2, 0.2, copper, stone)
  for (const b of [-0.34, 0.34]) {
    c.box(-0.92, -0.58, -0.5, 1.22, b - 0.17, b + 0.17, plaster)
    c.box(-0.95, -0.55, 1.22, 1.28, b - 0.2, b + 0.2, stone)
    onion(c, -0.75, b, 0.2, 1.28, copper)
    c.window(-0.75, 0.82, b + Math.sign(b) * 0.175, 0.06, 0.24)
    c.window(-0.925, 0.82, b, 0.06, 0.24, false)
  }
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) c.window(-0.36 + i * 0.3, 0.16, side * 0.365, 0.055, 0.32)
  c.window(-0.785, 0.3, 0, 0.08, 0.34, false)
  return c.geometry()
}

// Gothic: brick, a steep roof, a tower with a stepped top and props along the walls.
export function churchBrick() {
  const c = new Body()
  const { brick, brickDark, tile, stone } = slot
  c.box(-0.5, 0.75, -0.5, 0.7, -0.32, 0.32, brick)
  c.gable(-0.5, 0.75, 0.7, 0.72, -0.32, 0.32, tile, brick)
  c.cone(0.75, 0, 0.3, 0.3, -0.5, 0.62, brick, 8)
  c.cone(0.75, 0, 0.33, 0, 0.62, 1.2, tile, 8)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) c.box(-0.42 + i * 0.28, -0.35 + i * 0.28, -0.5, 0.5, side < 0 ? -0.4 : 0.32, side < 0 ? -0.32 : 0.4, brickDark)
    for (let i = 0; i < 4; i++) c.window(-0.245 + i * 0.28, 0.08, side * 0.326, 0.05, 0.46)
  }
  c.box(-0.94, -0.48, -0.5, 1.5, -0.23, 0.23, brickDark)
  c.gable(-0.94, -0.48, 1.5, 0.42, -0.23, 0.23, tile, brickDark)
  for (const a of [-0.94, -0.48]) {
    for (const [half, high] of [[0.23, 1.6], [0.15, 1.76], [0.07, 1.92]]) c.box(a - 0.03, a + 0.03, 1.4, high, -half, half, brick)
  }
  for (const h of [0.62, 1.04]) {
    c.window(-0.945, h, 0, 0.07, 0.26, false)
    for (const b of [-0.235, 0.235]) c.window(-0.71, h, b, 0.07, 0.26)
  }
  c.box(-0.97, -0.45, 0.46, 0.5, -0.26, 0.26, stone)
  return c.geometry()
}

// A small mountain church of dark wood under a great shingled roof.
export function churchWood() {
  const c = new Body()
  const { wood, shingle, stone } = slot
  c.box(-0.42, 0.72, -0.5, 0.1, -0.38, 0.38, stone)
  c.box(-0.4, 0.7, 0.1, 0.46, -0.34, 0.34, wood)
  c.gable(-0.5, 0.8, 0.42, 0.78, -0.5, 0.5, shingle, wood)
  c.box(-0.86, -0.4, -0.5, 1.02, -0.22, 0.22, wood)
  // The tower leans in as it rises, and its loft hangs out over it.
  c.box(-0.92, -0.34, 1.02, 1.28, -0.28, 0.28, shingle)
  c.cone(-0.63, 0, 0.46, 0.1, 1.28, 1.62, shingle, 4)
  c.cone(-0.63, 0, 0.1, 0, 1.62, 2.1, shingle, 8)
  c.cone(0.3, 0, 0.09, 0.09, 1.1, 1.3, wood, 8)
  c.cone(0.3, 0, 0.12, 0, 1.3, 1.6, shingle, 8)
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) c.window(-0.1 + i * 0.28, 0.16, side * 0.345, 0.05, 0.2)
  c.window(-0.865, 0.2, 0, 0.08, 0.26, false)
  return c.geometry()
}

// Three gilded onions, the greatest in the middle.
export function churchEastern() {
  const c = new Body()
  const { plaster, copper, gold, stone } = slot
  c.box(-0.75, 0.75, -0.5, 0.62, -0.38, 0.38, plaster)
  c.box(-0.79, 0.79, 0.62, 0.68, -0.42, 0.42, stone)
  const slope = (a0: number, a1: number, h: number, half: number) => {
    const top: Vec3 = [(a0 + a1) / 2, h + 0.24, 0]
    const foot: Vec3[] = [[a0, h, -half], [a1, h, -half], [a1, h, half], [a0, h, half]]
    foot.forEach((p, i) => c.face([p, foot[(i + 1) % 4], top], copper, [top[0], h - 1, 0]))
  }
  slope(-0.79, 0.79, 0.68, 0.42)
  c.cone(0.08, 0, 0.24, 0.24, 0.7, 1.18, plaster, 12)
  onion(c, 0.08, 0, 0.3, 1.18, gold)
  for (const a of [-0.52, 0.6]) {
    c.cone(a, 0, 0.12, 0.12, 0.7, 1.02, plaster, 10)
    onion(c, a, 0, 0.17, 1.02, gold)
  }
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) c.window(-0.5 + i * 0.33, 0.14, side * 0.385, 0.06, 0.28)
  c.window(-0.755, 0.05, 0, 0.09, 0.32, false)
  return c.geometry()
}
