import { useTranslation } from 'react-i18next'
import Button from '../ui/Button'
import Section from '../ui/Section'
import Segmented from '../ui/Segmented'
import SliderField from '../fields/SliderField'
import { IconImage, IconReset, IconType, IconUpload } from '../icons'
import { FocusBar, FocusHead, Contours } from './Focus'
import { CROP_OPTIONS } from './cropOptions'
import { usePanorama, useSlideSlots } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import useTripSource from '../../features/days/useTripSource'
import { photoUsage } from '../../features/session/model'
import { containLayout, coverLayout } from '../../utils/image'
import { slideCollage } from '../../utils/layouts'
import type { Photo, SlotAssignment, SlotCrop } from '../../types'

const SPECIMEN_W = 268
const SPECIMEN_H = 132
const MAX_ZOOM = 400

// The photo as its frame shows it: the same crop, zoom and shift, laid on the map paper like a print.
function SlotSpecimen({ photo, assignment, crop, w, h }: { photo?: Photo; assignment?: SlotAssignment; crop: SlotCrop; w: number; h: number }) {
  const { t } = useTranslation()
  const scale = Math.min(SPECIMEN_W / w, SPECIMEN_H / h)
  const box = { width: Math.round(w * scale), height: Math.round(h * scale) }
  let image = null
  if (photo && assignment) {
    const { width: iw, height: ih } = photo.image
    const at = crop === 'fit' ? containLayout(iw, ih, w, h) : coverLayout(iw, ih, w, h, assignment.zoom, assignment.offsetX, assignment.offsetY)
    image = <img src={photo.thumb} alt="" draggable={false} style={{ left: at.x * scale, top: at.y * scale, width: at.width * scale, height: at.height * scale }} />
  }
  return (
    <div className="specimen is-photo" aria-hidden="true">
      <Contours />
      <span className={image ? 'slot-specimen' : 'slot-specimen is-empty'} style={box}>
        {image ?? (
          <span className="slot-specimen-empty">
            <IconImage />
            {t('slotFocus.empty')}
          </span>
        )}
      </span>
      <span className="specimen-tag">
        {Math.round(w)}×{Math.round(h)}
      </span>
    </div>
  )
}

// The library as a strip to pick from: one click puts the photo in this frame.
function SlotLibrary({ slide, index, current }: { slide: number; index: number; current?: number }) {
  const { t } = useTranslation()
  const photos = useAppStore((s) => s.photos)
  const slides = useAppStore((s) => s.slides)
  const trip = useTripSource()
  const assignPhoto = useAppStore((s) => s.assignPhoto)
  const requestPhoto = useAppStore((s) => s.requestPhoto)
  const usage = photoUsage(slides, trip)
  const usable = photos.filter((p) => !p.missing)
  return (
    <Section title={current === undefined ? t('slotFocus.choose') : t('slotFocus.replace')}>
      {usable.length > 0 && (
        <ul className="slot-library" aria-label={t('slotToolbar.trayTitle')}>
          {usable.map((photo) => {
            const here = photo.id === current
            const used = usage.get(photo.id)?.slides ?? []
            return (
              <li key={photo.id}>
                <button
                  type="button"
                  className={here ? 'slot-library-photo here' : 'slot-library-photo'}
                  aria-label={here ? t('slotToolbar.trayHere', { name: photo.name }) : photo.name}
                  aria-current={here || undefined}
                  title={photo.name}
                  onClick={() => !here && assignPhoto(slide, index, photo.id)}
                >
                  <img src={photo.thumb} alt="" draggable={false} />
                  {used.length > 0 && !here && <span className="slot-library-used">{used.slice(0, 2).join('·')}</span>}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <Button size="sm" variant="ghost" icon={<IconUpload />} onClick={() => requestPhoto({ slide, index, disk: true })}>
        {t('slotToolbar.fromDisk')}
      </Button>
    </Section>
  )
}

// `inline`: folded out above the tab's pages instead of taking the tab.
export default function SlotFocus({ slide, index, inline = false }: { slide: number; index: number; inline?: boolean }) {
  const { t } = useTranslation()
  const slots = useSlideSlots(slide)
  const own = slots[index]
  const assignment = useAppStore((s) => s.slides[slide]?.slots[index])
  const photo = useAppStore((s) => s.photos.find((p) => p.id === assignment?.photoId))
  const fit = useAppStore((s) => s.collage.fit)
  const framed = useAppStore((s) => slideCollage(s.collage, s, slide).frame.enabled)
  const slideCount = useAppStore((s) => s.slides.length)
  const clearSlot = useAppStore((s) => s.clearSlot)
  const setCrop = useAppStore((s) => s.setCrop)
  const updateSlot = useAppStore((s) => s.updateSlot)
  const resetSlotCrop = useAppStore((s) => s.resetSlotCrop)
  const addCaption = useAppStore((s) => s.addCaption)
  const panorama = usePanorama()
  if (!own) return null

  const crop: SlotCrop = assignment?.crop ?? (fit === 'contain' ? 'fit' : 'manual')
  const size = photo?.source ?? photo?.image
  const resolution = size && `${size.width}×${size.height}`
  const meta = [
    slots.length > 1 ? t('slotFocus.frameOf', { n: index + 1, count: slots.length }) : t('slotFocus.frame'),
    slideCount > 1 && !panorama && t('slotFocus.slide', { n: slide + 1 }),
    photo?.name,
    resolution,
  ]
    .filter(Boolean)
    .join(' · ')
  const canCaption = !panorama && (own.kind === 'framed' || framed)
  const target = { slide, index }

  return (
    <div className={inline ? 'legend-inline slot-inline' : 'element-focus'} role={inline ? 'region' : undefined}>
      <FocusBar
        inline={inline}
        backLabel={t('mediaTab.pagePhotos')}
        backTitle={t('slotFocus.back')}
        onDelete={assignment && (() => clearSlot(slide, index))}
        deleteLabel={t('slotToolbar.removePhoto')}
        deleteTitle={t('slotToolbar.removePhotoHint')}
      />
      <FocusHead meta={meta}>
        <SlotSpecimen photo={photo} assignment={assignment} crop={crop} w={own.w} h={own.h} />
      </FocusHead>

      <div className="focus-page">
        {assignment && (
          <Section>
            <Segmented label={t('slotFocus.crop')} showLabel value={crop} options={CROP_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))} onChange={(next) => setCrop(next, target)} />
            {crop === 'manual' && (
              <>
                <SliderField label={t('slotFocus.zoom')} unit="%" min={100} max={MAX_ZOOM} step={10} value={Math.round(assignment.zoom * 100)} defaultValue={100} onChange={(v) => updateSlot(slide, index, { zoom: v / 100 })} />
                <p className="hint">{t('mediaTab.cropManualHint')}</p>
                <div className="focus-aside">
                  <Button size="sm" variant="ghost" icon={<IconReset />} onClick={() => resetSlotCrop(slide, index)}>
                    {t('slotFocus.recenter')}
                  </Button>
                </div>
              </>
            )}
            {crop === 'fit' && <p className="hint">{t('mediaTab.containHint')}</p>}
          </Section>
        )}

        <SlotLibrary slide={slide} index={index} current={assignment?.photoId} />

        {assignment && canCaption && (
          <Section title={t('slotFocus.captionTitle')}>
            <div className="focus-aside">
              <Button size="sm" icon={<IconType />} onClick={() => addCaption(slide, index)}>
                {t('slotFocus.addCaption')}
              </Button>
            </div>
          </Section>
        )}
      </div>
    </div>
  )
}
