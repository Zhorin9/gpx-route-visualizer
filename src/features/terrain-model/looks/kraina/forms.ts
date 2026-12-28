import { mix } from '../../data/noise'
import { FIRST, Form, GLASS, SECOND, TRUNK, type Vec3 } from '../form'

const DARK = 0.78
const LIGHT = 1.12

function stem(form: Form, h: number) {
  return form.turned([[0.14, -0.3, 0], [0.11, h, 0]], 5, TRUNK, DARK, LIGHT)
}

function fir() {
  const form = stem(new Form(), 0.8)
  for (const [r, a, b] of [[0.86, 0.35, 1.7], [0.66, 1.05, 2.3], [0.44, 1.75, 2.95]]) {
    form.turned([[r * 0.5, a * 1.02, -1.2], [r, a, 0.35], [r * 0.42, mix(a, b, 0.62), 0.55], [0, b, 1]], 8, FIRST, DARK, LIGHT)
  }
  return form.geometry()
}

function leafy() {
  const h = 2
  const at = (t: number) => 0.45 + h * t
  return stem(new Form(), 0.8)
    .turned([[0.3, at(0), -1.8], [0.78, at(0.2), -0.55], [0.88, at(0.45), 0.05], [0.66, at(0.75), 0.8], [0.3, at(0.95), 2.2], [0, at(1), 9]], 9, FIRST, DARK, LIGHT)
    .geometry()
}

const SIDES: [from: [number, number], to: [number, number], out: [number, number], panes: number][] = [
  [[-1, 1], [1, 1], [0, 1], 3],
  [[1, 1], [1, -1], [1, 0], 2],
  [[1, -1], [-1, -1], [0, -1], 3],
  [[-1, -1], [-1, 1], [-1, 0], 2],
]

// Walls in the first colour, a steep roof and a chimney.
function house(top: number) {
  const form = new Form()
  const depth = 0.78
  const at = (i: number, j: number, y: number): Vec3 => [i, y, j * depth]
  let pane = 0
  for (const [[i, j], [e, f], [mx, mz], panes] of SIDES) {
    const n: Vec3 = [mx, 0, mz]
    form.quad(at(i, j, -1.6), at(e, f, -1.6), at(e, f, top), at(i, j, top), n, FIRST)
    for (let y = 0.42; y + 0.3 < top + 0.05; y += 0.62) {
      for (let k = 0; k < panes; k++) {
        const middle = (k + 0.5) / panes
        const half = 0.24 / panes
        const p = (g: number, up: number) => at(mix(i, e, g) * (mx ? 1.02 : 1), mix(j, f, g) * (mz ? 1.02 : 1), up)
        pane++
        form.quad(p(middle - half, y), p(middle + half, y), p(middle + half, y + 0.32), p(middle - half, y + 0.32), n, GLASS, 1, pane)
      }
    }
  }
  const rise = depth * 1.25
  const ridge = top + rise
  const eave = top - rise * 0.2
  const slant = Math.hypot(rise, depth)
  for (const k of [-1, 1]) {
    const n: Vec3 = [0, depth / slant, (k * rise) / slant]
    form.quad(at(-1.14, 1.2 * k, eave), at(1.14, 1.2 * k, eave), at(1.14, 0, ridge), at(-1.14, 0, ridge), n, SECOND, k > 0 ? 1 : 0.93)
    form.triangle(at(k, -1, top), at(k, 1, top), at(k, 0, ridge), [k, 0, 0], FIRST)
  }
  const chimney = (i: number, j: number, y: number) => at(0.45 + i * 0.13, 0.42 + j * 0.16, y)
  const lid = ridge + 0.12
  for (const [[i, j], [e, f], [mx, mz]] of SIDES) form.quad(chimney(i, j, top), chimney(e, f, top), chimney(e, f, lid), chimney(i, j, lid), [mx, 0, mz], FIRST, 0.8)
  form.quad(chimney(-1, -1, lid), chimney(1, -1, lid), chimney(1, 1, lid), chimney(-1, 1, lid), [0, 1, 0], TRUNK)
  return form.geometry()
}

export const FORMS = { fir, leafy, house: () => house(1.17), tallHouse: () => house(1.75) }
