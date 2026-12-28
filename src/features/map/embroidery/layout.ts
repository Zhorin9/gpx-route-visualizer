import type { Threads } from '../../../core/model/embroidery'
import { seededRandom } from '../../../utils/math'
import type { Pt } from '../../../utils/pen'
import type { RouteTransform } from '../../../types'
import { inside, type Rect } from '../sketch/lines'
import { lengthOf, nearLine, rasterise, type SketchScene } from '../sketch/scatter'

export type Thread = Exclude<keyof Threads, 'trees'> | 'tree'

export interface Stitch {
  a: Pt
  b: Pt
  w: number
  thread: Thread
  // Which of the thread's colours, and how the light falls on it.
  shade: number
  tone: number
}

// What is sewn as one thing: a tree or a mountain is left out whole where the hoop would cut it.
export interface Motif {
  at: Pt
  reach: number
  stitches: Stitch[]
}

type Turn = Pick<RouteTransform, 'scaleX' | 'scaleY' | 'rotation'>

// Everything in card pixels from the route's origin: stitches keep their size however the route is scaled, and
// moving it carries them along without sewing anything anew.
export interface LayoutInput {
  scene: SketchScene
  rivers: Pt[][]
  route: Pt[]
  turn: Turn
  // What the card can show, in the same pixels.
  area: Rect
  // Half of the route's own width.
  routeHalf: number
  seed: number
}

const CELL = 2.5
const ROW = 5.2
const SATIN = 26
const TREE_X = 34
const TREE_Y = 33
// Water larger than this, in square pixels, is sewn in loose rows of waves; satin over a whole sea would be a slab.
const OPEN_WATER = 45_000

export const turned = ({ scaleX, scaleY, rotation }: Turn) => {
  const cos = Math.cos((rotation * Math.PI) / 180)
  const sin = Math.sin((rotation * Math.PI) / 180)
  return ([x, y]: Pt): Pt => [x * scaleX * cos - y * scaleY * sin, x * scaleX * sin + y * scaleY * cos]
}

const cellSeed = (seed: number, i: number, j: number) => (seed + Math.imul(i, 73856093) + Math.imul(j, 19349663)) | 0
const between = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

// Stitches of one length along a line, with bare cloth between them.
export function walk(line: Pt[], length: number, gap: number, sew: (a: Pt, b: Pt, i: number) => void) {
  let down = true
  let left = length
  let from = line[0]
  let count = 0
  for (let i = 0; i + 1 < line.length; i++) {
    let p = line[i]
    const q = line[i + 1]
    let d = Math.hypot(q[0] - p[0], q[1] - p[1])
    while (d >= left && d > 0) {
      p = between(p, q, left / d)
      if (down) sew(from, p, count++)
      if (gap) down = !down
      from = p
      left = down ? length : gap
      d = Math.hypot(q[0] - p[0], q[1] - p[1])
    }
    left -= d
  }
}

const around = (a: Pt, b: Pt, stitch: Omit<Stitch, 'a' | 'b'>): Motif => ({ at: between(a, b, 0.5), reach: Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, stitches: [{ a, b, ...stitch }] })

function runningStitch(lines: Pt[][], area: Rect, look: { length: number; gap: number; w: number; thread: Thread }, out: Motif[]) {
  for (const line of lines)
    walk(line, look.length, look.gap, (a, b, i) => {
      if (inside(a, area)) out.push(around(a, b, { w: look.w, thread: look.thread, shade: 0, tone: i }))
    })
}

// Marks the cells of every piece of water too large for satin.
function openWater(mask: Uint8Array, cols: number, rows: number): Uint8Array {
  const open = new Uint8Array(mask.length)
  const seen = new Uint8Array(mask.length)
  const limit = OPEN_WATER / CELL ** 2
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue
    const piece = [start]
    seen[start] = 1
    for (let k = 0; k < piece.length; k++) {
      const i = piece[k]
      const col = i % cols
      for (const next of [col > 0 ? i - 1 : -1, col < cols - 1 ? i + 1 : -1, i - cols, i + cols]) {
        if (next < 0 || next >= cols * rows || seen[next] || !mask[next]) continue
        seen[next] = 1
        piece.push(next)
      }
    }
    if (piece.length > limit) for (const i of piece) open[i] = 1
  }
  return open
}

function sewWater(water: Pt[][][], shores: Pt[][], area: Rect, seed: number, out: Motif[]) {
  const { mask, cols, rows, at } = rasterise(water, area, CELL)
  const open = openWater(mask, cols, rows)
  const kind = (x: number, y: number) => {
    const i = Math.floor((y - area.y0) / CELL) * cols + Math.floor((x - area.x0) / CELL)
    return x < area.x0 || x >= area.x1 || !mask[i] ? 0 : open[i] ? 2 : 1
  }
  for (let row = Math.ceil(area.y0 / ROW); row * ROW < area.y1; row++) {
    const y = row * ROW
    let start: number | null = null
    for (let x = area.x0; x <= area.x1 + 2; x += 2) {
      const satin = kind(x, y) === 1
      if (satin && start == null) start = x
      if (satin || start == null) continue
      for (let a = start; a < x; a += SATIN) {
        const random = seededRandom(cellSeed(seed, Math.round(a), row))
        out.push(around([a - 1, y + random() - 0.5], [Math.min(x, a + SATIN + 2) + 1, y + random() - 0.5], { w: 6.4, thread: 'lake', shade: Math.floor(random() * 2), tone: Math.floor(random() * 4) }))
      }
      start = null
    }
  }
  const [long, step, rise] = [19, 36, 15]
  for (let row = Math.ceil(area.y0 / rise); row * rise < area.y1; row++)
    for (let i = Math.floor(area.x0 / step); i * step < area.x1; i++) {
      const random = seededRandom(cellSeed(seed + 7, i, row))
      const x = (i + (row & 1) / 2) * step + (random() - 0.5) * 5
      const y = row * rise + (random() - 0.5) * 3
      if ([x, x + long / 2, x + long].every((u) => kind(u, y) === 2)) out.push(around([x, y], [x + long, y], { w: 4.4, thread: 'lake', shade: Math.floor(random() * 2), tone: Math.floor(random() * 4) }))
    }
  // Only open water has a shore of its own: satin is its own edge.
  for (const shore of shores)
    walk(shore, 11, 1.5, (a, b, i) => {
      const nearOpen = inside(a, area) && [-6, 0, 6].some((dx) => [-6, 0, 6].some((dy) => kind(a[0] + dx, Math.min(area.y1 - CELL, Math.max(area.y0, a[1] + dy))) === 2))
      if (nearOpen) out.push(around(a, b, { w: 5, thread: 'lake', shade: 0, tone: i }))
    })
  return at
}

const PEAK_GAP = { x: 118, y: 92 }

function sewPeaks(peaks: SketchScene['peaks'], place: (p: Pt) => Pt, nearRoute: (p: Pt) => boolean, area: Rect): { motif: Motif; size: number }[] {
  const chosen: { base: Pt; size: number }[] = []
  // The highest first, whatever part of them the card shows, so none comes or goes as the route is moved.
  for (const peak of [...peaks].sort((a, b) => b.size - a.size || a.seed - b.seed)) {
    const [x, y] = place(peak.at)
    const size = Math.min(74, Math.max(38, peak.size * 0.74))
    const base: Pt = [x, y + size * 0.5]
    if (chosen.some((c) => Math.abs(c.base[0] - base[0]) < PEAK_GAP.x && Math.abs(c.base[1] - base[1]) < PEAK_GAP.y)) continue
    const [tip, left, right]: Pt[] = [[x, base[1] - size * 1.15], [x - size * 0.72, base[1]], [x + size * 0.72, base[1]]]
    const outline = [0, 0.25, 0.5, 0.75, 1].flatMap((t) => [between(left, tip, t), between(tip, right, t), between(left, right, t)])
    if (outline.some(nearRoute)) continue
    chosen.push({ base, size })
  }
  return chosen
    .filter(({ base }) => inside(base, area))
    .map(({ base: [x, y], size }) => {
      const [tip, left, right]: Pt[] = [[x, y - size * 1.15], [x - size * 0.72, y], [x + size * 0.72, y]]
      const stitches: Stitch[] = []
      let n = 0
      const sew = (a: Pt, b: Pt, w: number, thread: Thread, shade = 0) => stitches.push({ a, b, w, thread, shade, tone: n++ })
      for (let t = 0.08; t < 1; t += 7 / size) sew(between(tip, [x + size * 0.12, y], t), between(tip, right, t), 5.4, t < 0.3 ? 'snow' : 'shaded', t < 0.3 ? 1 : t < 0.65 ? 0 : 1)
      for (let t = 0.1; t < 1; t += 7 / size) sew(between(tip, left, t), between(tip, [x + size * 0.1, y], t), 5.4, t < 0.36 ? 'snow' : 'sunny', t < 0.36 ? 0 : t < 0.7 ? 0 : 1)
      for (const side of [[left, tip], [tip, right]]) {
        const pieces = Math.max(3, Math.round(lengthOf(side) / 12))
        for (let i = 0; i < pieces; i++) sew(between(side[0], side[1], i / pieces), between(side[0], side[1], (i + 1) / pieces), 5.6, 'outline')
      }
      return { motif: { at: [x, y - size * 0.5], reach: size * 0.95, stitches }, size }
    })
}

function tree([x, y]: Pt, size: number, shade: number, tone: number): Motif {
  const stitches: Stitch[] = [{ a: [x, y + 7], b: [x, y - 1], w: 3.6, thread: 'trunk', shade: 0, tone }]
  for (let i = 0; i < 3; i++) {
    const at = y - i * 7.5 * size
    const half = (10 - i * 2.6) * size
    for (const side of [-1, 1]) stitches.push({ a: [x + side * half, at + 4], b: [x, at - 6 * size], w: 4.6, thread: 'tree', shade, tone: tone + i + side + 1 })
  }
  return { at: [x, y - 8], reach: 20, stitches }
}

// Bottom to top of the pile: streams, water, then mountains and trees from the back to the front.
export function embroideryLayout({ scene, rivers, route, turn, area, routeHalf, seed }: LayoutInput): Motif[] {
  const place = turned(turn)
  const all = (lines: Pt[][]) => lines.map((l) => l.map(place))
  const out: Motif[] = []
  runningStitch(all(scene.streams).filter((l) => lengthOf(l) > 110), area, { length: 13, gap: 8, w: 4, thread: 'stream' }, out)
  runningStitch(all(rivers), area, { length: 16, gap: 7, w: 5.4, thread: 'stream' }, out)

  const water = [...scene.lakes.map((l) => all(l.rings)), all(scene.sea.water)]
  const inWater = sewWater(water, all([...scene.sea.shores, ...scene.lakes.flatMap((l) => l.shores)]), area, seed, out)

  const line = route.map(place)
  const peaks = sewPeaks(scene.peaks, place, nearLine(line, routeHalf + 9), area)
  const standing = peaks.map((p) => p.motif)

  const inWood = rasterise(scene.wood.map(all), area, CELL)
  const crowded = nearLine(line, routeHalf + 17)
  for (let j = Math.ceil(area.y0 / TREE_Y); j * TREE_Y < area.y1; j++)
    for (let i = Math.ceil(area.x0 / TREE_X); i * TREE_X < area.x1; i++) {
      const random = seededRandom(cellSeed(seed + 31, i, j))
      const at: Pt = [i * TREE_X + (j & 1) * (TREE_X / 2) + (random() - 0.5) * 15, j * TREE_Y + (random() - 0.5) * 12]
      const [size, shade, tone, bare] = [0.85 + random() * 0.4, Math.floor(random() * 60), Math.floor(random() * 4), random() > 0.95]
      if (bare || !inWood.at(at) || inWater(at) || inWater([at[0], at[1] - 14]) || crowded([at[0], at[1] - 8])) continue
      if (peaks.some(({ motif, size: s }) => Math.abs(at[0] - motif.at[0]) < s * 0.95 && Math.abs(at[1] - motif.at[1]) < s * 0.95)) continue
      standing.push(tree(at, size, shade, tone))
    }
  return [...out, ...standing.sort((a, b) => a.at[1] + a.reach - b.at[1] - b.reach || a.at[0] - b.at[0])]
}
