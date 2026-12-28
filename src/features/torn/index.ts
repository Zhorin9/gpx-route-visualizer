import { addFrameOverlay } from '../../core/canvas/chrome'
import TornHandles from './canvas/TornHandles'

export function registerTorn() {
  addFrameOverlay(TornHandles)
}
