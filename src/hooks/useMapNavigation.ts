import type Konva from 'konva'
import { useAppStore } from '../store/useAppStore'
import { useHasRoute } from '../store/selectors'
import { zoomedAround } from '../core/route/view'
import { fromBox, type ContentBox } from '../utils/wrappers/box'

const WHEEL_ZOOM_RATE = 0.002

// A trackpad or a smooth wheel sends several events a frame; each would re-render the map, the route and
// everything that follows them. The steps of one frame are multiplied together and applied once, at the next frame.
let pendingZoom: { factor: number; at: { x: number; y: number } } | null = null

function zoomNextFrame(factor: number, at: { x: number; y: number }) {
  if (pendingZoom) {
    pendingZoom = { factor: pendingZoom.factor * factor, at }
    return
  }
  pendingZoom = { factor, at }
  requestAnimationFrame(() => {
    const step = pendingZoom
    pendingZoom = null
    if (!step) return
    const { routeTransform, setRouteTransform } = useAppStore.getState()
    setRouteTransform(zoomedAround(routeTransform, step.at, step.factor))
  })
}

// Browsers report a trackpad pinch as a wheel event with ctrlKey set.
export const wantsZoom = (e: Pick<WheelEvent, 'ctrlKey' | 'metaKey'>): boolean => e.ctrlKey || e.metaKey

export function useMapNavigable(): boolean {
  const mapShown = useAppStore((s) => s.collage.bgKind === 'map')
  return useHasRoute() && mapShown
}

export default function useMapNavigation(previewScale: number, box: ContentBox | null, w: number, h: number, left: number) {
  const navigable = useMapNavigable()
  const setRouteTransform = useAppStore((s) => s.setRouteTransform)
  const inRouteSpace = (x: number, y: number) => (box ? fromBox(box, w, h, x, y) : { x, y })

  function zoomAtPointer(e: Konva.KonvaEventObject<WheelEvent>) {
    const pointer = e.target.getStage()?.getPointerPosition()
    // A plain wheel is scrolling, not zooming: the map would jump at every brush of the wheel. Ctrl (or Cmd, or a trackpad pinch) zooms.
    if (!navigable || e.evt.defaultPrevented || !pointer || !wantsZoom(e.evt)) return
    e.evt.preventDefault()
    zoomNextFrame(Math.exp(-e.evt.deltaY * WHEEL_ZOOM_RATE), inRouteSpace(left + pointer.x / previewScale, pointer.y / previewScale))
  }

  function startPan(e: Konva.KonvaEventObject<MouseEvent>) {
    const stage = e.target.getStage()
    if (!navigable || e.target !== stage || e.evt.button !== 0 || useAppStore.getState().addingWaypoint) return
    const start = useAppStore.getState().routeTransform
    const from = inRouteSpace(0, 0)
    const { clientX, clientY } = e.evt
    stage.container().classList.add('is-panning')
    const move = (m: MouseEvent) => {
      const to = inRouteSpace((m.clientX - clientX) / previewScale, (m.clientY - clientY) / previewScale)
      setRouteTransform({ ...start, x: start.x + to.x - from.x, y: start.y + to.y - from.y })
    }
    const end = () => {
      stage.container().classList.remove('is-panning')
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', end)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', end)
  }

  return { navigable, zoomAtPointer, startPan }
}
