import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import Segmented from '../ui/Segmented'
import SliderField from './SliderField'
import ColorField from './ColorField'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '../../store/useAppStore'
import { FORMATS } from '../../core/formats/registry'
import useWarpedLine from '../../hooks/useWarpedLine'
import { konvaFontStyle, fontWeight, hasBold } from '../../utils/fonts'
import { measureTextWidth } from '../../utils/measureText'
import { displayText } from '../../utils/title'
import { DEFAULT_FILL, defaultFillPhoto, placePhoto, visibleWindow, type Size } from '../../utils/photoFill'
import type { PhotoFill, TextNode, TextWarp } from '../../types'

const STRAIGHT: TextWarp = { kind: 'wave', amount: 0 }
const THIN_WEIGHT = 600
const SMALL_SIZE = 40
const KEY_STEP = 0.02

type Props = { node: TextNode; update: (patch: Partial<TextNode>) => void }

export default function PhotoFillField({ node, update }: Props) {
  const { t } = useTranslation()
  const photos = useAppStore((s) => s.photos)
  const onSlide = useAppStore(
    useShallow((s) => {
      const index = Math.min(s.slides.length - 1, Math.max(0, Math.floor(node.x / FORMATS[s.aspectKey].w)))
      return Object.values(s.slides[index]?.slots ?? {}).map((a) => a.photoId)
    }),
  )
  const box = useTextBox(node)
  const fill = node.photoFill
  const photo = fill ? photos.find((p) => p.id === fill.photoId) : undefined

  function setMode(mode: 'color' | 'photo') {
    if (mode === 'color') return update({ photoFill: undefined })
    const photoId = defaultFillPhoto(photos, onSlide)
    if (photoId != null) update({ photoFill: { photoId, ...DEFAULT_FILL } })
  }

  const setFill = (patch: Partial<PhotoFill>) => fill && update({ photoFill: { ...fill, ...patch } })
  // Single-weight fonts are left alone: the heavy display ones need no hint and the rest can't be bolded.
  const thin = hasBold(node.fontFamily) && fontWeight(node.fontFamily, node.bold) < THIN_WEIGHT
  const small = node.fontSize < SMALL_SIZE

  return (
    <>
      <Segmented
        label={t('textEditor.fill')}
        showLabel
        value={fill ? 'photo' : 'color'}
        onChange={setMode}
        options={[
          { value: 'color', label: t('textEditor.fillColor') },
          { value: 'photo', label: t('textEditor.fillPhoto'), disabled: photos.length === 0 },
        ]}
      />
      {!fill && photos.length === 0 && <p className="hint">{t('textEditor.fillNoPhotos')}</p>}
      {!fill && <ColorField label={t('textEditor.color')} value={node.color} onChange={(color) => update({ color })} />}
      {fill && (
        <>
          {photo ? (
            <CropFrame thumb={photo.thumb} img={{ w: photo.image.width, h: photo.image.height }} box={box} fill={fill} onChange={setFill} />
          ) : (
            <p className="hint">{t('textEditor.fillGone')}</p>
          )}
          {photos.length > 1 && (
            <div className="field">
              <span className="field-label">{t('textEditor.fillChoose')}</span>
              <div className="fill-photos" role="radiogroup" aria-label={t('textEditor.fillChoose')}>
                {photos.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={p.id === fill.photoId}
                    aria-label={p.name}
                    title={p.name}
                    className={p.id === fill.photoId ? 'fill-photo active' : 'fill-photo'}
                    onClick={() => setFill({ photoId: p.id, ...DEFAULT_FILL })}
                  >
                    <img src={p.thumb} alt="" />
                  </button>
                ))}
              </div>
            </div>
          )}
          <SliderField
            label={t('textEditor.fillZoom')}
            unit="×"
            min={1}
            max={3}
            step={0.1}
            value={fill.zoom}
            defaultValue={1}
            onChange={(zoom) => setFill({ zoom })}
          />
          {thin && <p className="hint">{t('textEditor.fillThinHint')}</p>}
          {small && !thin && <p className="hint">{t('textEditor.fillSmallHint')}</p>}
          {!node.outlineEnabled && <p className="hint">{t('textEditor.fillOutlineHint')}</p>}
        </>
      )}
    </>
  )
}

function useTextBox(node: TextNode): Size {
  const text = displayText(node)
  const fontStyle = konvaFontStyle(node.fontFamily, { bold: node.bold, italic: node.italic })
  const line = useWarpedLine(node, node.warp ? text : '', node.warp ?? STRAIGHT, node.fontSize, fontStyle)
  if (node.warp) return { w: line.width, h: line.height }
  const lines = text.split('\n')
  const w = Math.max(1, ...lines.map((l) => measureTextWidth(l, node.fontFamily, node.fontSize, fontStyle) + [...l].length * node.letterSpacing))
  return { w, h: lines.length * node.fontSize }
}

function CropFrame({ thumb, img, box, fill, onChange }: { thumb: string; img: Size; box: Size; fill: PhotoFill; onChange: (patch: Partial<PhotoFill>) => void }) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null)
  const win = visibleWindow(box, img, fill)

  // Store the clamped point, so dragging past an edge doesn't build up a lead to walk back.
  function moveTo(x: number, y: number) {
    const p = placePhoto(box, img, { ...fill, x, y })
    onChange({ x: p.cx, y: p.cy })
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = placePhoto(box, img, fill)
    drag.current = { px: e.clientX, py: e.clientY, x: p.cx, y: p.cy }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const start = drag.current
    const rect = ref.current?.getBoundingClientRect()
    if (!start || !rect) return
    moveTo(start.x + (e.clientX - start.px) / rect.width, start.y + (e.clientY - start.py) / rect.height)
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!d) return
    e.preventDefault()
    const p = placePhoto(box, img, fill)
    moveTo(p.cx + d[0] * KEY_STEP, p.cy + d[1] * KEY_STEP)
  }

  return (
    <div className="field">
      <span className="field-label">{t('textEditor.fillCrop')}</span>
      <div
        className="fill-crop"
        ref={ref}
        style={{ aspectRatio: `${img.w} / ${img.h}` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <img src={thumb} alt="" draggable={false} />
        <div
          className="fill-crop-frame"
          role="slider"
          tabIndex={0}
          aria-label={t('textEditor.fillCropHint')}
          aria-valuetext={`${Math.round(win.x * 100)}%, ${Math.round(win.y * 100)}%`}
          style={{ left: `${win.x * 100}%`, top: `${win.y * 100}%`, width: `${win.w * 100}%`, height: `${win.h * 100}%` }}
          onKeyDown={onKeyDown}
        />
      </div>
      <p className="hint">{t('textEditor.fillCropHint')}</p>
    </div>
  )
}
