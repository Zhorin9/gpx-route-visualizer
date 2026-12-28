import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useViewTransform } from '../../../core/route/view'
import { useTrackFit } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import { drawEmbroidery } from '../embroidery/draw'
import { embroideryFrame } from '../embroidery/frame'
import { publishMapScene } from '../maplibre'
import { sizedContext } from './sizedContext'
import { useMapWindow } from './useMapWindow'
import { useSketchGround } from './useSketchGround'

export default function EmbroideryMap({ previewScale }: { previewScale: number }) {
  const state = useAppStore(
    useShallow((s) => ({
      routeSource: s.routeSource,
      trackCache: s.trackCache,
      aspectKey: s.aspectKey,
      slides: s.slides,
      map: s.map,
      sketchLayers: s.sketchLayers,
      sketchExtras: s.sketchExtras,
      routeStyle: s.routeStyle,
      routeTransform: s.routeTransform,
      camera: s.camera,
      animation: s.animation,
    })),
  )
  const fit = useTrackFit()
  const transform = useViewTransform()
  const { x: left, width: shown } = useMapWindow()
  const ref = useRef<HTMLCanvasElement>(null)
  // The view transform is a new object at every render; its numbers say whether the drawing changed.
  const { x, y, scaleX, scaleY, rotation } = transform
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the transform's numbers, not its identity
  const frame = useMemo(() => embroideryFrame(state, fit, transform), [state, fit, x, y, scaleX, scaleY, rotation])
  const ratio = previewScale * (window.devicePixelRatio || 1)

  useLayoutEffect(() => publishMapScene({ settings: state.map, fit, transform }))
  useEffect(() => () => publishMapScene(null), [])
  useSketchGround(state, fit, !!frame.motifs, true)

  // A canvas of its own: a text dragged over it, or the route drawing itself, sews nothing again.
  useLayoutEffect(() => {
    const ctx = sizedContext(ref.current, Math.round(shown * ratio), Math.round(frame.height * ratio))
    if (ctx) drawEmbroidery(ctx, frame, ratio, left)
  }, [frame, ratio, left, shown])

  return <canvas ref={ref} className="map-underlay" style={{ width: shown * previewScale, height: frame.height * previewScale }} aria-hidden="true" />
}
