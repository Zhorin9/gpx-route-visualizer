import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { addStageOverlay } from '../../core/canvas/chrome'
import { registerCanvasElement } from '../../core/canvas/registry'
import { FORMATS } from '../../core/formats/registry'
import { useAppStore } from '../../store/useAppStore'
import MarkerCanvas from './MarkerCanvas'
import MarkerDrawing from './MarkerDrawing'
import MarkerFields from './MarkerFields'
import { useMarkerTakesPanel } from './hooks'
import StrokeBar from './StrokeBar'
import { IconMarker } from './icon'
import { MARKER_KIND, drawingCentre, markerIdOf, markerKind } from './model'

function useMarkerKinds() {
  return useAppStore(useShallow((s) => s.markers.map((d) => markerKind(d.id))))
}

// Takes the pen to the slide in view; the drawing is made with the first stroke, so nothing is selected yet.
function useStartMarker() {
  const start = useAppStore((s) => s.startMarker)
  return () => {
    start()
    return null
  }
}

function MarkerInstance({ instance }: { instance: string }) {
  const id = markerIdOf(instance)
  const drawing = useAppStore((s) => s.markers.find((d) => d.id === id))
  return drawing?.strokes.length ? <MarkerDrawing drawing={drawing} /> : null
}

function useStrokeCount(instance: string) {
  const { t } = useTranslation()
  const count = useAppStore((s) => s.markers.find((d) => d.id === markerIdOf(instance))?.strokes.length ?? 0)
  return t('marker.strokes', { count })
}

function DrawMore({ instance }: { instance: string }) {
  const { t } = useTranslation()
  // The slide the drawing sits on, where drawing goes on.
  const slide = useAppStore((s) => {
    const drawing = s.markers.find((d) => d.id === markerIdOf(instance))
    const x = drawing && drawingCentre(drawing)?.x
    return x == null ? null : Math.min(Math.max(Math.floor(x / FORMATS[s.aspectKey].w), 0), s.slides.length - 1)
  })
  const startMarker = useAppStore((s) => s.startMarker)
  if (slide == null) return null
  return (
    <button type="button" className="element-row-extra" onClick={() => startMarker(slide)}>
      {t('marker.drawMore')}
    </button>
  )
}

export function registerMarker() {
  registerCanvasElement({
    kind: MARKER_KIND,
    family: 'route',
    label: 'marker.label',
    meta: 'marker.label',
    icon: <IconMarker />,
    order: 23,
    useIsAvailable: () => useAppStore((s) => s.markers.length > 0),
    useShowAgain: useStartMarker,
    useInstances: useMarkerKinds,
    useMeta: useStrokeCount,
    RowAction: DrawMore,
    useTakesPanel: useMarkerTakesPanel,
    remove: (kind) => {
      const id = markerIdOf(kind)
      if (id != null) useAppStore.getState().removeMarker(id)
    },
    exists: (doc, kind) => doc.markers.some((d) => d.id === markerIdOf(kind)),
    Node: MarkerInstance,
    Editor: MarkerFields,
  })
  addStageOverlay(MarkerCanvas)
  addStageOverlay(StrokeBar)
}
