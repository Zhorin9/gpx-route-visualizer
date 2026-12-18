import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { routeScene } from '../../core/route/scene'
import { selectTrack } from '../../store/derived'
import { useAppStore } from '../../store/useAppStore'
import CheckboxField from '../fields/CheckboxField'
import Button from '../ui/Button'
import Dialog from '../ui/Dialog'
import { IconMapPin } from '../icons'
import { planPins } from './pinPhotos'
import { hasTrackTimes } from '../../utils/photoClock'
import { spreadLayout } from './spreadPlaces'

// More new places than this and the map gets crowded: the dialog says so.
const CROWDED = 15

function PinDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const photos = useAppStore((s) => s.photos)
  const waypoints = useAppStore((s) => s.waypoints)
  const slides = useAppStore((s) => s.slides)
  const clocks = useAppStore((s) => s.cameraClocks)
  const points = useAppStore((s) => selectTrack(s)?.points ?? null)
  const plan = planPins(photos, waypoints, slides, points, clocks)
  const [onlySlides, setOnlySlides] = useState(false)
  const pins = onlySlides ? plan.pins.filter((p) => plan.onSlides.has(p.photoId)) : plan.pins
  const byTime = pins.filter((p) => p.pinnedBy === 'time').length
  const rest = plan.missed.noTime + plan.missed.noTrackTimes + plan.missed.offRoute

  function pin() {
    const store = useAppStore.getState()
    const scene = routeScene.current
    store.pinPhotoWaypoints(pins, scene ? (wps) => spreadLayout(store, scene, wps).offsets : undefined)
    store.showToast(t('photosOnMap.pinDone', { count: pins.length }), 'undo')
    onClose()
  }

  return (
    <Dialog title={t('photosOnMap.pinTitle')} onClose={onClose}>
      {plan.pins.length ? (
        <p>
          {t('photosOnMap.pinCount', { count: pins.length })} ({t('photosOnMap.pinBy', { time: byTime, gps: pins.length - byTime })}).
        </p>
      ) : (
        <p>{t('photosOnMap.pinNone')}</p>
      )}
      {rest > 0 && (
        <div className="hint">
          {t('photosOnMap.pinRest', { count: rest })}
          <ul className="pin-misses">
            {plan.missed.noTime > 0 && <li>{t('photosOnMap.pinNoTime', { count: plan.missed.noTime })}</li>}
            {plan.missed.noTrackTimes > 0 && <li>{t('photosOnMap.pinNoTrackTimes', { count: plan.missed.noTrackTimes })}</li>}
            {plan.missed.offRoute > 0 && <li>{t('photosOnMap.pinOffRoute', { count: plan.missed.offRoute })}</li>}
          </ul>
        </div>
      )}
      {!hasTrackTimes(points) && <p className="hint">{t('photosOnMap.noTrackTimes')}</p>}
      {plan.already > 0 && <p className="hint">{t('photosOnMap.pinAlready', { count: plan.already })}</p>}
      {plan.pins.length > CROWDED && (
        <>
          <p className="hint">{t('photosOnMap.pinCrowded')}</p>
          <CheckboxField label={t('photosOnMap.pinOnlySlides', { count: plan.onSlides.size })} checked={onlySlides} disabled={!plan.onSlides.size} onChange={setOnlySlides} />
        </>
      )}
      <div className="dialog-actions">
        <Button variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button variant="primary" disabled={!pins.length} onClick={pin}>
          {t('photosOnMap.pinConfirm')}
        </Button>
      </div>
    </Dialog>
  )
}

// "Pin the photos to the route": places for the photos that match it by time or GPS.
export default function PinPhotosButton() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const hasPhotos = useAppStore((s) => s.photos.some((p) => p.geo?.time !== undefined || p.geo?.lat !== undefined))
  const hasRoute = useAppStore((s) => selectTrack(s) !== null)
  if (!hasRoute) return null
  return (
    <>
      <Button size="sm" variant="ghost" icon={<IconMapPin />} block disabled={!hasPhotos} title={t('photosOnMap.pinHint')} onClick={() => setOpen(true)}>
        {t('photosOnMap.pin')}
      </Button>
      {open && <PinDialog onClose={() => setOpen(false)} />}
    </>
  )
}
