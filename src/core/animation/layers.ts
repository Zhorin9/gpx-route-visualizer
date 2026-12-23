// Static view until the animation feature plugs the real hooks in, so nothing on the frame imports it.

export type AnimationTrackId = 'route' | 'header' | 'waypoints' | 'stats' | 'photos'

export interface LayerState {
  opacity: number
  // Slide-in offset, in stage pixels.
  offsetY: number
}

export const STATIC_LAYER: LayerState = { opacity: 1, offsetY: 0 }

interface AnimationHooks {
  layer: (track: AnimationTrackId) => LayerState
  point: (trackPos: number) => LayerState
  // Opacity of what belongs to a stretch of the route (whole-track indices): there while the line passes it.
  stretch: (startIdx: number, endIdx: number) => number
  photo: (order: number, count: number) => LayerState
  // null: the whole range.
  countHead: () => number | null
  // The part of the route not drawn yet is shown as a ghost, whatever the route style says.
  ghost: () => boolean
  // How many of a typed text's characters show; all of them outside a video.
  typed: (length: number, cps: number) => number
  // The photo of a place the film stops at: hidden until the photo shown there comes back to it. null: it goes with its place.
  placePhoto: (waypointId: number) => number | null
  // Opacity of everything but the map and the route: it steps back while a photo is shown. null: the film has no stops.
  others: () => number | null
  reportCommit: () => void
  // The animation plays on the frame: editing by hand waits.
  playing: () => boolean
}

let hooks: AnimationHooks = {
  layer: () => STATIC_LAYER,
  point: () => STATIC_LAYER,
  stretch: () => 1,
  photo: () => STATIC_LAYER,
  countHead: () => null,
  ghost: () => false,
  typed: (length) => length,
  placePhoto: () => null,
  others: () => null,
  reportCommit: () => {},
  playing: () => false,
}

export function provideAnimation(value: AnimationHooks) {
  hooks = value
}

export const useLayerAnimation = (track: AnimationTrackId) => hooks.layer(track)
export const usePointAnimation = (trackPos: number) => hooks.point(trackPos)
export const useStretchAnimation = (startIdx: number, endIdx: number) => hooks.stretch(startIdx, endIdx)
export const usePhotoAnimation = (order: number, count: number) => hooks.photo(order, count)
export const usePlacePhotoAnimation = (waypointId: number) => hooks.placePhoto(waypointId)
export const useOthersOpacity = () => hooks.others()
export const useCountHead = () => hooks.countHead()
export const useForcedGhost = () => hooks.ghost()
export const useAnimationPlaying = () => hooks.playing()
export const useTypedCount = (length: number, cps: number) => hooks.typed(length, cps)

export function CommitProbe() {
  hooks.reportCommit()
  return null
}
