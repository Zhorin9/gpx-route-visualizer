import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useViewTransform } from '../../../core/route/view'
import { useTrackFit } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import { ensureFontLoaded } from '../../../utils/fonts'
import { publishMapScene } from '../maplibre'
import { drawPaper } from '../paper/draw'
import { paperAreaOf, paperFrame } from '../paper/frame'
import { sizedContext } from './sizedContext'
import { useMapWindow } from './useMapWindow'

// While the route is being moved or zoomed the ground is left as it is; the rest is fetched once it stops.
const SETTLE_MS = 200

export default function PaperMap({ previewScale }: { previewScale: number }) {
  const state = useAppStore(
    useShallow((s) => ({
      routeSource: s.routeSource,
      trackCache: s.trackCache,
      aspectKey: s.aspectKey,
      slides: s.slides,
      map: s.map,
      paperGrounds: s.paperGrounds,
      routeTransform: s.routeTransform,
      camera: s.camera,
      animation: s.animation,
    })),
  )
  const loadPaperGround = useAppStore((s) => s.loadPaperGround)
  const fontsVersion = useAppStore((s) => s.fontsVersion)
  const fit = useTrackFit()
  const transform = useViewTransform()
  const { x: left, width: shown } = useMapWindow()
  const ref = useRef<HTMLCanvasElement>(null)
  // The view transform is a new object at every render; its numbers say whether the drawing changed.
  const { x, y, scaleX, scaleY, rotation } = transform
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the transform's numbers, not its identity
  const frame = useMemo(() => paperFrame(state, fit, transform), [state, fit, x, y, scaleX, scaleY, rotation])
  const ratio = previewScale * (window.devicePixelRatio || 1)

  useLayoutEffect(() => publishMapScene({ settings: state.map, fit, transform }))
  useEffect(() => () => publishMapScene(null), [])
  useEffect(() => {
    ensureFontLoaded('Archivo').then(() => useAppStore.getState().bumpFontsVersion())
  }, [])

  const areaKey = fit ? JSON.stringify(paperAreaOf(state, fit)) : ''
  useEffect(() => {
    if (!areaKey) return
    const timer = setTimeout(() => void loadPaperGround(JSON.parse(areaKey)), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [areaKey, loadPaperGround, state.routeSource, state.trackCache])

  useLayoutEffect(() => {
    const ctx = sizedContext(ref.current, Math.round(shown * ratio), Math.round(frame.height * ratio))
    if (ctx) drawPaper(ctx, frame, ratio, left)
  }, [frame, ratio, left, shown, fontsVersion])

  return <canvas ref={ref} className="map-underlay" style={{ width: shown * previewScale, height: frame.height * previewScale }} aria-hidden="true" />
}
