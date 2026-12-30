import { PerspectiveCamera, Vector3 } from 'three'
import { clamp } from '../../../utils/math'
import type { ModelView, Part } from '../types'

export const FOV = 24
export const MIN_PITCH = 20
export const MAX_PITCH = 85
export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 5
// The part of the picture the block may fill.
const FILL = 0.92

export interface Extent {
  hx: number
  hz: number
  top: number
  base: number
  // Of land that stands on a flat sheet: its highest places.
  peaks?: readonly Place[]
}

type Place = readonly [x: number, y: number, z: number]

// What has to fit in the picture.
export const edgesOf = ({ hx, hz, top, base, peaks = [] }: Extent): Place[] => [...[-hx, hx].flatMap((x) => [-hz, hz].flatMap((z) => [top, base].map((y): Place => [x, y, z]))), ...peaks]

export const cleanView = (v: ModelView): ModelView => ({
  yaw: v.yaw,
  pitch: clamp(v.pitch, MIN_PITCH, MAX_PITCH),
  zoom: clamp(v.zoom, MIN_ZOOM, MAX_ZOOM),
  x: v.x ?? 0,
  y: v.y ?? 0,
  progress: clamp(v.progress, 0, 1),
})

// How far the camera stands for the whole block to fit, whichever way it is turned; so it never moves closer or away while turning.
export function fitDistance(extent: Extent, pitch: number, aspect: number): number {
  const p = (pitch * Math.PI) / 180
  const tan = Math.tan((FOV * Math.PI) / 360) * FILL
  const middle = (extent.top + extent.base) / 2
  const edges = edgesOf(extent)
  let dist = 0
  for (let a = 0; a < 360; a += 3) {
    const [sin, cos] = [Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180)]
    for (const [x, height, z] of edges) {
      const y = height - middle
      const side = Math.abs(x * cos - z * sin)
      const towards = (x * sin + z * cos) * Math.cos(p) + y * Math.sin(p)
      const up = Math.abs(y * Math.cos(p) - (x * sin + z * cos) * Math.sin(p))
      dist = Math.max(dist, towards + side / (tan * aspect), towards + up / tan)
    }
  }
  return dist
}

// `part`: the model's own frame is only this part of the picture, and what it sees goes on around it.
export function placeCamera(camera: PerspectiveCamera, extent: Extent, view: ModelView, aspect: number, part?: Part) {
  const dist = fitDistance(extent, view.pitch, aspect) / view.zoom
  const yaw = (view.yaw * Math.PI) / 180
  const pitch = (view.pitch * Math.PI) / 180
  const target = new Vector3(0, (extent.top + extent.base) / 2, 0)
  camera.fov = FOV
  camera.aspect = aspect
  camera.near = Math.max(0.05, dist - 2.2)
  camera.far = dist + 70
  camera.position.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)).multiplyScalar(dist).add(target)
  camera.lookAt(target)
  camera.updateProjectionMatrix()
  // Slides the finished picture; turning the camera instead would bend the block.
  camera.projectionMatrix.elements[8] = -2 * (view.x ?? 0)
  camera.projectionMatrix.elements[9] = 2 * (view.y ?? 0)
  if (part) {
    const m = camera.projectionMatrix.elements
    m[0] *= part.w
    m[5] *= part.h
    m[8] = m[8] * part.w - (2 * part.x + part.w - 1)
    m[9] = m[9] * part.h - (1 - 2 * part.y - part.h)
  }
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.updateMatrixWorld()
}
