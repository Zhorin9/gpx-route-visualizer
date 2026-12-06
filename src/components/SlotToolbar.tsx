import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Button from './ui/Button'
import { IconClose, IconMinus, IconPlus, IconReplace, IconTrash, IconType, IconFit } from './icons'
import { usePanorama, useRibbon, useSlideBox, useSlideSlots } from '../store/selectors'
import { intoBox } from '../utils/wrappers'
import { useAppStore } from '../store/useAppStore'
import { FORMATS } from '../core/formats/registry'
import { clamp } from '../utils/math'
import { zoomedBy } from '../utils/image'
import { slideCollage } from '../utils/layouts'
import LayerButtons from './LayerButtons'


export default function SlotToolbar({ previewScale }: { previewScale: number }) {
  const selection = useAppStore((s) => s.selection)
  // The bar's own width, measured: its buttons change with the slot.
  const barRef = useRef<HTMLDivElement>(null)
  const [barW, setBarW] = useState(330)
  useLayoutEffect(() => {
    const width = barRef.current?.offsetWidth
    if (width && Math.abs(width - barW) > 1) setBarW(width)
  })
  const assignment = useAppStore((s) =>
    s.selection?.kind === 'slot' ? s.slides[s.selection.slide]?.slots[s.selection.index] : undefined,
  )
  const fit = useAppStore((s) => s.collage.fit)
  const framed = useAppStore((s) => slideCollage(s.collage, s, s.selection?.kind === 'slot' ? s.selection.slide : -1).frame.enabled)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const requestPhoto = useAppStore((s) => s.requestPhoto)
  const resetSlotCrop = useAppStore((s) => s.resetSlotCrop)
  const updateSlot = useAppStore((s) => s.updateSlot)
  const clearSlot = useAppStore((s) => s.clearSlot)
  const addCaption = useAppStore((s) => s.addCaption)
  const select = useAppStore((s) => s.select)
  const panorama = usePanorama()
  // Slides side by side on screen: a ribbon, or a series shown whole. Otherwise only the selected slide is in view.
  const ribbon = useRibbon()
  const wholeCarousel = useAppStore((s) => s.wholeCarousel)
  const sideBySide = ribbon || wholeCarousel
  const slideCount = useAppStore((s) => s.slides.length)
  const slots = useSlideSlots(selection?.kind === 'slot' ? selection.slide : 0)
  const box = useSlideBox(selection?.kind === 'slot' ? selection.slide : 0)
  const { t } = useTranslation()

  if (selection?.kind !== 'slot') return null
  const own = slots[selection.index]
  if (!own) return null
  // Under a wrapper the slot is drawn smaller, inside its slide's box.
  const { w, h } = FORMATS[aspectKey]
  const scale = box ? box.w / w : 1
  const centre = box ? intoBox(box, w, h, own.x + own.w / 2, own.y + own.h / 2) : { x: own.x + own.w / 2, y: own.y + own.h / 2 }
  const slot = { ...own, x: centre.x - (own.w * scale) / 2, y: centre.y - (own.h * scale) / 2, w: own.w * scale, h: own.h * scale }

  const rad = (slot.rotation * Math.PI) / 180
  const bh = Math.abs(slot.w * Math.sin(rad)) + Math.abs(slot.h * Math.cos(rad))
  // Keep the bar inside the frames (the slides sit side by side); wider than them, it centres on them.
  const frameW = FORMATS[aspectKey].w * previewScale * (panorama ? slideCount : 1)
  const slideW = FORMATS[aspectKey].w * previewScale
  const from = sideBySide ? 0 : selection.slide * slideW
  const to = sideBySide ? slideW * slideCount : from + slideW
  const half = barW / 2 + 4
  const wanted = (slot.x + slot.w / 2) * previewScale + selection.slide * frameW
  const cx = half * 2 >= to - from ? (from + to) / 2 : clamp(wanted, from + half, to - half)
  const top = (slot.y + slot.h / 2 - bh / 2) * previewScale
  const bottom = top + bh * previewScale
  const above = top >= 52
  const style = { left: cx, top: above ? top - 10 : bottom + 10, transform: above ? 'translate(-50%, -100%)' : 'translateX(-50%)' }
  const { slide, index } = selection
  const zoom = assignment?.zoom ?? 1
  const canCrop = fit === 'cover'
  const canCaption = !panorama && (slot.kind === 'framed' || framed)

  return (
    <div ref={barRef} className="slot-toolbar" style={style} role="toolbar" aria-label={t('slotToolbar.toolbar')}>
      <Button size="sm" variant="ghost" icon={<IconReplace />} onClick={() => requestPhoto({ slide, index })}>
        {assignment ? t('slotToolbar.replace') : t('slotToolbar.addPhoto')}
      </Button>
      {assignment && (
        <>
          {canCrop && (
            <>
              <Button size="sm" variant="ghost" icon={<IconFit />} onClick={() => resetSlotCrop(slide, index)}>
                {t('slotToolbar.fit')}
              </Button>
              <span className="slot-toolbar-sep" />
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('slotToolbar.zoomOut')}
                disabled={zoom <= 1}
                onClick={() => updateSlot(slide, index, { zoom: zoomedBy(zoom, -1) })}
              >
                <IconMinus />
              </Button>
              <span className="slot-toolbar-zoom">{Math.round(zoom * 100)}%</span>
              <Button
                size="icon"
                variant="ghost"
                aria-label={t('slotToolbar.zoomIn')}
                disabled={zoom >= 4}
                onClick={() => updateSlot(slide, index, { zoom: zoomedBy(zoom, 1) })}
              >
                <IconPlus />
              </Button>
              <span className="slot-toolbar-sep" />
            </>
          )}
          {canCaption && (
            <Button size="sm" variant="ghost" icon={<IconType />} onClick={() => addCaption(slide, index)}>
              {t('slotToolbar.caption')}
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={<IconTrash />} title={t('slotToolbar.removePhotoHint')} onClick={() => clearSlot(slide, index)}>
            {t('slotToolbar.removePhoto')}
          </Button>
        </>
      )}
      {slot.kind === 'framed' && (
        <>
          <span className="slot-toolbar-sep" />
          <LayerButtons />
        </>
      )}
      <span className="slot-toolbar-sep" />
      <Button size="icon" variant="ghost" aria-label={t('slotToolbar.closeBar')} title={t('slotToolbar.close')} onClick={() => select(null)}>
        <IconClose />
      </Button>
    </div>
  )
}
