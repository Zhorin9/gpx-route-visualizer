import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../store/useAppStore'
import useTripSource from '../features/days/useTripSource'
import { photoUsage } from '../features/session/model'
import { IconUpload } from './icons'
import Button from './ui/Button'
import { setTrayShown } from '../utils/photoRequest'

// Opens under the slot's bar: one click puts a photo the user already added into the slot,
// the disk is one more click away.
export default function SlotPhotoTray({ slide, index }: { slide: number; index: number }) {
  const { t } = useTranslation()
  const photos = useAppStore((s) => s.photos)
  const slides = useAppStore((s) => s.slides)
  const trip = useTripSource()
  const assignPhoto = useAppStore((s) => s.assignPhoto)
  const requestPhoto = useAppStore((s) => s.requestPhoto)
  const current = slides[slide]?.slots[index]?.photoId
  const usage = photoUsage(slides, trip)
  const usable = photos.filter((p) => !p.missing)

  useEffect(() => {
    setTrayShown(true)
    return () => setTrayShown(false)
  }, [])

  const pick = (photoId: number) => {
    if (photoId !== current) assignPhoto(slide, index, photoId)
    requestPhoto(null)
  }

  return (
    <div className="slot-tray" role="dialog" aria-label={t('slotToolbar.trayTitle')}>
      <div className="slot-tray-head">
        <span className="slot-tray-title">{t('slotToolbar.trayTitle')}</span>
        <Button size="sm" variant="ghost" icon={<IconUpload />} onClick={() => requestPhoto({ slide, index, disk: true })}>
          {t('slotToolbar.fromDisk')}
        </Button>
      </div>
      <ul className="slot-tray-grid">
        {usable.map((photo) => {
          const slidesUsed = usage.get(photo.id)?.slides ?? []
          const here = photo.id === current
          return (
            <li key={photo.id}>
              <button
                type="button"
                className={here ? 'slot-tray-photo here' : 'slot-tray-photo'}
                aria-label={here ? t('slotToolbar.trayHere', { name: photo.name }) : photo.name}
                aria-current={here || undefined}
                title={photo.name}
                onClick={() => pick(photo.id)}
              >
                <img src={photo.thumb} alt="" />
                {slidesUsed.length > 0 && <span className="slot-tray-badge">{slidesUsed.length > 3 ? `${slidesUsed.slice(0, 2).join('·')}·+${slidesUsed.length - 2}` : slidesUsed.join('·')}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
