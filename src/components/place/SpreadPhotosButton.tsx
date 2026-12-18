import { useTranslation } from 'react-i18next'
import { useHasRoute } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import Button from '../ui/Button'
import { IconMove } from '../icons'
import { hasLabel, spreadPlaces } from './spreadPlaces'

// "Spread the photos": once there are two labels on the map that could overlap.
export default function SpreadPhotosButton({ block }: { block?: boolean }) {
  const { t } = useTranslation()
  const hasRoute = useHasRoute()
  const labelled = useAppStore((s) => s.waypoints.filter((w) => hasLabel(w, s.photos)).length)
  if (!hasRoute) return null
  return (
    <Button size="sm" variant="ghost" icon={<IconMove />} block={block} disabled={labelled < 2} title={t('photosOnMap.spreadHint')} onClick={spreadPlaces}>
      {t('photosOnMap.spread')}
    </Button>
  )
}
