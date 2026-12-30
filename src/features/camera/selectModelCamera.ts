import { filmLook, filmModel } from '../../store/sceneryData'
import type { AppState } from '../../store/types'
import { memoOne } from '../../utils/memo'
import { selectRideDuration } from '../animation/model/timeline'
import type { AnimationSettings } from '../animation/types'
import type { CameraSettings } from './model/camera'
import { usualTurn, type ModelCamera } from './model/modelCamera'

const cameraOf = memoOne((camera: CameraSettings, clips: AnimationSettings['clips'], total: number, carousel: boolean, turn: number): ModelCamera => ({
  mode: carousel ? 'static' : camera.mode,
  ride: clips.route,
  total,
  approach: camera.approach,
  turn,
  open: Math.min(clips.header.start, clips.stats.start) >= clips.route.start,
}))

export const selectUsualTurn = (s: AppState): number => usualTurn(filmLook(s))

// The film's camera when a model carries the route; null when the flat route does.
export const selectModelCamera = (s: AppState): ModelCamera | null => (filmModel(s) ? modelCameraOf(s) : null)

export const modelCameraOf = (s: AppState): ModelCamera => cameraOf(s.camera, s.animation.clips, selectRideDuration(s), s.slides.length > 1, s.camera.modelTurn ?? selectUsualTurn(s))
