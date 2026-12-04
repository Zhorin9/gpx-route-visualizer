import i18n from '../../i18n'
import type { LonLat } from './countries'

// First-level regions (województwa, Länder, Illes Balears…) as OpenStreetMap has them, fetched from Nominatim
// the first time a route needs one and kept in this browser: every sticker, day and route reuses them.
export interface StoredRegion {
  // ISO 3166-2 code when OSM has one (PL-12, ES-IB), else the OSM object (R224459).
  code: string
  name: string
  // Outer rings only, simplified; holes are not drawn on a sticker.
  rings: LonLat[][]
  box: [number, number, number, number]
}

// Visvalingam with one fixed threshold for every region, so two neighbours simplified apart keep the same
// shared border (most of it point for point) and can be merged into one outline.
const MIN_AREA = 4e-6
// Islets smaller than this (degrees², about 0.2 km²) are dropped: hundreds of rocks would only weigh down a region.
const MIN_RING_AREA = 2e-5
// Coordinates kept to about a metre.
const DECIMALS = 1e5

const STORAGE_KEY = 'tripcard.regions.v1'
// Kept regions; the least recently used fall out first.
const MAX_STORED = 40
const NOMINATIM = 'https://nominatim.openstreetmap.org/reverse'
// Nominatim's usage policy: at most one request a second.
const SPACING_MS = 1100

function triangle(ring: LonLat[], a: number, b: number, c: number): number {
  const k = Math.cos((ring[b][1] * Math.PI) / 180)
  return Math.abs((ring[a][0] - ring[c][0]) * k * (ring[b][1] - ring[a][1]) - (ring[a][0] - ring[b][0]) * k * (ring[c][1] - ring[a][1])) / 2
}

// Removes, smallest first, every point whose triangle with its neighbours is under `minArea`; ends stay.
export function simplifyRing(ring: LonLat[], minArea = MIN_AREA): LonLat[] {
  const n = ring.length
  if (n <= 4) return ring
  const prev = Int32Array.from({ length: n }, (_, i) => i - 1)
  const next = Int32Array.from({ length: n }, (_, i) => i + 1)
  const area = new Float64Array(n)
  const alive = new Uint8Array(n).fill(1)
  area[0] = area[n - 1] = Infinity
  for (let i = 1; i < n - 1; i++) area[i] = triangle(ring, i - 1, i, i + 1)

  // A binary heap of [area, point] entries; an entry whose area is no longer the point's is stale and skipped.
  const heap: [number, number][] = []
  const swap = (i: number, j: number) => ([heap[i], heap[j]] = [heap[j], heap[i]])
  const push = (p: number) => {
    heap.push([area[p], p])
    for (let i = heap.length - 1; i > 0; ) {
      const up = (i - 1) >> 1
      if (heap[i][0] >= heap[up][0]) break
      swap(i, up)
      i = up
    }
  }
  const pop = (): [number, number] => {
    const top = heap[0]
    const last = heap.pop()!
    if (heap.length) {
      heap[0] = last
      for (let i = 0; ; ) {
        const l = 2 * i + 1
        const r = l + 1
        let m = i
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r
        if (m === i) break
        swap(i, m)
        i = m
      }
    }
    return top
  }
  for (let i = 1; i < n - 1; i++) push(i)

  let left = n
  while (heap.length && left > 4) {
    const [key, p] = pop()
    if (!alive[p] || key !== area[p]) continue
    if (area[p] >= minArea) break
    alive[p] = 0
    left--
    const a = prev[p]
    const b = next[p]
    next[a] = b
    prev[b] = a
    // An area never falls below the one just removed, so the order stays monotonic.
    if (a > 0) {
      area[a] = Math.max(area[p], triangle(ring, prev[a], a, b))
      push(a)
    }
    if (b < n - 1) {
      area[b] = Math.max(area[p], triangle(ring, a, b, next[b]))
      push(b)
    }
  }
  return ring.filter((_, i) => alive[i])
}

export function ringArea(ring: LonLat[]): number {
  let sum = 0
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1])
  return Math.abs(sum) / 2
}

function boxOf(rings: LonLat[][]): StoredRegion['box'] {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const ring of rings) {
    for (const [x, y] of ring) {
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
    }
  }
  return [minX, minY, maxX, maxY]
}

export const inBox = ([x, y]: LonLat, [minX, minY, maxX, maxY]: StoredRegion['box']) => x >= minX && x <= maxX && y >= minY && y <= maxY

export interface NominatimReverse {
  error?: string
  osm_type?: string
  osm_id?: number
  name?: string
  addresstype?: string
  address?: Record<string, string>
  geojson?: { type: string; coordinates: unknown }
}

const round = (v: number) => Math.round(v * DECIMALS) / DECIMALS

// Nominatim's answer → a stored region; null when the point is in no region (open sea, or a country
// without first-level regions, where the answer is the country itself).
export function regionFromNominatim(answer: NominatimReverse): StoredRegion | null {
  const g = answer.geojson
  if (answer.error || !g || answer.addresstype === 'country') return null
  if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') return null
  const polygons = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as number[][][][]
  const rings = polygons
    .map((polygon) => simplifyRing(polygon[0].map(([x, y]) => [round(x), round(y)] as LonLat)))
    .filter((ring) => ring.length >= 4 && ringArea(ring) >= MIN_RING_AREA)
  if (!rings.length) return null
  const code = answer.address?.['ISO3166-2-lvl4'] ?? `${(answer.osm_type ?? '?')[0].toUpperCase()}${answer.osm_id ?? ''}`
  return { code, name: answer.name || answer.address?.state || code, rings, box: boxOf(rings) }
}

// ---- kept regions ----

let kept: StoredRegion[] | null = null

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function keptRegions(): StoredRegion[] {
  if (!kept) {
    try {
      kept = JSON.parse(storage()?.getItem(STORAGE_KEY) ?? '[]') as StoredRegion[]
    } catch {
      kept = []
    }
  }
  return kept
}

export function keepRegion(region: StoredRegion): void {
  const others = keptRegions().filter((r) => r.code !== region.code)
  kept = [region, ...others].slice(0, MAX_STORED)
  save()
}

// A region a route used goes to the front, so the ones in use are the last to fall out.
export function touchRegions(codes: string[]): void {
  const all = keptRegions()
  const used = all.filter((r) => codes.includes(r.code))
  if (!used.length || all.slice(0, used.length).every((r) => codes.includes(r.code))) return
  kept = [...used, ...all.filter((r) => !codes.includes(r.code))]
  save()
}

function save() {
  // A full storage only costs the next session a fetch.
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(kept))
  } catch {
    /* quota */
  }
}

export function forgetKeptRegions(): void {
  kept = []
  storage()?.removeItem(STORAGE_KEY)
}

// ---- fetching ----

let lastRequest = 0
let queue: Promise<unknown> = Promise.resolve()

// One request at a time, a second apart, as Nominatim asks.
function spaced<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastRequest + SPACING_MS - Date.now()
    if (wait > 0) await new Promise((r) => setTimeout(r, wait))
    lastRequest = Date.now()
    return task()
  })
  queue = run.catch(() => undefined)
  return run
}

export type FetchRegion = (at: LonLat) => Promise<StoredRegion | null>

// The first-level region a point lies in, straight from Nominatim.
export const fetchRegionAt: FetchRegion = ([lon, lat]) =>
  spaced(async () => {
    const language = i18n.language?.slice(0, 2) || 'en'
    const url = `${NOMINATIM}?lat=${lat}&lon=${lon}&zoom=5&format=jsonv2&polygon_geojson=1&addressdetails=1&accept-language=${language}`
    const response = await fetch(url)
    if (!response.ok) throw new Error(`nominatim ${response.status}`)
    return regionFromNominatim((await response.json()) as NominatimReverse)
  })
