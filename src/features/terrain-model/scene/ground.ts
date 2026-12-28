import { BufferAttribute, BufferGeometry, PlaneGeometry } from 'three'
import { sample, type Land } from '../data/land'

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
  return geometry({ position, normal }, index)
}

// The four plain walls. `depth` tells how far under the grass each point lies.
export function wallGeometry({ block: { hx, hz }, heights }: Land, cols: number, metre: number, base: number): BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const depth: number[] = []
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
      position.push(x, top, z, x, base, z)
      normal.push(nx, 0, nz, nx, 0, nz)
      depth.push(0, top - base)
      if (i) index.push(a - 2, a - 1, a, a, a - 1, a + 1)
    }
  }
  const out = geometry({ position: Float32Array.from(position), normal: Float32Array.from(normal) }, Uint32Array.from(index))
  out.setAttribute('depth', new BufferAttribute(Float32Array.from(depth), 1))
  return out
}

export const floorGeometry = () => new PlaneGeometry(140, 140).rotateX(-Math.PI / 2)

function geometry(parts: { position: Float32Array; normal: Float32Array }, index: Uint32Array): BufferGeometry {
  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(parts.position, 3))
  out.setAttribute('normal', new BufferAttribute(parts.normal, 3))
  out.setIndex(new BufferAttribute(index, 1))
  return out
}
