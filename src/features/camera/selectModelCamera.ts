import { filmModel } from '../../store/sceneryData'
import type { AppState } from '../../store/types'
import { memoOne } from '../../utils/memo'
import { selectRideDuration } from '../animation/model/timeline'
import type { AnimationSettings } from '../animation/types'
import type { CameraSettings } from './model/camera'
import { DEFAULT_MODEL_TURN, type ModelCamera } from './model/modelCamera'

const cameraOf = memoOne((camera: CameraSettings, clips: AnimationSettings['clips'], total: number, carousel: boolean): ModelCamera => ({
  mode: carousel ? 'static' : camera.mode,
  ride: clips.route,
  total,
  approach: camera.approach,
  turn: camera.modelTurn ?? DEFAULT_MODEL_TURN,
  open: Math.min(clips.header.start, clips.stats.start) >= clips.route.start,
}))

// The film's camera when a model carries the route; null when the flat route does.
export const selectModelCamera = (s: AppState): ModelCamera | null => (filmModel(s) ? modelCameraOf(s) : null)

export const modelCameraOf = (s: AppState): ModelCamera => cameraOf(s.camera, s.animation.clips, selectRideDuration(s), s.slides.length > 1)
