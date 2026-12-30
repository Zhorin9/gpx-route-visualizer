import { onPrintedMap, type TerrainSettings } from '../../../core/model/terrainModel'
import { clamp01 } from '../../../utils/math'
import type { TrackClip } from '../../animation/types'
import type { CameraId } from './camera'

// The camera of a film about the 3D model of the land. Every mode ends with the view of the picture itself.
export interface ModelCamera {
  // Panorama turns the whole block.
  mode: CameraId
  // The route's bar on the timeline, and the length of the whole animation without stops.
  ride: TrackClip
  total: number
  // Share of the ride it takes to come down to its start.
  approach: number
  // Degrees the view turns by over the film.
  turn: number
  // Nothing but the block at first: it may fill the picture.
  open: boolean
}

const TURN = 56
// Turned further, the title printed on the map would start on its side.
const MAP_TURN = 20
export const usualTurn = (look: TerrainSettings['look'] | null) => (look && onPrintedMap(look) ? MAP_TURN : TURN)
export const DEFAULT_MODEL_ZOOM = 2.7
// Going back up takes a little longer than coming down.
const AWAY = 10 / 9
// The last frame of a film falls a little before its end.
const LAST_S = 0.15
const SLOWS_AT = 0.7
const EVEN = 0.85

const ease = (t: number) => {
  const v = clamp01(t)
  return v * v * v * (v * (6 * v - 15) + 10)
}

// Seconds: coming down to the start, then going back to the last view.
export function modelCameraTimes({ ride, total, approach }: ModelCamera): { down: [number, number]; away: [number, number] } {
  const from = Math.max(0, ride.start - approach * ride.duration)
  const home = Math.max(LAST_S, Math.min(ride.start + ride.duration + approach * ride.duration * AWAY, total - LAST_S))
  return { down: [from, from + approach * ride.duration], away: [Math.max(0, home - approach * ride.duration * AWAY), home] }
}

export interface ModelMoment {
  near: number
  home: number
  opening: number
  turned: number
  // The last view stands from here on.
  done: boolean
}

const share = (t: number, [from, to]: [number, number]) => (to > from ? (t - from) / (to - from) : t >= to ? 1 : 0)

// Even at first, slowing down to a stop.
const turnLeft = (t: number) => (t < SLOWS_AT ? 1 - t / EVEN : (1 - SLOWS_AT / EVEN) * (1 - (t - SLOWS_AT) / (1 - SLOWS_AT)) ** 2)

export function modelMoment(camera: ModelCamera, t: number): ModelMoment {
  const { mode, ride, turn, open } = camera
  const { down, away } = modelCameraTimes(camera)
  const home = ease(share(t, away))
  const follows = mode === 'follow' || mode === 'flyover'
  return {
    near: follows ? (mode === 'follow' ? 1 : ease(share(t, down))) * (1 - home) : 0,
    home,
    opening: open && mode === 'flyover' ? (1 - ease(share(t, [ride.start, ride.start + ride.duration]))) * (1 - home) : 0,
    turned: mode === 'static' ? 0 : turn * turnLeft(clamp01(t / away[1])),
    done: t >= away[1],
  }
}

export interface CameraPhase {
  id: 'down' | 'ride' | 'away' | 'turn'
  start: number
  end: number
}

export function modelCameraPhases(camera: ModelCamera): CameraPhase[] {
  const { down, away } = modelCameraTimes(camera)
  if (camera.mode === 'static') return []
  if (camera.mode === 'panorama') return [{ id: 'turn', start: 0, end: away[1] }]
  const rides = camera.mode === 'follow' ? 0 : Math.min(down[1], away[0])
  return [
    ...(camera.mode === 'flyover' ? [{ id: 'down', start: down[0], end: rides } as const] : []),
    { id: 'ride', start: rides, end: away[0] },
    { id: 'away', start: away[0], end: away[1] },
  ]
}
