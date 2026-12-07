import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { FORMATS } from '../core/formats/registry'
import { useMapNavigable } from '../hooks/useMapNavigation'
import { useProjectedTrack } from '../store/selectors'
import { useAppStore } from '../store/useAppStore'
import { applyTransform } from '../utils/geometry'
import type { RouteTransform } from '../types'
import { IconFit } from './icons'
import Button from './ui/Button'

// With less than this share of the route on the card, the route counts as lost (a map zoomed in on purpose keeps more).
const LOST_SHARE = 0.05
const SAMPLES = 400

function shareOnCard(flat: ArrayLike<number>, transform: RouteTransform, w: number, h: number): number {
  const count = Math.floor(flat.length / 2)
  if (count === 0) return 1
  const step = Math.max(1, Math.floor(count / SAMPLES))
  let inside = 0
  let seen = 0
  for (let i = 0; i < count; i += step) {
    const p = applyTransform({ x: flat[i * 2], y: flat[i * 2 + 1] }, transform)
    if (p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h) inside++
    seen++
  }
  return inside / seen
}

// Dragging the map moves the route with it, and it is easy to drag it off the card: then say so, with the way back.
export default function RouteOffCard() {
  const { t } = useTranslation()
  const navigable = useMapNavigable()
  const projected = useProjectedTrack()
  const transform = useAppStore((s) => s.routeTransform)
  const reset = useAppStore((s) => s.resetRouteTransform)
  const { w, h } = FORMATS[useAppStore((s) => s.aspectKey)]
  const lost = useMemo(() => !!projected && shareOnCard(projected, transform, w, h) < LOST_SHARE, [projected, transform, w, h])
  if (!navigable || !lost) return null
  return (
    <div className="route-off-card" role="status">
      <span>{t('canvasArea.routeOffCard')}</span>
      <Button size="sm" variant="primary" icon={<IconFit />} onClick={reset}>
        {t('canvasArea.showWholeRoute')}
      </Button>
    </div>
  )
}
