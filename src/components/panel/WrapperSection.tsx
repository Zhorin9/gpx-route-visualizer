import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Landscape } from './LayoutGlyph'
import CheckboxField from '../fields/CheckboxField'
import Section from '../ui/Section'
import { FORMATS } from '../../core/formats/registry'
import { useActiveSlide, useRibbon } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { slideNumbers } from '../../utils/series'
import { contentBox, postmarkSpot, WRAPPER_OPTIONS } from '../../utils/wrappers'
import { targetsOnSlide } from '../../core/canvas/snapDrag'
import type { Wrapper, WrapperId } from '../../types'
import './WrapperSection.css'

const GLYPH_W = 44

// A wrapper drawn like the layout symbols: the photo as a small landscape, placed where this wrapper puts it, on
// its paper, with what makes it this wrapper: the writing lines of a postcard, a stamp's teeth, the postmark's
// rings, the ticket's tear line, the album print lying at its angle.
function WrapperGlyph({ id, ratio, fields }: { id: WrapperId; ratio: number; fields: Wrapper['fields'] }) {
  const uid = useId().replace(/:/g, '')
  const w = GLYPH_W
  const h = Math.round(w / ratio)
  const full = id === 'none' || id === 'postmark'
  const box = full ? { x: 0, y: 0, w, h, rotation: 0 } : contentBox(id, w, h, fields)
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const turn = box.rotation ? `rotate(${box.rotation} ${cx} ${cy})` : undefined
  const below = box.y + box.h
  return (
    <svg className="wrapper-glyph" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <defs>
        <clipPath id={uid}>
          <rect x={box.x} y={box.y} width={box.w} height={box.h} />
        </clipPath>
      </defs>
      {id === 'album' ? (
        <rect className="wrapper-glyph-page" width={w} height={h} />
      ) : (
        !full && <rect className="wrapper-glyph-paper" width={w} height={h} />
      )}
      {id === 'stamp' && <rect className="wrapper-glyph-teeth" x={0.5} y={0.5} width={w - 1} height={h - 1} />}
      <g transform={turn}>
        {id === 'album' && (
          <>
            <rect className="layout-glyph-shadow" x={box.x - 1.5} y={box.y - 1.5} width={box.w + 3} height={box.h + 4.5} transform="translate(0.8 1.2)" />
            <rect className="wrapper-glyph-paper" x={box.x - 1.5} y={box.y - 1.5} width={box.w + 3} height={box.h + 4.5} />
          </>
        )}
        <Landscape box={box} index={0} clip={uid} />
      </g>
      {id === 'postcard' && (
        <path className="wrapper-glyph-ink" d={`M${box.x + 3} ${below + (h - below) * 0.4} h${w * 0.45} M${box.x + 3} ${below + (h - below) * 0.7} h${w * 0.3}`} />
      )}
      {id === 'ticket' && (
        <>
          <path className="wrapper-glyph-tear" d={`M2 ${below + 1} H${w - 2}`} />
          <circle className="wrapper-glyph-notch" cx={0} cy={below + 1} r={2.5} />
          <circle className="wrapper-glyph-notch" cx={w} cy={below + 1} r={2.5} />
          <path className="wrapper-glyph-ink" d={`M5 ${below + (h - below) * 0.6} h${w * 0.4}`} />
        </>
      )}
      {id === 'postmark' && (
        <g className="wrapper-glyph-postmark">
          <circle cx={w * 0.7} cy={h * 0.2} r={w * 0.15} />
          <path d={`M${w * 0.2} ${h * 0.14} q3 -2 6 0 t6 0 t6 0 M${w * 0.2} ${h * 0.24} q3 -2 6 0 t6 0 t6 0`} />
        </g>
      )}
    </svg>
  )
}

export default function WrapperSection() {
  const { t } = useTranslation()
  const wrapper = useAppStore((s) => s.wrapper)
  const slides = useAppStore((s) => s.slides)
  const { w, h } = useAppStore((s) => FORMATS[s.aspectKey])
  const setWrapper = useAppStore((s) => s.setWrapper)
  const updateWrapper = useAppStore((s) => s.updateWrapper)
  const updateSlide = useAppStore((s) => s.updateSlide)
  const index = useActiveSlide()
  const panorama = useRibbon()
  const on = wrapper.id !== 'none'

  return (
    <Section title={t('wrapperSection.title')}>
      <div className="layout-grid" role="radiogroup" aria-label={t('wrapperSection.title')}>
        {WRAPPER_OPTIONS.map(({ id, label }) => (
          <button key={id} type="button" role="radio" aria-checked={wrapper.id === id} className={wrapper.id === id ? 'wrapper-option active' : 'wrapper-option'} onClick={() => (id === 'postmark' && wrapper.id !== 'postmark' ? setWrapper(id, postmarkSpot(targetsOnSlide(0, w), w, h)) : setWrapper(id))}>
            <WrapperGlyph id={id} ratio={w / h} fields={wrapper.fields} />
            {t(label)}
          </button>
        ))}
      </div>
      {wrapper.id === 'postmark' && (
        <>
          <CheckboxField label={t('wrapperSection.allSlides')} checked={wrapper.postmark.all} onChange={(all) => updateWrapper({ postmark: { all } })} />
          <p className="hint">{t('wrapperSection.postmarkHint')}</p>
        </>
      )}
      {on && panorama && wrapper.id !== 'postmark' && <p className="hint">{t('wrapperSection.panoramaHint')}</p>}
      {on && slides.length > 1 && !panorama && (
        <CheckboxField
          label={t('wrapperSection.offOnSlide', { n: slideNumbers(slides)[index] ?? '—' })}
          checked={!!slides[index].wrapperOff}
          onChange={(off) => updateSlide(index, { wrapperOff: off || undefined })}
        />
      )}
      <p className="hint">{t('wrapperSection.fieldsHint')}</p>
    </Section>
  )
}
