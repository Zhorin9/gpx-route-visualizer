import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import FileButton from '../ui/FileButton'
import Section from '../ui/Section'
import SliderField from '../fields/SliderField'
import { IconAlert, IconClose, IconMapPin, IconUpload } from '../icons'
import useGpxImport from '../../hooks/useGpxImport'
import { useAppStore } from '../../store/useAppStore'
import useTripSource from '../../features/days/useTripSource'
import { photoUsage, type PhotoUsage } from '../../features/session/model'
import { formatBytes, formatDateTime, formatResolution } from '../../utils/format'
import type { Photo } from '../../types'
import './PhotoPool.css'

export const PHOTO_DRAG_TYPE = 'application/x-gpx-photo'

const POPOVER_WIDTH = 240
const MAX_SLIDE_BADGES = 3

// Where a photo is used, as short as fits on the thumbnail: "1·3·+2".
function slideBadge(slides: number[]): string {
  const shown = slides.slice(0, MAX_SLIDE_BADGES).join('·')
  return slides.length > MAX_SLIDE_BADGES ? `${shown}·+${slides.length - MAX_SLIDE_BADGES}` : shown
}

function PhotoInfo({ photo, usage, anchor, id }: { photo: Photo; usage?: PhotoUsage; anchor: HTMLElement; id: string }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)

  // Under the thumbnail, or over it where there is no room below; always inside the window.
  useLayoutEffect(() => {
    const box = anchor.getBoundingClientRect()
    const height = ref.current?.offsetHeight ?? 0
    const left = Math.min(Math.max(8, box.left + box.width / 2 - POPOVER_WIDTH / 2), window.innerWidth - POPOVER_WIDTH - 8)
    const below = box.bottom + 8
    setAt({ left, top: below + height > window.innerHeight - 8 ? Math.max(8, box.top - height - 8) : below })
  }, [anchor])

  const source = photo.source
  const date = photo.geo?.time ?? source?.modified
  return createPortal(
    <div ref={ref} id={id} role="tooltip" className="photo-info" style={{ width: POPOVER_WIDTH, left: at?.left ?? -9999, top: at?.top ?? 0 }}>
      <strong className="photo-info-name">{photo.name}</strong>
      {photo.missing && <p className="photo-info-missing">{t('photoPool.infoMissing')}</p>}
      <dl>
        <dt>{t('photoPool.infoResolution')}</dt>
        <dd>{source ? formatResolution(source.width, source.height) : `${photo.image.width}×${photo.image.height}`}</dd>
        {source && (
          <>
            <dt>{t('photoPool.infoSize')}</dt>
            <dd>{formatBytes(source.bytes)}</dd>
          </>
        )}
        {date != null && (
          <>
            <dt>{photo.geo?.time != null ? t('photoPool.infoTaken') : t('photoPool.infoModified')}</dt>
            <dd>{formatDateTime(date)}</dd>
          </>
        )}
        <dt>{t('photoPool.infoUsed')}</dt>
        <dd>
          {usage ? (
            <>
              {usage.slides.length > 0 && <span>{t('photoPool.infoSlides', { count: usage.slides.length, slides: usage.slides.join(', ') })}</span>}
              {usage.places.map((place, i) => (
                <span key={i}>{t('photoPool.infoPlace', { place: place || t('photoPool.infoPlaceUnnamed') })}</span>
              ))}
            </>
          ) : (
            t('photoPool.infoUnused')
          )}
        </dd>
      </dl>
    </div>,
    document.body,
  )
}

function PoolItem({ photo, usage }: { photo: Photo; usage?: PhotoUsage }) {
  const { t } = useTranslation()
  const placePhoto = useAppStore((s) => s.placePhoto)
  const removePhoto = useAppStore((s) => s.removePhoto)
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const infoId = `photo-info-${photo.id}`
  const state = photo.missing ? 'missing' : usage ? 'used' : 'unused'
  const show = (e: { currentTarget: HTMLElement }) => setAnchor(e.currentTarget)
  const hide = () => setAnchor(null)

  return (
    <span className={`photo-pool-item ${state}`}>
      <button
        type="button"
        className="photo-pool-thumb"
        aria-label={t('photoPool.thumbLabel', { name: photo.name })}
        aria-describedby={anchor ? infoId : undefined}
        onClick={() => placePhoto(photo.id)}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        draggable
        onDragStart={(e) => {
          hide()
          e.dataTransfer.setData(PHOTO_DRAG_TYPE, String(photo.id))
          e.dataTransfer.effectAllowed = 'copy'
        }}
      >
        <img src={photo.thumb} alt="" draggable={false} />
        {photo.missing ? (
          <span className="photo-pool-badge missing" aria-hidden="true">
            <IconAlert width={12} height={12} />
          </span>
        ) : (
          usage && (
            <span className="photo-pool-badge" aria-hidden="true">
              {usage.slides.length > 0 && slideBadge(usage.slides)}
              {usage.places.length > 0 && <IconMapPin width={11} height={11} />}
            </span>
          )
        )}
      </button>
      <button type="button" className="photo-pool-remove" aria-label={t('photoPool.removePhoto', { name: photo.name })} title={t('photoPool.removeFromProject')} onClick={() => removePhoto(photo.id)}>
        <IconClose width={12} height={12} />
      </button>
      {anchor && <PhotoInfo photo={photo} usage={usage} anchor={anchor} id={infoId} />}
    </span>
  )
}

export default function PhotoPool() {
  const { t } = useTranslation()
  const photos = useAppStore((s) => s.photos)
  const slides = useAppStore((s) => s.slides)
  const trip = useTripSource()
  const photoError = useAppStore((s) => s.photoError)
  const dimOpacity = useAppStore((s) => s.dimOpacity)
  const setDimOpacity = useAppStore((s) => s.setDimOpacity)
  const { importFiles } = useGpxImport()

  const usage = photoUsage(slides, trip)
  const missing = photos.filter((p) => p.missing).length
  const inUse = photos.filter((p) => usage.has(p.id)).length

  return (
    <Section
      title={t('photoPool.library')}
      actions={photos.length > 0 && <span className="section-count">{t('photoPool.count', { count: photos.length })} · {t('photoPool.inUse', { count: inUse })}</span>}
    >
      {photos.length > 0 && (
        <div className="photo-pool">
          {photos.map((photo) => (
            <PoolItem key={photo.id} photo={photo} usage={usage.get(photo.id)} />
          ))}
        </div>
      )}
      {photoError && (
        <p className="error" role="alert">
          {photoError}
        </p>
      )}
      {missing > 0 && (
        <div className="photo-pool-missing">
          <p>{t('photoPool.missingHint', { count: missing })}</p>
          <FileButton accept="image/*" multiple onFiles={importFiles} icon={<IconUpload />} variant="primary" block>
            {t('photoPool.addMissing', { count: missing })}
          </FileButton>
        </div>
      )}
      <FileButton accept="image/*" multiple onFiles={importFiles} icon={<IconUpload />} block>
        {t('photoPool.addPhotos')}
      </FileButton>
      <p className="hint">{photos.length ? t('photoPool.poolHint') : t('photoPool.emptyHint')}</p>
      {photos.length > 0 && <SliderField label={t('photoPool.dim')} unit="%" value={Math.round(dimOpacity * 100)} defaultValue={0} onChange={(v) => setDimOpacity(v / 100)} />}
    </Section>
  )
}
