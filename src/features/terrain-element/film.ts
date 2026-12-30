import { FORMATS } from '../../core/formats/registry'
import { TERRAIN_BACKGROUND } from '../../core/model/terrainModel'
import { filmModel } from '../../store/sceneryData'
import type { AppState } from '../../store/types'
import type { RouteRange, VehicleId } from '../../types'
import { posAtDistance } from '../../utils/geometry'
import { mercatorX, mercatorY } from '../../utils/gpx'
import { clamp01 } from '../../utils/math'
import { memoOne } from '../../utils/memo'
import type { RiderKind } from '../terrain-model'
import { selectRouteParts } from '../../store/derived'
import { selectHeadAt } from '../animation/filmClock'
import { reachedAt } from '../animation/model/stops'
import { selectRideDuration } from '../animation/model/timeline'
import { ridesOnModel } from '../animation/vehicles'
import { DEFAULT_ANIMATION, type AnimationSettings } from '../animation/types'
import { modelCameraTimes, modelMoment } from '../camera/model/modelCamera'
import { modelCameraOf } from '../camera/selectModelCamera'
import { selectBoards } from './boards'
import { pictureSize, type PictureWant, type Route, type Shot } from './pictures'
import { selectModelRoute } from './route'
import { itemOf, itemPlace, modelsOnFrame, roomOf, sceneAt, selectSubject } from './scenes'
import { wantOf } from './useModelPicture'

const FOCUS = { x: 0.5, y: 0.56 }
// The smoothing slider's second in seconds of the ride, each way.
const CALM = 0.81

// What moves on a slide in the film: one model, as only one is ever open.
export function filmKeyOn(s: AppState, slide: number): string | null {
  if (slide === 0) return filmModel(s)
  const scene = sceneAt(s, slide)
  if (scene) return scene
  const item = selectModelRoute(s) && modelsOnFrame(s, slide).find((m) => !m.routeOutside)
  return item ? `terrainModel:${item.id}` : null
}

// How far along the ride each point is, as the model measures it.
const lengthsOf = memoOne(({ points }: Route) => {
  const out = new Float64Array(points.length)
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    const x = mercatorX(b.lon) - mercatorX(a.lon)
    out[i] = out[i - 1] + Math.hypot(x - Math.round(x), mercatorY(b.lat) - mercatorY(a.lat))
  }
  return out
})

function shareAt(lengths: Float64Array, pos: number): number {
  const last = lengths.length - 1
  const i = Math.min(last, Math.max(0, Math.floor(pos)))
  const next = lengths[Math.min(last, i + 1)]
  return clamp01((lengths[i] + (next - lengths[i]) * Math.max(0, pos - i)) / (lengths[last] || 1))
}

const reaching = memoOne((clips: AnimationSettings['clips'], total: number, headAt: (t: number) => number | null) => {
  const known = new Map<number, number>()
  return (pos: number) => {
    if (!known.has(pos)) known.set(pos, reachedAt({ settings: { clips }, total, headAt }, pos))
    return known.get(pos)!
  }
})

interface Moment {
  want: PictureWant
  // Null once the last view stands: the picture itself takes over.
  shot: Shot | null
}

// The leg's own vehicle first, as on the card; what has no figure stays a dot.
function riderAt(s: AppState, pos: number): RiderKind | null {
  const part = selectRouteParts(s).find((p) => pos >= p.startIdx && pos < p.endIdx + 1)
  const vehicle: VehicleId = part?.vehicle ?? s.animation.vehicle
  return ridesOnModel(vehicle) ? vehicle : null
}

const from = ({ start }: RouteRange) => Math.floor(start)

// The film at a riding time; `scale` as for a picture.
export function filmAt(s: AppState, key: string, t: number, scale: number): Moment | null {
  const route = selectModelRoute(s)
  const subject = selectSubject(s, key)
  if (!route || !subject) return null
  const places = selectBoards(s, subject)
  const want = wantOf(subject, route, scale, places)
  const texts = modelCameraOf(s)
  const room = roomOf(s, key)
  const camera = { ...texts, open: texts.open && key === TERRAIN_BACKGROUND && !room }
  if (modelMoment(camera, t).done) return { want, shot: null }

  const { animation, range } = s
  const headAt = selectHeadAt(s)
  const lengths = lengthsOf(route)
  const reached = reaching(animation.clips, selectRideDuration(s), headAt)
  const sinceAt = (time: number) => (pos: number) => time - (animation.syncWaypoints ? reached(pos) : animation.clips.waypoints.start)
  const { w, h } = FORMATS[s.aspectKey]
  // Up close the block would be cut along the edges of its own frame, so its film is as large as the slide.
  const item = camera.mode === 'static' ? undefined : itemOf(s, key)
  const place = item && itemPlace(s, item, 0)
  const frameAt = (time: number): Shot['frame'] => {
    const { done: _, ...moment } = modelMoment(camera, time)
    const since = sinceAt(time)
    const head = headAt(time) ?? range.end
    const kind = riderAt(s, head)
    const size = animation.headDot ? (animation.headSize / DEFAULT_ANIMATION.headSize) * (1 - moment.home) : 0
    return {
      ...moment,
      progress: shareAt(lengths, head - from(range)),
      turn: camera.turn,
      closer: s.camera.zoom,
      calm: Math.min(0.5, (s.camera.smoothing * CALM) / Math.max(camera.ride.duration, 0.1)),
      focus: room ? { x: (room.x + room.w / 2) / w, y: (room.y + room.h / 2) / h } : FOCUS,
      ahead: animation.ghost,
      dot: kind ? 0 : size,
      ...(kind && { rider: { kind, size, seconds: animation.clips.route.duration } }),
      boards: places.at.map(since),
      since: (share) => since(from(range) + posAtDistance(lengths, 0, lengths.length - 1, share * lengths[lengths.length - 1])),
    }
  }
  const frame = { ...frameAt(t), ...(camera.mode !== 'static' && { clock: { time: t, end: modelCameraTimes(camera).away[1], at: frameAt } }) }
  if (!place) return { want, shot: { frame } }
  const part = { x: place.x / w, y: place.y / h, w: subject.width / w, h: subject.height / h }
  return { want: { ...want, ...pictureSize(w, h, scale) }, shot: { frame, part } }
}
