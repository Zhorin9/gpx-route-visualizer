import { Vector3, type PerspectiveCamera } from 'three'
import { hash, mix, smooth } from '../data/noise'

export interface Cloud {
  x: number
  y: number
  z: number
  // Half its width.
  r: number
  // Over 0 stretched along x by this much more.
  long: number
  // 0–1, its shape.
  seed: number
}

// `amount`: 0 none of it, 1 all.
export interface StandingCloud extends Cloud {
  amount: number
}

interface Spot {
  x: number
  y: number
}
interface Rect extends Spot {
  w: number
  h: number
}

// What a view leaves to the clouds, in parts of the picture.
export interface OpenSky {
  camera: PerspectiveCamera
  // x, y of the ride, one after another.
  ride: ArrayLike<number>
  sights: readonly Spot[]
  // Kept for the texts.
  clear?: Rect
  // Where the picture is cut off.
  frame?: Rect
}

// How tall a cloud is for its width.
export const FLAT = 0.5
export const MOST_CLOUDS = 24
const STEP = 0.25
const USUAL = 7
const ROOMY = 1.12
const APART = 1.1
const WHOLE_FROM = 0.55

// Places in the air over a block, always the same ones; the larger come first.
export function cloudPlaces({ hx, hz, top }: { hx: number; hz: number; top: number }): Cloud[] {
  const out: (Cloud & { rank: number })[] = []
  const [nx, nz] = [Math.floor(hx / STEP), Math.floor(hz / STEP)]
  for (let j = -nz; j <= nz; j++) {
    for (let i = -nx; i <= nx; i++) {
      const h = (k: number) => hash(i + 50, j + 50, 10 + k)
      const r = mix(0.13, 0.27, h(1) ** 1.6)
      out.push({ x: (i + (h(2) - 0.5) * 0.9) * STEP, z: (j + (h(3) - 0.5) * 0.9) * STEP, y: top + 0.11 + 0.04 * h(4), r, long: mix(-0.1, 0.45, h(7)), seed: h(5), rank: r + 0.1 * h(6) })
    }
  }
  return out.sort((a, b) => b.rank - a.rank)
}

// How far the nearest thing it must not cover is from its middle, 1 being its own edge.
function roomFor(c: Cloud, { camera, ride, sights, clear, frame }: OpenSky, lean: number): number {
  const eye = new Vector3(c.x, c.y, c.z).applyMatrix4(camera.matrixWorldInverse)
  // Right before the lens it would fill the picture.
  const open = smooth(c.r * 1.2, c.r * 3, -eye.z)
  if (open <= 0) return 0
  const p = eye.applyMatrix4(camera.projectionMatrix)
  const [x, y] = [p.x / 2 + 0.5, 0.5 - p.y / 2]
  const far = camera.position.distanceTo(new Vector3(c.x, c.y, c.z))
  const m = camera.projectionMatrix.elements
  const rx = (c.r * (1 + 0.75 * Math.abs(c.long)) * m[0]) / far / 2
  const ry = ((c.r * (1 + 0.25 * Math.abs(c.long)) * m[5]) / far / 2) * (0.92 * lean + 0.5 * FLAT * Math.sqrt(1 - lean * lean))
  let near = 4
  const keepOff = (a: number, b: number) => {
    const [u, v] = [(a - x) / rx, (b - y) / ry]
    near = Math.min(near, u * u + v * v)
  }
  for (let i = 0; i + 1 < ride.length; i += 2) keepOff(ride[i], ride[i + 1])
  for (const s of sights) keepOff(s.x, s.y)
  if (clear) keepOff(Math.min(clear.x + clear.w, Math.max(clear.x, x)), Math.min(clear.y + clear.h, Math.max(clear.y, y)))
  let least = Math.sqrt(near)
  if (frame) least = Math.min(least, Math.max(0, Math.min((x - frame.x) / rx, (frame.x + frame.w - x) / rx, (y - frame.y) / ry, (frame.y + frame.h - y) / ry)))
  return least * open
}

export interface Stay {
  amount: number
  size: number
}

// Which clouds a view has: one shrinks on its way before the ride, a sight or the texts, and then isn't there; the later ones of the list take only what room is left.
export function staysOf(places: readonly Cloud[], sky: OpenSky): Stay[] {
  const lean = -sky.camera.getWorldDirection(new Vector3()).y
  let sum = 0
  const taken: { c: Cloud; amount: number }[] = []
  return places.map((c) => {
    if (sum >= USUAL) return { amount: 0, size: 1 }
    const size = Math.min(1, roomFor(c, sky, lean) / ROOMY)
    let amount = smooth(0.5, 0.72, size) * smooth(0, 1, USUAL - sum)
    if (amount) for (const o of taken) amount *= 1 - o.amount * (1 - smooth(0.75 * APART, APART, Math.hypot(c.x - o.c.x, c.z - o.c.z) / (c.r + o.c.r)))
    if (amount) taken.push({ c, amount })
    sum += amount
    // Half a cloud looks like a scrap.
    return { amount: amount < WHOLE_FROM ? 0 : 1, size: Math.max(0.5, size) }
  })
}

// Seconds of a film before and after a moment that have a say in it, and how often they are looked at.
const REACH_S = 0.7
const EVERY_S = 0.1

// The stays evened out over the moments around, so that no cloud comes or goes at once however fast the camera flies.
// Told by the time alone, so every frame comes out the same whenever it is drawn; at `end` they are those of the last view.
export function calmStays(time: number, end: number, at: (time: number) => Stay[]): Stay[] {
  const calm = smooth(0, REACH_S, end - time)
  if (!calm) return at(time)
  const out: Stay[] = []
  let all = 0
  const add = (stays: Stay[], weight: number) =>
    stays.forEach(({ amount, size }, i) => {
      out[i] ??= { amount: 0, size: 0 }
      out[i].amount += amount * weight
      out[i].size += amount * size * weight
    })
  // Moments of the film's own clock: a step between two of them comes in little by little.
  const first = Math.ceil((time - REACH_S) / EVERY_S)
  const last = Math.floor((time + REACH_S) / EVERY_S)
  const weights = Array.from({ length: last - first + 1 }, (_, k) => 1 - Math.abs((first + k) * EVERY_S - time) / REACH_S)
  for (const w of weights) all += w
  weights.forEach((w, k) => add(at(Math.min(end, Math.max(0, (first + k) * EVERY_S))), (w / all) * calm))
  if (calm < 1) add(at(time), 1 - calm)
  return out.map(({ amount, size }) => ({ amount, size: amount ? size / amount : 1 }))
}

const WIND = 0.012
const FARTHEST = STEP

// How far the clouds still have to go when a film of `whole` seconds has this many left; they come to rest with the camera.
// The longer the film, the weaker the wind: at its start they would hang beside the block otherwise.
export const windLeft = (left: number, whole: number) => (left > 0 ? (Math.min(WIND, FARTHEST / whole) * left * left) / (left + 1.2) : 0)

export const standing = (places: readonly Cloud[], stays: readonly Stay[]): StandingCloud[] =>
  places.flatMap((c, i) => (stays[i].amount > 0.02 ? [{ ...c, r: c.r * stays[i].size, amount: stays[i].amount }] : [])).slice(0, MOST_CLOUDS)
