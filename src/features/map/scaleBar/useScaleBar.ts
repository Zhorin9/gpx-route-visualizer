import { FORMATS, bottomInset } from '../../../core/formats/registry'
import { useViewTransform } from '../../../core/route/view'
import { useSlideIndex, useTrackFit } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import { SCALE_BAR_KIND, scaleBarOf } from '../../../core/model/map'
import { metresPerPixel, scaleLength, type ScaleLength } from './model'

const MARGIN = 24
export const scaleBarHeight = (size: number) => Math.round(size * 2.2)

// The length under the bar right now, for the editor; null without a route.
export function useScaleLength(): ScaleLength | null {
  const fit = useTrackFit()
  const transform = useViewTransform()
  const settings = scaleBarOf(useAppStore((s) => s.map))
  const units = useAppStore((s) => s.statsContent.units)
  const { x, y } = useScaleBarBox(settings.width, scaleBarHeight(settings.size))
  if (!fit) return null
  return scaleLength(settings.width, metresPerPixel(fit, transform, { x: x + settings.width / 2, y: y + scaleBarHeight(settings.size) / 2 }), units)
}

// Bottom left in the safe zone, across from the map's credit.
export function useScaleBarBox(width: number, height: number) {
  const aspectKey = useAppStore((s) => s.aspectKey)
  const placement = useAppStore((s) => s.placements[SCALE_BAR_KIND])
  const slide = useSlideIndex(placement?.slide)
  const { w, h, safeZone } = FORMATS[aspectKey]
  const defaultX = (safeZone?.left ?? 0) + MARGIN * 2
  const defaultY = h - Math.min(bottomInset(aspectKey), (safeZone?.bottom ?? 0) + MARGIN * 2) - height
  return { defaultX, defaultY, x: Math.max(0, slide) * w + (placement?.x ?? defaultX), y: placement?.y ?? defaultY, width }
}
