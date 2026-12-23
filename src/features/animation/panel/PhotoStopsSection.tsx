import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import CheckboxField from '../../../components/fields/CheckboxField'
import SliderField from '../../../components/fields/SliderField'
import { IconChevron } from '../../../components/icons'
import Button from '../../../components/ui/Button'
import Section from '../../../components/ui/Section'
import Segmented from '../../../components/ui/Segmented'
import { formatDistance } from '../../../core/units'
import { useHasBackground, useTrackCumKm } from '../../../store/selectors'
import { routeHidden } from '../../../store/sceneryData'
import { useAppStore } from '../../../store/useAppStore'
import type { Waypoint } from '../../../types'
import { formatNumber } from '../../../utils/format'
import { distanceAt } from '../../../utils/geometry'
import { selectDuration, selectPhotoStops } from '../filmClock'
import { DEFAULT_PHOTO_SECONDS, MAX_PHOTO_SECONDS, MIN_PHOTO_SECONDS, stopPlaces, stopSeconds, withFilmStop } from '../model/stops'
import './PhotoStopsSection.css'

const LONG_LIST = 5
// Reels and stories cap at a minute.
const MAX_SECONDS = 60

function StopRow({ place }: { place: Waypoint }) {
  const { t } = useTranslation()
  const thumb = useAppStore((s) => s.photos.find((p) => p.id === place.photoId)?.thumb)
  const units = useAppStore((s) => s.statsContent.units)
  const select = useAppStore((s) => s.select)
  const updateWaypoint = useAppStore((s) => s.updateWaypoint)
  const cumKm = useTrackCumKm()
  const name = place.text.trim() || t('photoStops.unnamed')
  const { off, seconds } = place.filmStop ?? {}
  return (
    <li className={off ? 'stop-row is-off' : 'stop-row'}>
      <button type="button" className="stop-place" aria-label={t('photoStops.openPlace', { name })} onClick={() => select({ kind: 'waypoint', id: place.id })}>
        <img src={thumb} alt="" draggable={false} />
        <span className="stop-name">
          {name}
          <span className="stop-meta">
            {formatDistance(distanceAt(cumKm ?? [], place.trackPos), units, 1)}
            {seconds !== undefined && ` · ${formatNumber(seconds, 1)} s`}
          </span>
        </span>
      </button>
      <label className="field checkbox">
        <input
          type="checkbox"
          aria-label={t('photoStops.stopHere', { name })}
          checked={!off}
          onChange={(e) => updateWaypoint(place.id, { filmStop: withFilmStop(place, { off: e.target.checked ? undefined : true }) })}
        />
      </label>
    </li>
  )
}

function StopList({ places }: { places: Waypoint[] }) {
  const { t } = useTranslation()
  const long = places.length > LONG_LIST
  const [open, setOpen] = useState(false)
  return (
    <>
      {long && (
        <button type="button" className="section-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('photoStops.places', { count: places.length })}
          <IconChevron className={open ? 'chevron' : 'chevron collapsed'} />
        </button>
      )}
      {(!long || open) && (
        <ul className="stop-list">
          {places.map((place) => (
            <StopRow key={place.id} place={place} />
          ))}
        </ul>
      )}
    </>
  )
}

export default function PhotoStopsSection() {
  const { t } = useTranslation()
  const settings = useAppStore((s) => s.animation)
  const updateAnimation = useAppStore((s) => s.updateAnimation)
  const carousel = useAppStore((s) => s.slides.length > 1)
  const noRoute = useAppStore(routeHidden)
  const waypoints = useAppStore((s) => s.waypoints)
  const photos = useAppStore((s) => s.photos)
  const range = useAppStore((s) => s.range)
  const stops = useAppStore(selectPhotoStops)
  const total = useAppStore(selectDuration)
  const setActiveTab = useAppStore((s) => s.setActiveTab)
  const setSubTab = useAppStore((s) => s.setSubTab)
  const seeThrough = !useHasBackground()
  const places = stopPlaces(waypoints, photos, range)

  const reason = !settings.enabled ? 'photoStops.needsAnimation' : carousel ? 'photoStops.offInCarousel' : noRoute ? 'photoStops.routeHidden' : !places.length ? 'photoStops.empty' : null
  if (reason) {
    return (
      <Section title={t('photoStops.title')}>
        <p className="hint">{t(reason)}</p>
        {!settings.enabled ? (
          <div>
            <Button onClick={() => updateAnimation({ enabled: true })}>{t('animation.panel.animateRoute')}</Button>
          </div>
        ) : (
          reason === 'photoStops.empty' && (
            <div>
              <Button
                onClick={() => {
                  setSubTab('route', 'onRoute')
                  setActiveTab('route')
                }}
              >
                {t('photoStops.toPlaces')}
              </Button>
            </div>
          )
        )}
      </Section>
    )
  }

  const look = settings.photoStops
  return (
    <Section title={t('photoStops.title')}>
      <CheckboxField label={t('photoStops.enable')} checked={Boolean(look)} onChange={(on) => updateAnimation({ photoStops: on ? 'print' : undefined })} />
      {look && (
        <>
          <Segmented
            label={t('photoStops.look')}
            value={look}
            options={[
              { value: 'print', label: t('photoStops.print') },
              { value: 'full', label: t('photoStops.full') },
            ]}
            onChange={(photoStops) => updateAnimation({ photoStops })}
          />
          {seeThrough && <p className="hint">{t(look === 'full' ? 'photoStops.fullHint' : 'photoStops.printHint')}</p>}
          <SliderField
            label={t('photoStops.seconds')}
            unit="s"
            min={MIN_PHOTO_SECONDS}
            max={MAX_PHOTO_SECONDS}
            step={0.1}
            value={settings.photoStopSeconds ?? DEFAULT_PHOTO_SECONDS}
            defaultValue={DEFAULT_PHOTO_SECONDS}
            onChange={(photoStopSeconds) => updateAnimation({ photoStopSeconds })}
          />
          <StopList places={places} />
          <p className="hint">
            {stops.length ? t('photoStops.total', { count: stops.length, added: formatNumber(stopSeconds(stops), 1), total: formatNumber(total, 1) }) : t('photoStops.noneOn')}
            {total > MAX_SECONDS && ` ${t('photoStops.tooLong')}`}
          </p>
        </>
      )}
    </Section>
  )
}
