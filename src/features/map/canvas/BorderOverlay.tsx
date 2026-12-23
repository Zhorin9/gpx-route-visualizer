import { useLayoutEffect, useRef } from 'react'
import { useAppStore } from '../../../store/useAppStore'
import { drawMapBorderMarks } from '../borderMarks'
import { useMapWindow } from './useMapWindow'
import { useMapBorderMarks } from './useMapBorderMarks'

// Over the map and its mood, under the route: the borders' names, crossings and park names.
export default function BorderOverlay({ previewScale }: { previewScale: number }) {
  const { settings, marks, fonts, height, shown } = useMapBorderMarks()
  const { x, width } = useMapWindow()
  const fontsVersion = useAppStore((s) => s.fontsVersion)
  const ref = useRef<HTMLCanvasElement>(null)
  const ratio = previewScale * (window.devicePixelRatio || 1)
  useLayoutEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    ctx.translate(-x * ratio, 0)
    drawMapBorderMarks(ctx, marks, settings, fonts, ratio)
  }, [shown, marks, settings, fonts, fontsVersion, x, width, height, ratio])
  if (!shown) return null
  return <canvas ref={ref} className="map-border-marks" style={{ position: 'absolute', left: 0, top: 0, width: width * previewScale, height: height * previewScale, pointerEvents: 'none' }} aria-hidden="true" />
}
