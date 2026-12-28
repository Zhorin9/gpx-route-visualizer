import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import CheckboxField from '../fields/CheckboxField'
import SelectField from '../fields/SelectField'
import SliderField from '../fields/SliderField'
import TextField from '../fields/TextField'
import Button from '../ui/Button'
import Dialog from '../ui/Dialog'
import Section from '../ui/Section'
import { IconCalendar } from '../icons'
import Segmented from '../ui/Segmented'
import useReceiptHead from '../../hooks/useReceiptHead'
import useSlideScene from '../../hooks/useSlideScene'
import { useActiveSlide } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { markerText } from '../drawSlide'
import { DEFAULT_FIGURES, FIGURE_LABELS, SUMMARY_FIGURES, applyTargets, figuresFromStats, isMoodSlide, isMountainSlide, isTerrainSlide, slideLabel, isPhotoSlide, overlaysOf, slideNumbers, slidePlace, type ApplyChoice, type PlaceSource } from '../../utils/series'
import { MountainSlideFields } from '../../features/scenery/panel/SlidePanels'
import MoodPanel from '../../features/mood/panel/MoodPanel'
import { CROP_OPTIONS } from './cropOptions'
import { RECEIPT_MAX_LINES } from '../../utils/receipt'
import { heroChoices, heroFigure } from '../../utils/heroFigure'
import { TERRAIN_MODEL_ON } from '../../features/terrain-element/on'
import SceneFields from '../../features/terrain-element/SceneFields'
import type { FigureSize, HeroAlign, MiniMap, ReceiptFont, ReceiptLine, PhotoSlide, ProfileSlide, SummarySlide, SummaryStyle } from '../../types'
import type { TKey } from '../../i18n'

const MINI_MAP_OPTIONS: { value: MiniMap; label: TKey }[] = [
  { value: 'off', label: 'thisSlideSection.off' },
  { value: 'corner', label: 'thisSlideSection.miniMapCorner' },
  { value: 'large', label: 'thisSlideSection.miniMapLarge' },
]

const MARKER_OPTIONS: { value: 'off' | 'on'; label: TKey }[] = [
  { value: 'off', label: 'thisSlideSection.off' },
  { value: 'on', label: 'thisSlideSection.marker' },
]

const SOURCE_LABELS: Record<PlaceSource, TKey> = { gps: 'thisSlideSection.sourceGps', time: 'thisSlideSection.sourceTime', manual: 'thisSlideSection.sourceManual' }

const SIZE_OPTIONS: { value: FigureSize; label: TKey }[] = [
  { value: 'small', label: 'thisSlideSection.sizeSmall' },
  { value: 'medium', label: 'thisSlideSection.sizeMedium' },
  { value: 'large', label: 'thisSlideSection.sizeLarge' },
]

function ApplyDialog({ index, onClose }: { index: number; onClose: () => void }) {
  const { t } = useTranslation()
  const slides = useAppStore((s) => s.slides)
  const applyToPhotoSlides = useAppStore((s) => s.applyToPhotoSlides)
  const [choice, setChoice] = useState<ApplyChoice>({ miniMap: true, marker: true, crop: false })
  const slide = slides[index]
  const overlays = overlaysOf(slide)
  const crop = slide.slots[0]?.crop ?? 'fill'
  const count = applyTargets(slides, index).length

  return (
    <Dialog title={t('thisSlideSection.applyTitle')} onClose={onClose}>
      <CheckboxField
        label={t('thisSlideSection.applyMiniMap', { value: t(MINI_MAP_OPTIONS.find((o) => o.value === overlays.miniMap)!.label).toLowerCase() })}
        checked={choice.miniMap}
        onChange={(miniMap) => setChoice({ ...choice, miniMap })}
      />
      <CheckboxField
        label={t('thisSlideSection.applyMarker', { value: overlays.marker ? t('thisSlideSection.onShort') : t('thisSlideSection.offShort') })}
        checked={choice.marker}
        onChange={(marker) => setChoice({ ...choice, marker })}
      />
      <CheckboxField
        label={t('thisSlideSection.applyCrop', { value: t(CROP_OPTIONS.find((o) => o.value === crop)!.label).toLowerCase() })}
        checked={choice.crop}
        onChange={(on) => setChoice({ ...choice, crop: on })}
      />
      <p className="hint">{t('thisSlideSection.applyHint', { count })}</p>
      <div className="dialog-actions">
        <Button variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          variant="primary"
          disabled={!count || !(choice.miniMap || choice.marker || choice.crop)}
          onClick={() => {
            applyToPhotoSlides(index, choice)
            onClose()
          }}
        >
          {t('thisSlideSection.applyTo', { n: count })}
        </Button>
      </div>
    </Dialog>
  )
}

function PhotoSlideFields({ slide, index }: { slide: PhotoSlide; index: number }) {
  const { t } = useTranslation()
  const updateSlide = useAppStore((s) => s.updateSlide)
  const { route, photos, units } = useSlideScene()
  const clocks = useAppStore((s) => s.cameraClocks)
  const [applying, setApplying] = useState(false)
  const place = slidePlace(slide, photos, route?.points ?? null, clocks)
  const overlays = overlaysOf(slide)
  const photo = photos.get(slide.slots[0]?.photoId ?? -1)
  const crop = slide.slots[0]?.crop ?? 'fill'

  return (
    <>
      {photo && (
        <div className="slide-photo-row">
          <span>{photo.name}</span>
          <span className="text-muted">{place && route ? `${markerText(route, place.index, units)} · ${t(SOURCE_LABELS[place.source])}` : t('thisSlideSection.noPlace')}</span>
        </div>
      )}
      <Segmented
        label={t('thisSlideSection.crop')}
        showLabel
        value={crop}
        options={CROP_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
        onChange={(c) => updateSlide(index, { slots: Object.fromEntries(Object.entries(slide.slots).map(([k, a]) => [k, { ...a, crop: c }])) })}
      />
      {route ? (
        <>
          <SliderField
            label={t('thisSlideSection.placeOnRoute')}
            unit={units === 'imperial' ? 'mi' : 'km'}
            min={0}
            max={Math.round(route.totalKm * 10) / 10}
            step={0.1}
            value={Math.round(route.cumKm[place?.index ?? 0] * 10) / 10}
            onChange={(km) => updateSlide(index, { place: firstIndexAtKm(route.cumKm, km) })}
          />
          {slide.place != null ? (
            <button type="button" className="link-btn" onClick={() => updateSlide(index, { place: undefined })}>
              {t('thisSlideSection.backToExif')}
            </button>
          ) : (
            !place && <p className="hint">{t('thisSlideSection.noMatchHint')}</p>
          )}
        </>
      ) : (
        <p className="hint">{t('thisSlideSection.needsRouteHint')}</p>
      )}
      <fieldset className="panel-fieldset" disabled={!place}>
        <Segmented
          label={t('thisSlideSection.miniMap')}
          showLabel
          value={overlays.miniMap}
          options={MINI_MAP_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
          onChange={(miniMap) => updateSlide(index, { overlays: { ...overlays, miniMap } })}
        />
        <Segmented
          label={t('thisSlideSection.kmAndElevation')}
          showLabel
          value={overlays.marker ? 'on' : 'off'}
          options={MARKER_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
          onChange={(v) => updateSlide(index, { overlays: { ...overlays, marker: v === 'on' } })}
        />
      </fieldset>
      <Button block onClick={() => setApplying(true)}>
        {t('thisSlideSection.applyToAll')}
      </Button>
      {applying && <ApplyDialog index={index} onClose={() => setApplying(false)} />}
    </>
  )
}

function firstIndexAtKm(cumKm: Float64Array, km: number): number {
  let lo = 0
  let hi = cumKm.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (cumKm[mid] < km) lo = mid + 1
    else hi = mid
  }
  return lo
}

const STYLE_OPTIONS: { value: SummaryStyle; label: TKey }[] = [
  { value: 'figures', label: 'thisSlideSection.styleFigures' },
  { value: 'receipt', label: 'thisSlideSection.styleReceipt' },
  { value: 'hero', label: 'thisSlideSection.styleHero' },
  { value: 'days', label: 'thisSlideSection.styleDays' },
]

const ALIGN_OPTIONS: { value: HeroAlign; label: TKey }[] = [
  { value: 'center', label: 'thisSlideSection.alignCenter' },
  { value: 'left', label: 'thisSlideSection.alignLeft' },
]

function HeroFields({ slide, index }: { slide: SummarySlide; index: number }) {
  const { t } = useTranslation()
  const updateSlide = useAppStore((s) => s.updateSlide)
  const { route } = useSlideScene()
  const figure = heroFigure(slide, !!route)
  const custom = figure === 'custom'
  return (
    <>
      <SelectField
        label={t('thisSlideSection.heroFigure')}
        value={figure}
        options={heroChoices(slide, !!route).map((value) => ({ value, label: t(value === 'custom' ? 'thisSlideSection.heroCustom' : FIGURE_LABELS[value]) }))}
        onChange={(heroFigure) => updateSlide(index, { heroFigure })}
      />
      {custom && (
        <>
          <TextField label={t('thisSlideSection.heroValue')} value={slide.heroValue ?? ''} placeholder={t('thisSlideSection.heroValuePlaceholder')} onChange={(heroValue) => updateSlide(index, { heroValue })} />
          <TextField label={t('thisSlideSection.heroUnit')} value={slide.heroUnit ?? ''} placeholder={t('thisSlideSection.heroUnitPlaceholder')} onChange={(heroUnit) => updateSlide(index, { heroUnit })} />
        </>
      )}
      <TextField
        label={t('thisSlideSection.heroLabel')}
        value={slide.heroLabel ?? ''}
        placeholder={custom ? t('thisSlideSection.heroLabelPlaceholder') : t(FIGURE_LABELS[figure])}
        onChange={(heroLabel) => updateSlide(index, { heroLabel })}
      />
      <TextField label={t('thisSlideSection.heroCaption')} value={slide.heroCaption ?? ''} placeholder={t('thisSlideSection.heroCaptionPlaceholder')} onChange={(heroCaption) => updateSlide(index, { heroCaption })} />
      <Segmented
        label={t('thisSlideSection.heroAlign')}
        showLabel
        value={slide.heroAlign ?? 'center'}
        options={ALIGN_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
        onChange={(heroAlign) => updateSlide(index, { heroAlign })}
      />
    </>
  )
}

const RECEIPT_FONT_OPTIONS: { value: ReceiptFont; label: TKey }[] = [
  { value: 'mono', label: 'thisSlideSection.fontMono' },
  { value: 'project', label: 'thisSlideSection.fontProject' },
]

function ReceiptFields({ slide, index }: { slide: SummarySlide; index: number }) {
  const { t } = useTranslation()
  const updateSlide = useAppStore((s) => s.updateSlide)
  const automaticHead = useReceiptHead()
  const lines = slide.receiptLines ?? []
  const setLines = (next: ReceiptLine[]) => updateSlide(index, { receiptLines: next })
  return (
    <>
      <TextField label={t('thisSlideSection.receiptHead')} value={slide.receiptHead ?? ''} placeholder={automaticHead} onChange={(receiptHead) => updateSlide(index, { receiptHead })} />
      <CheckboxField label={t('thisSlideSection.receiptFromStats')} checked={!!slide.receiptFromStats} onChange={(receiptFromStats) => updateSlide(index, { receiptFromStats })} />
      <span className="field-label">{t('thisSlideSection.receiptLines')}</span>
      {lines.map((line, i) => (
        <Fragment key={i}>
          <TextField label={t('thisSlideSection.lineLabel')} value={line.label} onChange={(label) => setLines(lines.map((l, j) => (j === i ? { ...l, label } : l)))} />
          <TextField label={t('thisSlideSection.lineValue')} value={line.value} onChange={(value) => setLines(lines.map((l, j) => (j === i ? { ...l, value } : l)))} />
          <Button variant="ghost" onClick={() => setLines(lines.filter((_, j) => j !== i))}>
            {t('thisSlideSection.removeLine')}
          </Button>
        </Fragment>
      ))}
      {lines.length < RECEIPT_MAX_LINES ? (
        <Button block onClick={() => setLines([...lines, { label: '', value: '' }])}>
          {t('thisSlideSection.addLine')}
        </Button>
      ) : (
        <p className="hint">{t('thisSlideSection.linesFull', { max: RECEIPT_MAX_LINES })}</p>
      )}
      <TextField label={t('thisSlideSection.receiptTotal')} value={slide.receiptTotal ?? ''} placeholder={t('receipt.totalDefault')} onChange={(receiptTotal) => updateSlide(index, { receiptTotal })} />
      <Segmented
        label={t('thisSlideSection.receiptFont')}
        showLabel
        value={slide.receiptFont ?? 'mono'}
        options={RECEIPT_FONT_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
        onChange={(receiptFont) => updateSlide(index, { receiptFont })}
      />
    </>
  )
}

function SummaryFields({ slide, index }: { slide: SummarySlide; index: number }) {
  const { t } = useTranslation()
  const setActiveTab = useAppStore((s) => s.setActiveTab)
  const updateSlide = useAppStore((s) => s.updateSlide)
  const figures = slide.figures ?? DEFAULT_FIGURES
  const style = slide.summaryStyle ?? 'figures'
  const statsHaveFigures = useAppStore((s) => figuresFromStats(s.statsContent.order.filter((key) => s.statsContent.visible[key])).length > 0)
  const fromStats = style === 'receipt' && !!slide.receiptFromStats
  // A receipt taken from the stats header has its numbers there, not in these checkboxes; a header with
  // no numbers in it falls back to them.
  const ownFigures = style !== 'hero' && style !== 'days' && (!fromStats || !statsHaveFigures)
  return (
    <>
      <Segmented
        label={t('thisSlideSection.style')}
        showLabel
        pairs
        value={style}
        options={STYLE_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
        onChange={(summaryStyle) => updateSlide(index, { summaryStyle })}
      />
      {style === 'days' && (
        <Button block icon={<IconCalendar />} onClick={() => setActiveTab('days')}>
          {t('thisSlideSection.setDays')}
        </Button>
      )}
      {style === 'receipt' && <ReceiptFields slide={slide} index={index} />}
      {style === 'hero' && <HeroFields slide={slide} index={index} />}
      {fromStats && !statsHaveFigures && <p className="hint">{t('thisSlideSection.statsNoFigures')}</p>}
      {ownFigures && (
        <>
          <span className="field-label">{t('thisSlideSection.figures')}</span>
          {SUMMARY_FIGURES.map((f) => (
            <CheckboxField
              key={f}
              label={t(FIGURE_LABELS[f])}
              checked={figures.includes(f)}
              onChange={(on) => updateSlide(index, { figures: SUMMARY_FIGURES.filter((x) => (x === f ? on : figures.includes(x))) })}
            />
          ))}
        </>
      )}
      {style === 'figures' && (
        <Segmented
          label={t('thisSlideSection.figureSize')}
          showLabel
          value={slide.figureSize ?? 'medium'}
          options={SIZE_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
          onChange={(figureSize) => updateSlide(index, { figureSize })}
        />
      )}
      {style === 'figures' && figures.length > 4 && <p className="hint">{t('thisSlideSection.figuresHint')}</p>}
      {style !== 'days' && <TextField label={t('thisSlideSection.question')} multiline value={slide.question ?? ''} placeholder={t('thisSlideSection.questionPlaceholder')} onChange={(question) => updateSlide(index, { question })} />}
    </>
  )
}

const PROFILE_OPTIONS: { value: NonNullable<ProfileSlide['profileStyle']>; label: TKey }[] = [
  { value: 'chart', label: 'scenery.chart' },
  { value: 'scenery', label: 'scenery.label' },
  { value: 'mood', label: 'mood.label' },
  ...(TERRAIN_MODEL_ON ? [{ value: 'terrain' as const, label: 'terrainModel.addLabel' as const }] : []),
]

export default function ThisSlideSection() {
  const { t } = useTranslation()
  const index = useActiveSlide()
  const slides = useAppStore((s) => s.slides)
  const mode = useAppStore((s) => s.mode)
  const updateSlide = useAppStore((s) => s.updateSlide)
  const duplicateSlide = useAppStore((s) => s.duplicateSlide)
  const { route } = useSlideScene()
  const slide = slides[index]
  const mountains = isMountainSlide(slide)
  const n = slideNumbers(slides)[index]
  const total = slideNumbers(slides).filter((x) => x != null).length

  return (
    <Section title={t('thisSlideSection.title', { name: slideLabel(slide, index, mode), n: n ?? '—', total })}>
      {isPhotoSlide(slide) && <PhotoSlideFields slide={slide} index={index} />}
      {slide.kind === 'profile' && (
        <>
          <Segmented
            label={t('scenery.show')}
            showLabel
            value={slide.profileStyle ?? 'chart'}
            options={PROFILE_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
            onChange={(profileStyle) => updateSlide(index, { profileStyle })}
          />
          {mountains ? (
            <MountainSlideFields slide={slide} index={index} />
          ) : isMoodSlide(slide) ? (
            <MoodPanel slide={slide} index={index} />
          ) : isTerrainSlide(slide) ? (
            <SceneFields sceneKey={slide.id} />
          ) : (
            <>
              <CheckboxField label={t('thisSlideSection.highlightClimb')} checked={slide.climb !== false} onChange={(climb) => updateSlide(index, { climb })} />
              {route?.hardestClimb == null && <p className="hint">{t('thisSlideSection.noClimb')}</p>}
            </>
          )}
        </>
      )}
      {slide.kind === 'summary' && <SummaryFields slide={slide} index={index} />}
      {!isPhotoSlide(slide) && !isTerrainSlide(slide) && <p className="hint">{t(mountains ? 'scenery.colorsHint' : 'thisSlideSection.styleHint')}</p>}
      <Button variant="ghost" onClick={() => duplicateSlide(index)}>
        {t('thisSlideSection.duplicate')}
      </Button>
    </Section>
  )
}
