import { Vector3, type PerspectiveCamera } from 'three'
import { clamp, clamp01 } from '../../../utils/math'
import type { FilmFrame, ModelView, Part } from '../types'
import { placeCamera, type Extent } from './camera'

export const WHOLE: Part = { x: 0, y: 0, w: 1, h: 1 }

// From close by the view is a little lower.
const NEAR_PITCH = 36
const MOST_LOWER = 20
const POP_S = 0.55
const SHRINK_AFTER_S = 1.2
const SHRINK_S = 0.8
const PHOTO_AFTER = 0.62
const NAME_AFTER = 0.85
const SAMPLES = 12
const OPENING = { w: 0.92, h: 0.8, y: 0.01 }
const EARLY_TURN = 0.25

export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const ease = (t: number) => {
  const v = clamp01(t)
  return v * v * v * (v * (6 * v - 15) + 10)
}

// Out of the ground, a little too tall, and back.
export const pop = (t: number) => {
  if (t <= 0) return 0
  const v = clamp01(t) - 1
  return Math.max(0, 1 + 2.3 * v ** 3 + 1.3 * v ** 2)
}

// How large a board or a caption is `since` seconds after the ride reached it: whole at first, then out of the ride's way.
export function grown(since: number, photo: boolean, { near, home }: Pick<FilmFrame, 'near' | 'home'>): number {
  const away = ease((since - SHRINK_AFTER_S) / SHRINK_S) * near
  return mix(pop(since / POP_S) * mix(1, photo ? PHOTO_AFTER : NAME_AFTER, away), 1, home)
}

// A place of the ride (x, y, z…), evened out over its neighbourhood: bends and zigzags don't shake the camera.
export function calmPoint(ride: Float32Array, progress: number, reach: number): Vector3 {
  const last = ride.length / 3 - 1
  const out = new Vector3()
  const p = new Vector3()
  let sum = 0
  for (let k = -SAMPLES; k <= SAMPLES; k++) {
    const at = clamp01(progress + (k / SAMPLES) * reach) * last
    const i = Math.min(last, Math.floor(at))
    const next = Math.min(last, i + 1)
    const weight = Math.exp((-k * k) / 50)
    p.fromArray(ride, i * 3).lerp(new Vector3().fromArray(ride, next * 3), at - i)
    out.addScaledVector(p, weight)
    sum += weight
  }
  return out.divideScalar(sum)
}

// The whole block, as large as the picture takes through the first moments of the turn.
export function openingView(camera: PerspectiveCamera, extent: Extent, end: ModelView, turn: number, aspect: number): Required<Pick<ModelView, 'zoom' | 'x' | 'y'>> {
  const { hx, hz, top, base } = extent
  let zoom = 1
  let middle = { x: 0, y: 0 }
  // The closer the camera, the more the near side grows, so the size is found in steps.
  for (let round = 0; round < 4; round++) {
    const box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
    for (let i = 0; i <= 4; i++) {
      placeCamera(camera, extent, { yaw: end.yaw - turn * (1 - (EARLY_TURN * i) / 4), pitch: end.pitch, zoom, progress: 0 }, aspect)
      for (const x of [-hx, hx]) {
        for (const z of [-hz, hz]) {
          for (const y of [top, base]) {
            const p = new Vector3(x, y, z).project(camera)
            box.left = Math.min(box.left, p.x / 2)
            box.right = Math.max(box.right, p.x / 2)
            box.top = Math.min(box.top, -p.y / 2)
            box.bottom = Math.max(box.bottom, -p.y / 2)
          }
        }
      }
    }
    middle = { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 }
    zoom *= Math.min(OPENING.w / (box.right - box.left), OPENING.h / (box.bottom - box.top))
  }
  return { zoom, x: -middle.x, y: OPENING.y - middle.y }
}

const PAST = 0.4

// Where the shadow ends: with its own frame while the block is seen whole, off the picture up close.
export const shadowEnds = ({ x, y, w, h }: Part, near: number): Part => ({ x: mix(x, -PAST, near), y: mix(y, -PAST, near), w: mix(w, 1 + 2 * PAST, near), h: mix(h, 1 + 2 * PAST, near) })

// Where the camera of a film stands; `part` is where the model's own frame lies in the picture.
export function filmView(camera: PerspectiveCamera, extent: Extent, end: ModelView, frame: FilmFrame, opening: ReturnType<typeof openingView>, ride: Float32Array, aspect: number, part: Part): ModelView {
  const { near, closer, focus, progress } = frame
  const low = clamp(NEAR_PITCH, end.pitch - MOST_LOWER, end.pitch)
  const view = {
    yaw: end.yaw - frame.turned,
    pitch: mix(end.pitch, low, near),
    zoom: Math.exp(mix(mix(Math.log(end.zoom), Math.log(opening.zoom), frame.opening), Math.log(closer), near)),
    x: mix(end.x ?? 0, opening.x, frame.opening),
    y: mix(end.y ?? 0, opening.y, frame.opening),
    progress,
  }
  if (near <= 0) return view
  placeCamera(camera, extent, { ...view, x: 0, y: 0 }, aspect)
  const p = calmPoint(ride, progress, frame.calm).project(camera)
  const to = { x: (focus.x - part.x) / part.w, y: (focus.y - part.y) / part.h }
  return { ...view, x: mix(view.x, to.x - (p.x / 2 + 0.5), near), y: mix(view.y, to.y - (0.5 - p.y / 2), near) }
}
