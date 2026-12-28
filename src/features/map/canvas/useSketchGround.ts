import { useEffect } from 'react'
import { useAppStore } from '../../../store/useAppStore'
import type { MercatorFit } from '../../../utils/gpx'
import { sketchArea } from '../sketch/area'
import { SETTLE_MS } from './settle'

// Fetches the country the card shows. At once for a route not drawn yet; while one is being moved, once it stops.
export function useSketchGround(state: Parameters<typeof sketchArea>[0], fit: MercatorFit | null, drawn: boolean, extras: boolean) {
  const loadSketchLayers = useAppStore((s) => s.loadSketchLayers)
  const loadSketchExtras = useAppStore((s) => s.loadSketchExtras)
  const areaKey = JSON.stringify(sketchArea(state, fit))
  useEffect(() => {
    const load = () => {
      const area = JSON.parse(areaKey)
      void loadSketchLayers(area)
      if (extras) void loadSketchExtras(area)
    }
    if (!drawn) return load()
    const timer = setTimeout(load, SETTLE_MS)
    return () => clearTimeout(timer)
  }, [areaKey, drawn, extras, loadSketchLayers, loadSketchExtras, state.routeSource, state.trackCache])
}
