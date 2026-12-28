import { mercatorX, mercatorY, type MercatorFit } from '../../../utils/gpx'
import { clamp01, seededRandom } from '../../../utils/math'
import type { Pt } from '../../../utils/pen'
import type { SketchExtras } from './extras'
import { SCENE_PAD } from './area'
import { clipLine, inside, joinLines, rounded, type Rect } from './lines'
import type { LonLat } from './tiles'

export interface Peak {
  at: Pt
  // Height of the drawn mountain.
  size: number
  seed: number
}

export interface Tree {
  at: Pt
  variant: number
  size: number
  // Which of the two it is in a mixed forest.
  leafy: boolean
}

// In the route's frame pixels, before the view transform; worked out once for a route.
export interface SketchScene {
  // What was scattered over; the washes reach no further.
  area: Rect
  // Back to front.
  peaks: Peak[]
  trees: Tree[]
  wood: Pt[][][]
  lakes: { rings: Pt[][]; shores: Pt[][] }[]
  // The sea's outline in full detail, drawn in place of the plain sketch's rough one.
  sea: { water: Pt[][]; shores: Pt[][] }
  streams: Pt[][]
  summits: { name: string; at: Pt; ele: number }[]
  tint: (Rect & { cols: number; rows: number; alpha: Uint8ClampedArray }) | null
}

export const TREE_VARIANTS = 6

// Which cells of a grid lie inside the polygons: a scanline per row, far cheaper than testing each cell.
export function rasterise(polygons: Pt[][][], area: Rect, cell: number) {
  const cols = Math.ceil((area.x1 - area.x0) / cell)
  const rows = Math.ceil((area.y1 - area.y0) / cell)
  const mask = new Uint8Array(cols * rows)
  for (const rings of polygons) {
    const hits = new Map<number, number[]>()
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const [ax, ay] = ring[i]
        const [bx, by] = ring[(i + 1) % ring.length]
        if (ay === by) continue
        const from = Math.max(0, Math.ceil((Math.min(ay, by) - area.y0) / cell - 0.5))
        const to = Math.min(rows - 1, Math.ceil((Math.max(ay, by) - area.y0) / cell - 0.5) - 1)
        for (let row = from; row <= to; row++) {
          const y = area.y0 + (row + 0.5) * cell
          const x = ax + ((y - ay) / (by - ay)) * (bx - ax)
          const list = hits.get(row)
          if (list) list.push(x)
          else hits.set(row, [x])
        }
      }
    }
    for (const [row, xs] of hits) {
      xs.sort((a, b) => a - b)
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const from = Math.max(0, Math.ceil((xs[i] - area.x0) / cell - 0.5))
        const to = Math.min(cols - 1, Math.floor((xs[i + 1] - area.x0) / cell - 0.5))
        for (let col = from; col <= to; col++) mask[row * cols + col] = 1
      }
    }
  }
  return { mask, cols, rows, at: ([x, y]: Pt) => inside([x, y], area) && mask[Math.min(rows - 1, Math.floor((y - area.y0) / cell)) * cols + Math.min(cols - 1, Math.floor((x - area.x0) / cell))] === 1 }
}

const gap = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1])

function areaOf(ring: Pt[]) {
  let a = 0
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
  return Math.abs(a / 2)
}

export const lengthOf = (pts: Pt[]) => pts.reduce((sum, p, i) => (i ? sum + gap(p, pts[i - 1]) : 0), 0)

const meanWidth = (ring: Pt[]) => (2 * areaOf(ring)) / (lengthOf([...ring, ring[0]]) || 1)

// Every `step`-th point: tiles carry far more than a drawn line shows.
function thinned(pts: Pt[], step: number): Pt[] {
  const out = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) if (gap(pts[i], out[out.length - 1]) >= step) out.push(pts[i])
  out.push(pts[pts.length - 1])
  return out
}

const MAX_PEAKS = 140
const MAX_TREES = 5000

// Half the forest broadleaved, in patches: the higher half of a smooth seeded field. It draws no numbers from
// the scatter's own, so the trees stand where they would without it.
function markGroves(trees: Tree[], patch: number, seed: number) {
  const corner = (i: number, j: number) => seededRandom(seed + Math.imul(i, 73856093) + Math.imul(j, 19349663))()
  const ease = (t: number) => t * t * (3 - 2 * t)
  const field = trees.map(({ at: [x, y] }) => {
    const [i, j] = [Math.floor(x / patch), Math.floor(y / patch)]
    const [u, v] = [ease(x / patch - i), ease(y / patch - j)]
    const top = corner(i, j) * (1 - u) + corner(i + 1, j) * u
    const bottom = corner(i, j + 1) * (1 - u) + corner(i + 1, j + 1) * u
    return top * (1 - v) + bottom * v
  })
  const middle = [...field].sort((a, b) => a - b)[Math.floor(field.length / 2)]
  trees.forEach((t, i) => (t.leafy = field[i] >= middle))
}

// Whether a point lies closer to the line than `clear`. The line's points go by cell, so only those around are measured.
export function nearLine(line: Pt[], clear: number): (p: Pt) => boolean {
  const near = new Map<string, Pt[]>()
  for (let i = 0; i < line.length; i++) {
    const [ax, ay] = line[i]
    const [bx, by] = line[Math.min(line.length - 1, i + 1)]
    const steps = Math.max(1, Math.ceil((Math.hypot(bx - ax, by - ay) * 4) / clear))
    for (let j = 0; j < steps; j++) {
      const p: Pt = [ax + ((bx - ax) * j) / steps, ay + ((by - ay) * j) / steps]
      const key = `${Math.floor(p[0] / clear)},${Math.floor(p[1] / clear)}`
      const list = near.get(key)
      if (list) list.push(p)
      else near.set(key, [p])
    }
  }
  return ([x, y]: Pt) => {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) if (near.get(`${Math.floor(x / clear) + i},${Math.floor(y / clear) + j}`)?.some((p) => gap(p, [x, y]) < clear)) return true
    return false
  }
}

export function sketchScene(extras: SketchExtras, fit: MercatorFit, route: Pt[], short: number, seed: number): SketchScene {
  const px = (x: number, y: number): Pt => [(x - fit.x0) * fit.scale, (y - fit.y0) * fit.scale]
  const project = ([lon, lat]: LonLat): Pt => px(mercatorX(lon), mercatorY(lat))
  const [s, w, n, e] = extras.bbox
  const [x0, y1] = project([w, s])
  const [x1, y0] = project([e, n])
  // A little past the area asked for: a carousel or a moved route shows more than it.
  const pad = Math.max(x1 - x0, y1 - y0) * SCENE_PAD
  const area = { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad }

  // The highest first, each keeping the others at arm's length.
  const tops = extras.tops.map((t) => ({ ...t, at: px(t.x, t.y) })).filter((t) => inside(t.at, area))
  const chosen: typeof tops = []
  for (const t of tops) {
    if (chosen.length >= MAX_PEAKS) break
    if (chosen.every((c) => gap(c.at, t.at) >= short * 0.075)) chosen.push(t)
  }
  const high = chosen[0]?.ele ?? 0
  const low = chosen.reduce((m, t) => Math.min(m, t.ele), high)
  const peaks = chosen
    .map((t, i): Peak => {
      const rank = high > low ? (t.ele - low) / (high - low) : 0.5
      // Gentle hills stay small however they rank among themselves.
      const steep = 0.6 + 0.4 * clamp01(t.relief / 500)
      return { at: t.at, size: short * (0.04 + 0.055 * rank) * steep, seed: seed + i * 17 }
    })
    .sort((a, b) => a.at[1] - b.at[1] || a.at[0] - b.at[0])

  // Tiles carry far more points than a drawn map shows, and clearings too small to see.
  const step = short * 0.005
  const rings = (all: LonLat[][]) => all.map((r) => r.map(project)).filter((r) => areaOf(r) >= step * step * 4 && r.some((p) => inside(p, area))).map((r) => thinned(r, step))
  const shoreLines = (all: LonLat[][]) => all.flatMap((sh) => clipLine(sh.map(project), area)).map((sh) => thinned(sh, step))
  const wood = extras.wood.map(rings).filter((r) => r.length)
  const lakes = extras.lakes.map((l) => ({ rings: rings(l.rings), shores: shoreLines(l.shores) }))
    // A river drawn as a narrow strip would be two ink lines on top of each other; its course is drawn anyway.
    .filter((l) => l.rings.length && meanWidth(l.rings[0]) >= short * 0.007)
  const sea = { water: extras.sea.flatMap((l) => rings(l.rings)), shores: shoreLines(extras.sea.flatMap((l) => l.shores)) }

  const streams = joinLines(extras.streams.map((l) => l.map(project)), short * 0.002)
    .filter((l) => lengthOf(l) >= short * 0.09)
    .flatMap((l) => clipLine(l, area))
    .map((l) => rounded(thinned(l, short * 0.008), 2))

  const cell = short * 0.004
  const inWood = rasterise(wood, area, cell)
  const inLake = rasterise([...lakes.map((l) => l.rings), sea.water], area, cell)
  const spacing = Math.max(short * 0.022, Math.sqrt(((area.x1 - area.x0) * (area.y1 - area.y0)) / (MAX_TREES * 1.6)))
  const onRoute = nearLine(route, short * 0.024)
  const random = seededRandom(seed + 31)
  const trees: Tree[] = []
  for (let y = area.y0 + spacing / 2; y < area.y1; y += spacing) {
    for (let x = area.x0 + spacing / 2; x < area.x1; x += spacing) {
      const at: Pt = [x + (random() - 0.5) * spacing * 0.75, y + (random() - 0.5) * spacing * 0.75]
      const variant = Math.floor(random() * TREE_VARIANTS)
      const size = short * (0.016 + random() * 0.01)
      if (random() > 0.74 || !inWood.at(at) || inLake.at(at) || onRoute(at)) continue
      trees.push({ at, variant, size, leafy: false })
    }
  }
  markGroves(trees, short * 0.09, seed)
  const clearOfPeaks = trees.filter((t) => !peaks.some((p) => Math.abs(t.at[0] - p.at[0]) < p.size * 0.75 && t.at[1] - p.at[1] > -p.size * 0.75 && t.at[1] - p.at[1] < p.size * 0.6))

  const summits = extras.summits
    .map((p) => ({ name: p.name, ele: p.ele, at: project(p.at) }))
    .filter((p) => inside(p.at, area))
    .sort((a, b) => b.ele - a.ele || a.name.localeCompare(b.name))

  const tint = extras.tint
  const corner = tint && { a: px(tint.x0, tint.y0), b: px(tint.x1, tint.y1) }
  return {
    area,
    peaks,
    trees: clearOfPeaks,
    wood,
    lakes,
    sea,
    streams,
    summits,
    tint: tint && corner ? { x0: corner.a[0], y0: corner.a[1], x1: corner.b[0], y1: corner.b[1], cols: tint.cols, rows: tint.rows, alpha: tint.alpha } : null,
  }
}
