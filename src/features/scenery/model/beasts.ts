import { clamp, seededRandom } from '../../../utils/math'
import { soften, type SceneryData } from '../../../core/model/sceneryBands'

export const MAX_BEASTS = 8
// Two hills are two beasts only when the road drops at least this much between them.
const VALLEY_M = 25
const CONTOUR = 49

export interface Hill {
  heights: number[]
  // Where it lies along the route, 0-1.
  from: number
  to: number
}

function valleys(z: number[], drop: number): number[] {
  const out: number[] = []
  let climbing: boolean | null = null
  let hi = 0
  let lo = 0
  z.forEach((ele, i) => {
    if (ele > z[hi]) hi = i
    if (ele < z[lo]) lo = i
    if (climbing !== false && ele < z[hi] - drop) {
      climbing = false
      lo = i
    } else if (climbing !== true && ele > z[lo] + drop) {
      if (climbing === false) out.push(lo)
      climbing = true
      hi = i
    }
  })
  return out
}

// One hill per climb, cut at the valleys. Past the limit only deeper valleys count.
export function hillsOf(whole: number[], max = MAX_BEASTS): Hill[] {
  const smooth = soften(whole, 5)
  let drop = VALLEY_M
  let cuts = valleys(smooth, drop)
  while (cuts.length >= max) cuts = valleys(smooth, (drop *= 1.25))
  const last = whole.length - 1
  const ends = [0, ...cuts, last]
  return ends.slice(1).map((to, i) => ({ heights: whole.slice(ends[i], to + 1), from: ends[i] / last, to: to / last }))
}

export interface Face {
  x: number
  y: number
  r: number
  eyes: number
  // Where they all look, each axis -1 to 1.
  look: [number, number]
  sleepy: boolean
  smile: boolean
}

interface Point {
  x: number
  y: number
}

export interface Beast {
  // Its back, left to right.
  contour: Point[]
  face: Face | null
}

export interface BeastArea {
  w: number
  // The farthest beast's peak, and the nearest one's.
  top: number
  foot: number
  // Nothing of a face goes under this line.
  bottom: number
  unit: number
  seed: number
}

const PLACES = [0.5, 0.22, 0.78, 0.38, 0.66, 0.16, 0.84, 0.5]

// The first in the list stands farthest. Tall ones stand at the back so the small ones aren't hidden.
export function placeBeasts(data: Pick<SceneryData, 'bands' | 'whole' | 'span' | 'single'>, { w, top, foot, bottom, unit, seed }: BeastArea): Beast[] {
  const random = seededRandom(seed + 77)
  const hills: Hill[] = data.single ? hillsOf(data.whole) : data.bands.map((heights) => ({ heights, from: 0, to: 1 }))
  const peakOf = (h: Hill) => Math.max(...h.heights)
  const standing = hills.map((hill, i) => ({ hill, i })).sort((a, b) => peakOf(b.hill) - peakOf(a.hill))
  const count = standing.length
  const u = unit / 1080
  const beasts = standing.map(({ hill, i }, d): Beast => {
    const width = data.single ? clamp((hill.to - hill.from) * w * 2, 330 * u, w * 1.04) : w * 0.66
    const middle = data.single ? ((hill.from + hill.to) / 2) * w : PLACES[i % PLACES.length] * w
    const left = clamp(middle - width / 2, -40 * u, w + 40 * u - width)
    const peakY = count > 1 ? top + ((foot - top) * d) / (count - 1) : (top + foot) / 2
    const peak = peakOf(hill)
    const rise = (foot - top) * 0.75
    const contour = Array.from({ length: CONTOUR }, (_, k) => {
      const t = k / (CONTOUR - 1)
      const ele = hill.heights[Math.round(t * (hill.heights.length - 1))]
      // Rounded shoulders, so a slice of a road reads as a body.
      const shoulder = 1 - Math.sqrt(1 - (2 * t - 1) ** 2)
      return { x: left + t * width, y: peakY + ((peak - ele) / data.span) * rise + shoulder * 150 * u }
    })
    return { contour, face: null }
  })
  beasts.forEach((beast, d) => {
    beast.face = faceOf(beast.contour, beasts.slice(d + 1), { w, bottom, u }, random, d === count - 1)
  })
  return beasts
}

export function backAt(contour: Point[], x: number): number {
  const first = contour[0]
  const last = contour[contour.length - 1]
  if (x < first.x || x > last.x) return Infinity
  const at = ((x - first.x) / (last.x - first.x)) * (contour.length - 1)
  const i = Math.min(Math.floor(at), contour.length - 2)
  return contour[i].y + (contour[i + 1].y - contour[i].y) * (at - i)
}

// Where most of the body shows; smaller, then fewer eyes when there is little room, none when there is too little.
function faceOf(contour: Point[], ahead: Beast[], { w, bottom, u }: { w: number; bottom: number; u: number }, random: () => number, nearest: boolean): Face | null {
  const eyes = [2, 1, 3, 2][Math.floor(random() * 4)]
  const size = (eyes === 1 ? 58 : eyes === 3 ? 34 : 44) * u * (0.9 + random() * 0.25)
  const look: Face['look'] = [random() * 1.4 - 0.7, random() * 1.4 - 0.7]
  const sleepy = random() < 0.2 && !nearest
  const smiles = nearest || random() < 0.6
  const peak = contour.reduce((a, b) => (b.y < a.y ? b : a))
  const leftEdge = Math.max(contour[0].x, 0) + 14 * u
  const rightEdge = Math.min(contour[contour.length - 1].x, w) - 14 * u
  const front = (x: number) => Math.min(bottom, ...ahead.map((b) => backAt(b.contour, x)))

  const tries: [number, number][] = [
    [eyes, size],
    [eyes, size * 0.72],
    [1, size * 0.8],
    [1, 24 * u],
  ]
  for (const [n, r] of tries) {
    const half = n * r
    let best: { x: number; y: number; room: number; score: number } | null = null
    for (const { x } of contour) {
      if (x - half < leftEdge || x + half > rightEdge) continue
      const across = [-half, -half / 2, 0, half / 2, half].map((dx) => x + dx)
      const lowest = Math.max(...across.map((ax) => backAt(contour, ax)))
      const y = lowest * 0.6 + backAt(contour, x) * 0.4 + r + 30 * u
      // What stands in front has fur of its own above its back.
      const room = Math.min(...across.map(front)) - (y + r) - 40 * u
      const score = Math.min(room, 120 * u) - Math.abs(x - peak.x) * 0.25
      if (room >= 0 && (!best || score > best.score)) best = { x, y, room, score }
    }
    if (best) return { x: best.x, y: best.y, r, eyes: n, look, sleepy, smile: smiles && best.room >= 100 * u }
  }
  return null
}
