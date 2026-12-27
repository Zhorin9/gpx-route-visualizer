import { memoOne } from '../../../utils/memo'

// One cell of low ground all around closes the outlines at the edge.
const padded = memoOne((data: ArrayLike<number>, cols: number, rows: number): Float32Array => {
  const w = cols + 2
  const out = new Float32Array(w * (rows + 2)).fill(-Infinity)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) out[(y + 1) * w + x + 1] = data[y * cols + x]
  return out
})

// Tracing empties it again, so one buffer serves every level.
let edges = new Int32Array(0)

// Outlines of the ground above `level`, as closed rings of x, y pairs in cells. High ground lies on the same side of
// every ring, so holes wind the other way. Each point depends on its own cells only: a larger area gives the same line.
export function contourRings(data: ArrayLike<number>, cols: number, rows: number, level: number): Float32Array[] {
  const ground = padded(data, cols, rows)
  const w = cols + 2
  const h = rows + 2
  if (edges.length < w * h * 2) edges = new Int32Array(w * h * 2).fill(-1)
  const next = edges
  const starts: number[] = []
  // An edge starts at a cell corner and runs right (even) or down (odd).
  const across = (x: number, y: number) => (y * w + x) * 2
  const down = (x: number, y: number) => (y * w + x) * 2 + 1

  for (let y = 0; y < h - 1; y++) {
    const row = y * w
    let a = ground[row]
    let d = ground[row + w]
    for (let x = 0; x < w - 1; x++) {
      const b = ground[row + x + 1]
      const c = ground[row + w + x + 1]
      const kind = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0)
      if (kind !== 0 && kind !== 15) {
        const top = across(x, y)
        const bottom = across(x, y + 1)
        const left = down(x, y)
        const right = down(x + 1, y)
        const joined = (a + b + c + d) / 4 > level
        switch (kind) {
          case 1: next[left] = bottom; break
          case 2: next[bottom] = right; break
          case 3: next[left] = right; break
          case 4: next[right] = top; break
          case 6: next[bottom] = top; break
          case 7: next[left] = top; break
          case 8: next[top] = left; break
          case 9: next[top] = bottom; break
          case 11: next[top] = right; break
          case 12: next[right] = left; break
          case 13: next[right] = bottom; break
          case 14: next[bottom] = left; break
          case 5:
            next[left] = joined ? top : bottom
            next[right] = joined ? bottom : top
            break
          case 10:
            next[top] = joined ? right : left
            next[bottom] = joined ? left : right
            break
        }
        for (const edge of [top, left]) if (next[edge] >= 0) starts.push(edge)
      }
      a = b
      d = c
    }
  }

  const rings: Float32Array[] = []
  const share = (from: number, to: number) => (Number.isFinite(from) && Number.isFinite(to) ? (level - from) / (to - from) : 0.5)
  const points: number[] = []
  for (const start of starts) {
    if (next[start] < 0) continue
    points.length = 0
    let edge = start
    while (next[edge] >= 0) {
      const x = (edge >> 1) % w
      const y = Math.floor((edge >> 1) / w)
      if (edge & 1) points.push(x - 1, y - 1 + share(ground[edge >> 1], ground[(edge >> 1) + w]))
      else points.push(x - 1 + share(ground[edge >> 1], ground[(edge >> 1) + 1]), y - 1)
      const following = next[edge]
      next[edge] = -1
      edge = following
    }
    rings.push(Float32Array.from(points))
  }
  return rings
}

export function ringArea(ring: ArrayLike<number>): number {
  let sum = 0
  const n = ring.length
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n
    sum += ring[i] * ring[j + 1] - ring[j] * ring[i + 1]
  }
  return sum / 2
}

export function ringLength(ring: ArrayLike<number>): number {
  let sum = 0
  const n = ring.length
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n
    sum += Math.hypot(ring[j] - ring[i], ring[j + 1] - ring[i + 1])
  }
  return sum
}
