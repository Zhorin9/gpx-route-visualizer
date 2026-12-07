import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { FORMATS } from '../core/formats/registry'
import { useMapNavigable } from '../hooks/useMapNavigation'
import { useProjectedTrack, useRibbon } from '../store/selectors'
import { useAppStore } from '../store/useAppStore'
import { shareOnCard } from '../core/route/onCard'
import { IconFit } from './icons'
import Button from './ui/Button'

// With less than this share of the drawn route on the card, the route counts as lost (a map zoomed in on purpose keeps more).
const LOST_SHARE = 0.05

// Dragging the map moves the route with it, and it is easy to drag it off the card: then say so, with the way back.
export default function RouteOffCard() {
  const { t } = useTranslation()
  const navigable = useMapNavigable()
  const projected = useProjectedTrack()
  const transform = useAppStore((s) => s.routeTransform)
  const reset = useAppStore((s) => s.resetRouteTransform)
  const range = useAppStore((s) => s.range)
  const slides = useAppStore((s) => s.slides.length)
  const ribbon = useRibbon()
  const { w: slideW, h } = FORMATS[useAppStore((s) => s.aspectKey)]
  // The route is projected across every slide of a panorama, as routeBox lays it out.
  const w = ribbon ? slideW * slides : slideW
  const lost = useMemo(() => !!projected && shareOnCard(projected, range.start, range.end, transform, w, h) < LOST_SHARE, [projected, range, transform, w, h])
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
