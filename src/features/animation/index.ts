import { provideAnimation } from '../../core/animation/layers'
import { addCanvasControls, addFrameOverlay } from '../../core/canvas/chrome'
import { provideFrameClock } from '../../core/export/frameSource'
import { registerPanelSection } from '../../core/panel/registry'
import { addRouteDecoration, provideRouteHead } from '../../core/route/providers'
import { useReportCommit, waitForCommit } from './canvas/commitState'
import { stopPreviewOnEdit } from './editStopsPreview'
import PhotoStopLayer from './canvas/PhotoStopLayer'
import RouteHeadMarker from './canvas/RouteHeadMarker'
import { useAnimatedLayer, useAnimatedPhoto, useAnimatedPoint, useAnimatedStretch, useAnimationGhost, useAnimationHead, useCountingHead, useOthers, usePlacePhoto, useTypedText } from './hooks'
import { AnimationTimingSection } from './panel/AnimationPanel'
import PhotoStopsSection from './panel/PhotoStopsSection'
import MarkerSection from './panel/MarkerSection'
import { filmModel } from '../../store/sceneryData'
import { usePlayback } from './playback'
import PlaybackBar from './ui/PlaybackBar'

const usePlaying = () => usePlayback((s) => s.playing)

export function registerAnimation() {
  provideRouteHead(useAnimationHead)
  provideAnimation({ layer: useAnimatedLayer, point: useAnimatedPoint, stretch: useAnimatedStretch, photo: useAnimatedPhoto, countHead: useCountingHead, ghost: useAnimationGhost, typed: useTypedText, placePhoto: usePlacePhoto, others: useOthers, reportCommit: useReportCommit, playing: usePlaying })
  addRouteDecoration(RouteHeadMarker)
  addCanvasControls(PlaybackBar)
  addFrameOverlay(PhotoStopLayer)
  registerPanelSection({ id: 'animation', label: 'animation.timeline.title', tab: 'animation', order: 10, Component: AnimationTimingSection })
  registerPanelSection({ id: 'photoStops', label: 'photoStops.page', tab: 'animation', modes: ['map'], shownWhen: (s) => s.animation.enabled, order: 11, Component: PhotoStopsSection })
  registerPanelSection({ id: 'marker', label: 'animation.panel.markerSection', tab: 'animation', modes: ['map'], shownWhen: (s) => s.animation.enabled && s.animation.headDot && !filmModel(s), order: 12, Component: MarkerSection })
  stopPreviewOnEdit()

  // Video export moves the clock frame by frame and waits until each moment is on the frame.
  let before: { t: number; previewing: boolean; playing: boolean } | null = null
  provideFrameClock({
    hold: async () => {
      const playback = usePlayback.getState()
      before = { t: playback.t, previewing: playback.previewing, playing: playback.playing }
      playback.pause()
      usePlayback.setState({ previewing: false })
      await waitForCommit((c) => !c.previewing)
    },
    seek: async (t) => {
      usePlayback.setState({ t, previewing: true })
      await waitForCommit((c) => c.previewing && c.t === t)
    },
    // A playing preview carries on playing rather than staying paused where the export started.
    release: () => {
      if (!before) return
      const { t, previewing, playing } = before
      before = null
      usePlayback.setState({ t, previewing })
      if (playing) usePlayback.getState().play()
    },
  })
}
