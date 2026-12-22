import { useTranslation } from 'react-i18next'
import CheckboxField from '../../../components/fields/CheckboxField'
import SliderField from '../../../components/fields/SliderField'
import Button from '../../../components/ui/Button'
import { useAppStore } from '../../../store/useAppStore'
import type { Waypoint } from '../../../types'
import { DEFAULT_PHOTO_SECONDS, MAX_PHOTO_SECONDS, MIN_PHOTO_SECONDS, withFilmStop } from '../model/stops'

export default function PlaceStopField({ waypoint }: { waypoint: Waypoint }) {
  const { t } = useTranslation()
  const shown = useAppStore((s) => s.animation.enabled && Boolean(s.animation.photoStops) && s.slides.length === 1 && s.photos.some((p) => p.id === waypoint.photoId))
  const shared = useAppStore((s) => s.animation.photoStopSeconds ?? DEFAULT_PHOTO_SECONDS)
  const updateWaypoint = useAppStore((s) => s.updateWaypoint)
  if (!shown) return null
  const { off, seconds } = waypoint.filmStop ?? {}
  return (
    <>
      <CheckboxField label={t('photoStops.placeStop')} checked={!off} onChange={(on) => updateWaypoint(waypoint.id, { filmStop: withFilmStop(waypoint, { off: on ? undefined : true }) })} />
      {!off && (
        <SliderField
          label={t('photoStops.seconds')}
          unit="s"
          min={MIN_PHOTO_SECONDS}
          max={MAX_PHOTO_SECONDS}
          step={0.1}
          value={seconds ?? shared}
          onChange={(value) => updateWaypoint(waypoint.id, { filmStop: withFilmStop(waypoint, { seconds: value }) })}
        />
      )}
      {!off && seconds !== undefined && (
        <Button size="sm" variant="ghost" onClick={() => updateWaypoint(waypoint.id, { filmStop: withFilmStop(waypoint, { seconds: undefined }) })}>
          {t('photoStops.asOthers')}
        </Button>
      )}
    </>
  )
}
