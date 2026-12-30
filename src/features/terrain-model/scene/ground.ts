import { BufferAttribute, BufferGeometry, PlaneGeometry } from 'three'
import { sample, type Land } from '../data/land'
import type { Folded, Look } from '../looks/look'

// The top of the block: a net of `cols` dots along its longer side.
export function groundGeometry({ block, heights }: Land, cols: number, metre: number): BufferGeometry {
  const nx = Math.round(cols * block.hx)
  const nz = Math.round(cols * block.hz)
  const y = new Float32Array(nx * nz)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) y[j * nx + i] = sample(heights, i / (nx - 1), j / (nz - 1)) * metre
  const position = new Float32Array(nx * nz * 3)
  const normal = new Float32Array(nx * nz * 3)
  const stepX = (2 * block.hx) / (nx - 1)
  const stepZ = (2 * block.hz) / (nz - 1)
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const at = j * nx + i
      const [l, r, u, d] = [Math.max(0, i - 1), Math.min(nx - 1, i + 1), Math.max(0, j - 1), Math.min(nz - 1, j + 1)]
      const gx = (y[j * nx + r] - y[j * nx + l]) / ((r - l) * stepX)
      const gz = (y[d * nx + i] - y[u * nx + i]) / ((d - u) * stepZ)
      const len = Math.hypot(gx, 1, gz)
      position.set([-block.hx + i * stepX, y[at], -block.hz + j * stepZ], at * 3)
      normal.set([-gx / len, 1 / len, -gz / len], at * 3)
    }
  }
  const index = new Uint32Array((nx - 1) * (nz - 1) * 6)
  let k = 0
  for (let j = 0; j + 1 < nz; j++) {
    for (let i = 0; i + 1 < nx; i++) {
      const a = j * nx + i
      index.set([a, a + nx, a + 1, a + 1, a + nx, a + nx + 1], k)
      k += 6
    }
  }
  return geometry({ position, normal, low: new Float32Array(nx * nz) }, index)
}

// The four plain walls. Where `low` is 1 the point hangs at the walls' lower edge, under the height it holds.
export function wallGeometry({ block: { hx, hz }, heights }: Land, cols: number, metre: number): BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const low: number[] = []
  const index: number[] = []
  const sides = [[-hx, hz, hx, hz, 0, 1], [hx, hz, hx, -hz, 1, 0], [hx, -hz, -hx, -hz, 0, -1], [-hx, -hz, -hx, hz, -1, 0]]
  for (const [ax, az, bx, bz, nx, nz] of sides) {
    // The same dots as the top has along this edge, or light would show through between them.
    const n = Math.round(cols * (nz ? hx : hz)) - 1
    for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n
      const z = az + ((bz - az) * i) / n
      const top = sample(heights, x / hx / 2 + 0.5, z / hz / 2 + 0.5) * metre
      const a = position.length / 3
      position.push(x, top, z, x, top, z)
      normal.push(nx, 0, nz, nx, 0, nz)
      low.push(0, 1)
      if (i) index.push(a - 2, a - 1, a, a, a - 1, a + 1)
    }
  }
  return geometry({ position: Float32Array.from(position), normal: Float32Array.from(normal), low: Float32Array.from(low) }, Uint32Array.from(index))
}

// Each face on its own, flat and with sharp edges.
export function foldedGeometry({ corners, sheets }: Folded, metre: number): BufferGeometry {
  const count = corners.length / 3
  const position = new Float32Array(count * 3)
  const normal = new Float32Array(count * 3)
  const edge = new Float32Array(count * 3)
  const sheet = new Float32Array(count * 4)
  for (let f = 0; f < count / 3; f++) {
    const p = [0, 1, 2].map((k) => {
      const at = (f * 3 + k) * 3
      return [corners[at], corners[at + 2] * metre, corners[at + 1]]
    })
    const [u, v] = [1, 2].map((k) => p[k].map((c, i) => c - p[0][i]))
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    const len = Math.hypot(...n) * Math.sign(n[1] || 1)
    const flat = Math.abs(n[1])
    for (let k = 0; k < 3; k++) {
      const [a, b] = [p[(k + 1) % 3], p[(k + 2) % 3]]
      position.set(p[k], (f * 3 + k) * 3)
      normal.set(n.map((c) => c / len), (f * 3 + k) * 3)
      edge[(f * 3 + k) * 3 + k] = flat / Math.hypot(a[0] - b[0], a[2] - b[2])
      sheet.set(sheets.subarray(f * 4, f * 4 + 4), (f * 3 + k) * 4)
    }
  }
  const out = geometry({ position, normal, low: new Float32Array(count) }, Uint32Array.from({ length: count }, (_, i) => i))
  return out.setAttribute('edge', new BufferAttribute(edge, 3)).setAttribute('sheet', new BufferAttribute(sheet, 4))
}

// The walls of folded land: even sheets, each a little wider than the one above.
export function ledgeGeometry({ block: { hx, hz } }: Land, { corners }: Folded, { out, ends }: NonNullable<Look['ledges']>, metre: number): BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const low: number[] = []
  const quad = (points: readonly (readonly [number, number, number, number])[], n: readonly number[]) => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [x, y, z, down] = points[k]
      position.push(x, y, z)
      normal.push(...n)
      low.push(down)
    }
  }
  const rim = (side: (x: number, z: number) => boolean, along: 0 | 1) => {
    const seen = new Map<number, number>()
    for (let i = 0; i < corners.length; i += 3) if (side(corners[i], corners[i + 1])) seen.set(corners[i + along], corners[i + 2] * metre)
    return [...seen].sort((a, b) => a[0] - b[0])
  }
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-5
  for (const s of [-1, 1]) {
    for (const along of [0, 1] as const) {
      const [half, across] = along ? [hz, hx] : [hx, hz]
      const points = rim((x, z) => near(along ? x : z, s * across), along)
      const n = along ? [s, 0, 0] : [0, 0, s]
      const at = (t: number, wide: number) => (along ? [s * (hx + wide), (t / half) * (hz + wide)] : [(t / half) * (hx + wide), s * (hz + wide)])
      for (let i = 1; i < points.length; i++) {
        const [[t0, y0], [t1, y1]] = [points[i - 1], points[i]]
        ends.forEach((end, k) => {
          const [[ax, az], [bx, bz]] = [at(t0, k * out), at(t1, k * out)]
          const from = k ? ends[k - 1] : 0
          quad([[ax, k ? 0 : y0, az, from], [bx, k ? 0 : y1, bz, from], [bx, 0, bz, end], [ax, 0, az, end]], n)
          if (!k) return
          const [[cx, cz], [dx, dz]] = [at(t0, (k - 1) * out), at(t1, (k - 1) * out)]
          quad([[cx, 0, cz, from], [dx, 0, dz, from], [bx, 0, bz, from], [ax, 0, az, from]], [0, 1, 0])
        })
      }
    }
  }
  return geometry({ position: Float32Array.from(position), normal: Float32Array.from(normal), low: Float32Array.from(low) }, Uint32Array.from({ length: low.length }, (_, i) => i))
}

const SQUARES = 8

// The highest place of each large square of the land that rises at all: x, metres, z.
export function peaksOf({ heights: { cols, rows, data }, block: { hx, hz } }: Pick<Land, 'heights' | 'block'>): [number, number, number][] {
  const best = new Int32Array(SQUARES * SQUARES).fill(-1)
  for (let k = 0; k < data.length; k++) {
    if (data[k] <= 0) continue
    const square = Math.floor((Math.floor(k / cols) / rows) * SQUARES) * SQUARES + Math.floor(((k % cols) / cols) * SQUARES)
    if (best[square] < 0 || data[k] > data[best[square]]) best[square] = k
  }
  return Array.from(best.filter((k) => k >= 0), (k) => [((2 * (k % cols)) / (cols - 1) - 1) * hx, data[k], ((2 * Math.floor(k / cols)) / (rows - 1) - 1) * hz])
}

export const floorGeometry = () => new PlaneGeometry(140, 140).rotateX(-Math.PI / 2).setAttribute('low', new BufferAttribute(new Float32Array(4).fill(1), 1))

function geometry(parts: { position: Float32Array; normal: Float32Array; low: Float32Array }, index: Uint32Array): BufferGeometry {
  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(parts.position, 3))
  out.setAttribute('normal', new BufferAttribute(parts.normal, 3))
  out.setAttribute('low', new BufferAttribute(parts.low, 1))
  out.setIndex(new BufferAttribute(index, 1))
  return out
}
