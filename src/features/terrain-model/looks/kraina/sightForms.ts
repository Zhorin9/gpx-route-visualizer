import { SECOND, type Vec3 } from '../form'
import { Body, CLOTH, slot } from './body'
import { churchBrick, churchEastern, churchTwin, churchWood } from './churchForms'

function castle() {
  const c = new Body()
  const { brick, brickDark, tile } = slot
  const wall = 0.42
  for (const b of [-0.74, 0.74]) c.box(-1, 1, -0.5, wall, b - 0.04, b + 0.04, brick)
  for (const a of [-1, 1]) c.box(a - 0.04, a + 0.04, -0.5, wall, -0.74, 0.74, brick)
  for (const b of [-0.74, 0.74]) c.teeth(-0.8, 0.8, b, b, wall, brick)
  for (const a of [-1, 1]) c.teeth(a, a, -0.56, 0.56, wall, brick)
  for (const a of [-1, 1]) {
    for (const b of [-0.74, 0.74]) {
      c.cone(a, b, 0.17, 0.16, -0.5, 0.72, brickDark)
      c.cone(a, b, 0.215, 0.215, 0.72, 0.82, brick)
      c.cone(a, b, 0.235, 0, 0.82, 1.3, tile)
    }
  }
  c.box(-0.62, 0.42, -0.5, 0.74, -0.5, -0.2, brickDark)
  c.gable(-0.62, 0.42, 0.74, 0.32, -0.5, -0.2, tile, brickDark)
  c.box(-0.62, -0.3, -0.5, 0.66, -0.2, 0.42, brickDark)
  c.box(-0.58, -0.34, 0.66, 0.76, -0.2, 0.42, tile)
  for (let i = 0; i < 6; i++) for (const b of [-0.505, -0.195]) c.window(-0.5 + i * 0.16, 0.44, b, 0.032, 0.16)
  c.box(0.36, 0.7, -0.5, 1.22, -0.52, -0.18, brick)
  for (const b of [-0.48, -0.22]) c.teeth(0.4, 0.66, b, b, 1.22, brick, 0.05)
  c.gable(0.42, 0.64, 1.22, 0.26, -0.45, -0.25, tile, brick)
  for (const h of [0.62, 0.92]) {
    for (const b of [-0.525, -0.175]) c.window(0.53, h, b, 0.035, 0.15)
    c.window(0.705, h, -0.35, 0.035, 0.15, false)
  }
  for (const b of [-0.74, 0.74]) {
    c.box(-0.17, 0.17, -0.5, 0.62, b - 0.1, b + 0.1, brickDark)
    c.gable(-0.17, 0.17, 0.62, 0.2, b - 0.1, b + 0.1, tile, brickDark)
    c.window(0, 0.02, b * 1.142, 0.08, 0.28)
  }
  return c.geometry()
}

// A round tower with one hall and a low wall.
function keep() {
  const c = new Body()
  const { stone, plaster, tile } = slot
  c.cone(-0.55, -0.2, 0.3, 0.27, -0.5, 1.05, stone)
  c.cone(-0.55, -0.2, 0.34, 0.34, 1.05, 1.17, stone)
  c.cone(-0.55, -0.2, 0.37, 0, 1.17, 1.7, tile)
  c.box(-0.35, 0.8, -0.5, 0.56, -0.42, 0.04, plaster)
  c.gable(-0.35, 0.8, 0.56, 0.36, -0.42, 0.04, tile, plaster)
  for (let i = 0; i < 4; i++) for (const b of [-0.425, 0.045]) c.window(-0.08 + i * 0.24, 0.24, b, 0.045, 0.18)
  c.box(-0.75, 0.8, -0.5, 0.24, 0.6, 0.68, stone)
  c.teeth(-0.7, 0.75, 0.64, 0.64, 0.24, stone)
  c.box(-0.79, -0.71, -0.5, 0.24, 0, 0.68, stone)
  c.box(0.72, 0.8, -0.5, 0.24, 0, 0.68, stone)
  c.window(0.05, 0, 0.685, 0.09, 0.19)
  return c.geometry()
}

function ruin() {
  const c = new Body()
  const { stone } = slot
  // Each wall crumbles in steps; the numbers are the heights left standing.
  const wall = (a0: number, b0: number, a1: number, b1: number, heights: readonly number[]) =>
    heights.forEach((h, i) => {
      if (!h) return
      const from = i / heights.length
      const to = (i + 1) / heights.length
      const a = [a0 + (a1 - a0) * from, a0 + (a1 - a0) * to]
      const b = [b0 + (b1 - b0) * from, b0 + (b1 - b0) * to]
      const [ta, tb] = a0 === a1 ? [0.05, 0] : [0, 0.05]
      c.box(a[0] - ta, a[1] + ta, -0.5, h, b[0] - tb, b[1] + tb, stone)
    })
  wall(-0.7, -0.55, 0.75, -0.55, [0.62, 0.7, 0.5, 0.56, 0.3, 0.16, 0, 0.22, 0.34])
  wall(-0.7, -0.55, -0.7, 0.55, [0.62, 0.44, 0.48, 0.2, 0.1, 0.26])
  wall(-0.7, 0.55, 0.75, 0.55, [0.3, 0.18, 0, 0, 0.12, 0.3, 0.36, 0.2])
  wall(0.75, -0.55, 0.75, 0.55, [0.34, 0.14, 0, 0.1, 0.2])
  // What is left of a square tower: two tall walls and two low ones.
  wall(-0.35, -0.2, 0.1, -0.2, [1.02, 0.9, 0.74, 0.8])
  wall(-0.35, -0.2, -0.35, 0.25, [1.02, 0.82, 0.6, 0.4])
  wall(-0.35, 0.25, 0.1, 0.25, [0.4, 0.22, 0.14])
  wall(0.1, -0.2, 0.1, 0.25, [0.8, 0.46, 0.2])
  for (const [a, b, s] of [[0.42, 0.1, 0.07], [0.5, 0.24, 0.05], [0.3, -0.36, 0.06], [-0.1, 0.72, 0.06], [0.92, 0.1, 0.05]]) c.box(a - s, a + s, -0.3, s, b - s * 0.8, b + s * 0.8, stone)
  return c.geometry()
}

function church() {
  const c = new Body()
  const { plaster, stone, slate, tile } = slot
  c.box(-0.5, 0.9, -0.5, 0.62, -0.36, 0.36, plaster)
  c.gable(-0.5, 0.9, 0.62, 0.52, -0.36, 0.36, tile, plaster)
  c.box(-0.94, -0.46, -0.5, 1.3, -0.24, 0.24, plaster)
  c.box(-0.98, -0.42, 1.3, 1.36, -0.28, 0.28, stone)
  c.cone(-0.7, 0, 0.32, 0, 1.36, 2.25, slate, 8)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) c.window(-0.24 + i * 0.32, 0.12, side * 0.365, 0.06, 0.34)
    c.window(-0.7, 0.86, side * 0.245, 0.08, 0.26)
  }
  return c.geometry()
}

function tower() {
  const c = new Body()
  const { wood, plaster, tile } = slot
  for (const a of [-0.24, 0.24]) for (const b of [-0.24, 0.24]) c.box(a - 0.04, a + 0.04, -0.4, 1.7, b - 0.04, b + 0.04, wood)
  for (const h of [0.45, 1.05]) c.box(-0.28, 0.28, h, h + 0.05, -0.28, 0.28, wood)
  c.box(-0.42, 0.42, 1.68, 1.75, -0.42, 0.42, plaster)
  c.box(-0.3, 0.3, 1.75, 2, -0.3, 0.3, wood)
  c.cone(0, 0, 0.56, 0, 2, 2.5, tile, 4)
  return c.geometry()
}

function hull(c: Body, deck: readonly Vec3[], upper: number, lower: number) {
  const inside: Vec3 = [0, 0.08, 0]
  const keel = deck.map(([a, , b]): Vec3 => [a * 0.9, -0.02, b * 0.6])
  const between = (k: number, t: number) => keel[k].map((v, q) => v + (deck[k][q] - v) * t) as Vec3
  deck.forEach((p, i) => {
    const j = (i + 1) % deck.length
    c.face([keel[i], keel[j], between(j, 0.35), between(i, 0.35)], lower, inside)
    c.face([between(i, 0.35), between(j, 0.35), deck[j], p], upper, inside)
  })
  c.face(deck, slot.wood, [0, -1, 0])
}

function sailship() {
  const c = new Body()
  hull(c, [[-1, 0.2, 0], [-0.8, 0.17, 0.15], [0.5, 0.17, 0.17], [1.05, 0.24, 0], [0.5, 0.17, -0.17], [-0.8, 0.17, -0.15]], slot.hull, slot.band)
  c.box(-0.72, -0.4, 0.17, 0.26, -0.08, 0.08, slot.hull)
  for (const [a, h] of [[-0.55, 1.15], [0, 1.35], [0.52, 1.25]]) {
    c.cone(a, 0, 0.022, 0.012, 0.15, h, slot.wood, 6)
    const k = h / 1.35
    for (const [low, high, half] of [[0.32, 0.6, 0.3], [0.64, 0.86, 0.25], [0.9, 1.08, 0.19]]) {
      const middle = (low + high) / 2
      for (const [h0, h1, d0, d1] of [[low, middle, 0, 0.06], [middle, high, 0.06, 0]]) {
        c.face([[a + 0.05 + d0, h0 * k, -half], [a + 0.05 + d0, h0 * k, half], [a + 0.05 + d1, h1 * k, half], [a + 0.05 + d1, h1 * k, -half]], slot.sail, [a - 1, 0.7, 0], CLOTH)
      }
    }
  }
  c.face([[1.04, 0.24, 0], [1.4, 0.36, 0], [0.56, 1.05, 0]], slot.sail, [0.8, 0.5, 1], CLOTH)
  return c.geometry()
}

// A small boat with a main sail and a jib; its hull is in the prop's second colour.
function boat() {
  const c = new Body()
  hull(c, [[-0.8, 0.2, 0.16], [0.3, 0.2, 0.24], [1, 0.27, 0], [0.3, 0.2, -0.24], [-0.8, 0.2, -0.16]], SECOND, slot.band)
  c.cone(0.12, 0, 0.03, 0.018, 0.15, 1.75, slot.wood, 6)
  c.face([[0.08, 0.38, 0], [-0.78, 0.38, 0.1], [0.08, 1.68, 0]], slot.sail, [0, 0.6, 1], CLOTH)
  c.face([[0.18, 0.36, 0.03], [0.92, 0.3, 0], [0.16, 1.4, 0]], slot.sail, [0.4, 0.6, 1], CLOTH)
  return c.geometry()
}

export const SIGHT_FORMS = { castle, keep, ruin, church, churchTwin, churchBrick, churchWood, churchEastern, tower, sailship, boat }
