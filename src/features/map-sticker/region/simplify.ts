import type { LonLat } from '../countries'

// One fixed threshold for every region: two neighbours simplified apart then keep the same shared border,
// which is what lets them merge into one outline.
const MIN_AREA = 4e-6

function triangle(ring: LonLat[], a: number, b: number, c: number): number {
  const k = Math.cos((ring[b][1] * Math.PI) / 180)
  return Math.abs((ring[a][0] - ring[c][0]) * k * (ring[b][1] - ring[a][1]) - (ring[a][0] - ring[b][0]) * k * (ring[c][1] - ring[a][1])) / 2
}

class MinHeap {
  private items: [number, number][] = []

  get size() {
    return this.items.length
  }

  push(key: number, value: number) {
    const items = this.items
    items.push([key, value])
    for (let i = items.length - 1; i > 0; ) {
      const up = (i - 1) >> 1
      if (items[i][0] >= items[up][0]) break
      ;[items[i], items[up]] = [items[up], items[i]]
      i = up
    }
  }

  pop(): [number, number] {
    const items = this.items
    const top = items[0]
    const last = items.pop()!
    if (items.length) {
      items[0] = last
      for (let i = 0; ; ) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < items.length && items[l][0] < items[m][0]) m = l
        if (r < items.length && items[r][0] < items[m][0]) m = r
        if (m === i) break
        ;[items[i], items[m]] = [items[m], items[i]]
        i = m
      }
    }
    return top
  }
}

// Visvalingam–Whyatt.
export function simplifyRing(ring: LonLat[], minArea = MIN_AREA): LonLat[] {
  const n = ring.length
  if (n <= 4) return ring
  const prev = Int32Array.from({ length: n }, (_, i) => i - 1)
  const next = Int32Array.from({ length: n }, (_, i) => i + 1)
  const alive = new Uint8Array(n).fill(1)
  const area = new Float64Array(n)
  area[0] = area[n - 1] = Infinity
  const heap = new MinHeap()
  for (let i = 1; i < n - 1; i++) {
    area[i] = triangle(ring, i - 1, i, i + 1)
    heap.push(area[i], i)
  }

  let left = n
  while (heap.size && left > 4) {
    const [key, p] = heap.pop()
    if (!alive[p] || key !== area[p]) continue
    if (area[p] >= minArea) break
    alive[p] = 0
    left--
    const a = prev[p]
    const b = next[p]
    next[a] = b
    prev[b] = a
    for (const [q, before, after] of [[a, prev[a], b], [b, a, next[b]]]) {
      if (q <= 0 || q >= n - 1) continue
      area[q] = Math.max(area[p], triangle(ring, before, q, after))
      heap.push(area[q], q)
    }
  }
  return ring.filter((_, i) => alive[i])
}
