import CameraClockSection from './CameraClockSection'
import { PAGE_LOOKS } from './pageLooks'
import { useState } from 'react'
import SliderField from '../fields/SliderField'
import ColorField from '../fields/ColorField'
import CheckboxField from '../fields/CheckboxField'
import Button from '../ui/Button'
import Section from '../ui/Section'
import Segmented from '../ui/Segmented'
import { IconChevron } from '../icons'
import { useActiveSlide, useHasPhotos, usePanorama, useRibbon, useSlideSlots } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { DEFAULT_COLLAGE } from '../../store/defaults'
import { FORMATS } from '../../core/formats/registry'
import { LAYOUTS, NO_PHOTO_LAYOUT, hasBackdrop, layoutDef, layoutFits, slideException, type LayoutDef } from '../../utils/layouts'
import { isPhotoSlide, slideKind } from '../../utils/series'
import ThisSlideSection from './ThisSlideSection'
import { CROP_OPTIONS } from './cropOptions'
import LayoutGlyph from './LayoutGlyph'
import PhotoPool from './PhotoPool'
import SlotFocus from './SlotFocus'
import useInlineEditing from '../../hooks/useInlineEditing'
import { MAX_SLIDES, MIN_CAROUSEL_SLIDES } from '../../store/defaults'
import type { CarouselKind, FrameKind, LayoutGroup, LayoutKey, Photo, SelectOption, Slide, SlotCrop } from '../../types'
import type { TKey } from '../../i18n'
import { useTranslation } from 'react-i18next'
import TornGlyph from '../../features/torn/panel/TornGlyph'
import { isTorn } from '../../core/torn/model'
import PhotoLookSection from './PhotoLookSection'
import './Photos.css'

const GROUP_OPTIONS: { value: LayoutGroup; label: TKey }[] = [
  { value: 'grid', label: 'mediaTab.groupGrid' },
  { value: 'creative', label: 'mediaTab.groupCreative' },
  { value: 'torn', label: 'mediaTab.groupTorn' },
]

const CAROUSEL_KIND_OPTIONS: { value: CarouselKind; label: TKey }[] = [
  { value: 'panorama', label: 'mediaTab.onePhoto' },
  { value: 'ribbon', label: 'mediaTab.photoPerSlide' },
  { value: 'slides', label: 'mediaTab.separateLayouts' },
]

const SLIDE_COUNT_OPTIONS: SelectOption<string>[] = Array.from({ length: MAX_SLIDES - MIN_CAROUSEL_SLIDES + 1 }, (_, i) => {
  const n = String(i + MIN_CAROUSEL_SLIDES)
  return { value: n, label: n }
})

const FRAME_OPTIONS: { value: FrameKind; label: TKey }[] = [
  { value: 'equal', label: 'mediaTab.frameEqual' },
  { value: 'polaroid', label: 'mediaTab.framePolaroid' },
]

const FIT_OPTIONS: { value: 'cover' | 'contain'; label: TKey }[] = [
  { value: 'cover', label: 'mediaTab.fitCover' },
  { value: 'contain', label: 'mediaTab.fitContain' },
]

const OUTPUT_OPTIONS: { value: 'single' | 'carousel'; label: TKey }[] = [
  { value: 'single', label: 'mediaTab.single' },
  { value: 'carousel', label: 'mediaTab.carousel' },
]

const PAGES = [
  { id: 'photos', label: 'mediaTab.pagePhotos' },
  { id: 'layout', label: 'mediaTab.pageLayout' },
  { id: 'finish', label: 'mediaTab.pageFinish' },
] as const

type PageId = (typeof PAGES)[number]['id']

const THUMB_W = 44
const THUMB_H = 56
const NOW_H = 104
const SUGGEST_H = 56
const SUGGESTIONS = 4

// The format's proportions inside a box of at most `maxW` wide and `h` tall.
function thumbSize(format: { w: number; h: number }, maxW: number, h: number) {
  const w = Math.min(maxW, Math.round((h * format.w) / format.h))
  return { w, h: Math.round((w * format.h) / format.w) }
}

function LayoutThumb({ def, active, size, onApply, onPreview }: { def: LayoutDef; size: { w: number; h: number }; active: boolean; onApply: () => void; onPreview: (on: boolean) => void }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      className={active ? 'layout-thumb active' : 'layout-thumb'}
      aria-pressed={active}
      onClick={onApply}
      onMouseEnter={() => onPreview(true)}
      onMouseLeave={() => onPreview(false)}
      onFocus={() => onPreview(true)}
      onBlur={() => onPreview(false)}
    >
      {isTorn(def.key) ? <TornGlyph layout={def.key} width={size.w} height={size.h} /> : <LayoutGlyph def={def} width={size.w} height={size.h} />}
      <span className="layout-thumb-label">{t(def.label)}</span>
    </button>
  )
}

// Layouts with as many frames as there are photos: two of the grids and two of the creative ones when both have
// them, the closest counts when there are not enough, one of each backdrop pair.
function suggestedLayouts(count: number, current: LayoutKey, format: { w: number; h: number }): LayoutDef[] {
  const distance = (l: LayoutDef) => Math.abs(l.cells.length - count)
  const fitting = LAYOUTS.filter((l) => l.key !== current && l.key !== NO_PHOTO_LAYOUT && layoutFits(l, format.w, format.h))
  const byGroup = (group: LayoutGroup) => fitting.filter((l) => l.group === group).sort((a, b) => distance(a) - distance(b))
  const picked: LayoutDef[] = []
  const take = (l: LayoutDef) => {
    if (picked.length >= SUGGESTIONS || picked.includes(l)) return
    if (l.backdropPair && picked.some((p) => p.key === l.backdropPair)) return
    picked.push(l)
  }
  const grids = byGroup('grid')
  const creative = byGroup('creative')
  grids.slice(0, 2).forEach(take)
  creative.slice(0, 2).forEach(take)
  ;[...grids, ...creative].sort((a, b) => distance(a) - distance(b)).forEach(take)
  return picked.sort((a, b) => distance(a) - distance(b))
}

// The photos a layout takes in order: the slide's own first, then the rest of the library.
function photoOrder(slide: Slide, photos: Photo[]): number[] {
  const placed = Object.keys(slide.slots).sort((a, b) => Number(a) - Number(b)).map((i) => slide.slots[Number(i)].photoId)
  return [...placed, ...photos.filter((p) => !p.missing && !placed.includes(p.id)).map((p) => p.id)]
}

// Open or folded while the app is open.
let allLayoutsOpen: boolean | null = null

function LayoutPicker() {
  const { t } = useTranslation()
  const slides = useAppStore((s) => s.slides)
  const photos = useAppStore((s) => s.photos)
  const setLayout = useAppStore((s) => s.setLayout)
  const setPreviewLayout = useAppStore((s) => s.setPreviewLayout)
  const setSlideBackdrop = useAppStore((s) => s.setSlideBackdrop)
  const assignPhoto = useAppStore((s) => s.assignPhoto)
  const updateTorn = useAppStore((s) => s.updateTorn)
  const collageMode = useAppStore((s) => s.mode === 'collage')
  const format = useAppStore((s) => FORMATS[s.aspectKey])
  const activeSlide = useActiveSlide()
  const slide = slides[activeSlide]
  const currentDef = layoutDef(slide.layoutKey)
  const usable = photos.filter((p) => !p.missing).length

  // The list opens on the applied layout's group, also when the layout changed elsewhere (another slide, a new split).
  const [picked, setPicked] = useState<{ layout: LayoutKey; group: LayoutGroup } | null>(null)
  const group = picked?.layout === slide.layoutKey ? picked.group : currentDef.group
  const setGroup = (g: LayoutGroup) => setPicked({ layout: slide.layoutKey, group: g })
  const isCreative = currentDef.group === 'creative'
  // The backdrop switch follows the applied creative layout; on a grid layout it only picks which creative list to show.
  // Starts as the other slides have it: a carousel of backdrop layouts opens its list on the backdrop variants.
  const [bgPicked, setBgPicked] = useState(() => slides.some((sl) => hasBackdrop(layoutDef(sl.layoutKey))))
  const bgOn = isCreative ? hasBackdrop(currentDef) : bgPicked
  const toggleBackdrop = (on: boolean) => {
    setBgPicked(on)
    if (isCreative) {
      setPreviewLayout(null)
      setSlideBackdrop(activeSlide, on)
    }
  }
  // Without photos there is nothing to suggest from: the whole list opens.
  const [open, setOpen] = useState(allLayoutsOpen ?? usable === 0)
  const toggleAll = () => {
    allLayoutsOpen = !open
    setOpen(!open)
  }

  const apply = (key: LayoutKey) => {
    setPreviewLayout(null)
    setLayout(activeSlide, key)
  }
  // A suggestion is picked for the photos there are: the frames it leaves empty take the library's other photos.
  const applySuggestion = (def: LayoutDef) => {
    const order = photoOrder(slide, photos)
    apply(def.key)
    const placed = useAppStore.getState().slides[activeSlide].slots
    def.cells.forEach((_, i) => {
      if (!placed[i] && order[i] !== undefined) assignPhoto(activeSlide, i, order[i])
    })
  }
  const preview = (key: LayoutKey) => (on: boolean) => setPreviewLayout(on && key !== slide.layoutKey ? key : null)

  const now = thumbSize(format, 84, NOW_H)
  const small = thumbSize(format, 48, SUGGEST_H)
  const listed = thumbSize(format, THUMB_W, THUMB_H)
  const suggestions = usable > 0 ? suggestedLayouts(usable, slide.layoutKey, format) : []
  const fits = (l: LayoutDef) => layoutFits(l, format.w, format.h)
  const gridCount = LAYOUTS.filter((l) => l.group === 'grid' && l.key !== NO_PHOTO_LAYOUT && fits(l)).length
  const creativeCount = LAYOUTS.filter((l) => l.group === 'creative' && !hasBackdrop(l) && fits(l)).length
  const frames = currentDef.cells.length

  return (
    <section className="layout-picker" aria-label={collageMode ? t('mediaTab.frameSplit') : t('mediaTab.layout')}>
      <div className="layout-now">
        <span className="layout-now-glyph">
          {isTorn(currentDef.key) ? <TornGlyph layout={currentDef.key} width={now.w} height={now.h} /> : <LayoutGlyph def={currentDef} width={now.w} height={now.h} />}
        </span>
        <span className="layout-now-text">
          <span className="focus-meta">{frames ? t('mediaTab.nowFrames', { count: frames }) : t('mediaTab.nowNoPhoto')}</span>
          <strong className="layout-now-name">{t(currentDef.label)}</strong>
          <span className="layout-now-where">
            {t(GROUP_OPTIONS.find((o) => o.value === currentDef.group)!.label)}
            {slides.length > 1 && ` · ${t('mediaTab.slideN', { n: activeSlide + 1 })}`}
          </span>
        </span>
      </div>

      {suggestions.length > 0 && (
        <div className="layout-suggest">
          <h2 className="layout-suggest-title">{t('mediaTab.forPhotos', { count: usable })}</h2>
          <div className="layout-suggest-grid" role="group" aria-label={t('mediaTab.forPhotos', { count: usable })}>
            <LayoutThumb def={layoutDef(NO_PHOTO_LAYOUT)} active={slide.layoutKey === NO_PHOTO_LAYOUT} size={small} onApply={() => apply(NO_PHOTO_LAYOUT)} onPreview={preview(NO_PHOTO_LAYOUT)} />
            {suggestions.map((def) => (
              <LayoutThumb key={def.key} def={def} active={false} size={small} onApply={() => applySuggestion(def)} onPreview={preview(def.key)} />
            ))}
          </div>
        </div>
      )}

      <div className="layout-all">
        <button type="button" className="layout-all-toggle" aria-expanded={open} aria-controls="layout-all-list" onClick={toggleAll}>
          <span className="layout-all-name">{t('mediaTab.allLayouts')}</span>
          <span className="layout-all-count">{t('mediaTab.allCounts', { grids: gridCount, creative: creativeCount, torn: LAYOUTS.filter((l) => l.group === 'torn').length })}</span>
          <IconChevron className={open ? 'chevron' : 'chevron collapsed'} />
        </button>
        {open && (
          <div className="layout-all-list" id="layout-all-list">
            <Segmented label={t('mediaTab.layoutGroup')} value={group} options={GROUP_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))} onChange={setGroup} />
            {/* Also in a ribbon: the list is filtered by the switch, so without it the backdrop layouts could not be picked. */}
            {group === 'creative' && (
              <>
                <CheckboxField label={t('mediaTab.backdropPhoto')} checked={bgOn} onChange={toggleBackdrop} />
                <p className="hint">{t(bgOn ? 'mediaTab.backdropPhotoHintOn' : 'mediaTab.backdropPhotoHintOff')}</p>
              </>
            )}
            <div className="layout-grid" role="group" aria-label={t('mediaTab.photoLayouts')}>
              {LAYOUTS.filter((l) => (l.key === NO_PHOTO_LAYOUT ? !suggestions.length : l.group === group && (group !== 'creative' || hasBackdrop(l) === bgOn)) && (fits(l) || l.key === slide.layoutKey)).map((def) => (
                <LayoutThumb key={def.key} def={def} active={def.key === slide.layoutKey} size={listed} onApply={() => apply(def.key)} onPreview={preview(def.key)} />
              ))}
            </div>
          </div>
        )}
      </div>
      {isTorn(currentDef.key) && isPhotoSlide(slide) && (
        <Button size="sm" onClick={() => updateTorn(activeSlide, { seed: (slide.torn?.seed ?? 0) + 1 })}>
          {t('mediaTab.tearAgain')}
        </Button>
      )}
      <p className="hint">{t('mediaTab.layoutHint')}</p>
    </section>
  )
}

// What is picked on the card: a photo's frame on a slide that has it.
function useSlotFocus(): { slide: number; index: number } | null {
  const sel = useAppStore((s) => s.selection)
  const slots = useSlideSlots(sel?.kind === 'slot' ? sel.slide : 0)
  return sel?.kind === 'slot' && slots[sel.index] ? { slide: sel.slide, index: sel.index } : null
}

export default function MediaTab() {
  const focus = useSlotFocus()
  const inline = useInlineEditing()
  // Keyed by the frame, so each one opens at the top of its settings.
  const frame = focus && <SlotFocus key={`${focus.slide}:${focus.index}`} slide={focus.slide} index={focus.index} inline={inline} />
  // Frames have no list of their own: with settings in the list, the picked frame's fold out above the pages.
  if (inline)
    return (
      <>
        {frame}
        <MediaPages />
      </>
    )
  return frame ?? <MediaPages />
}

function MediaPages() {
  const { t } = useTranslation()
  const hasPhotos = useHasPhotos()
  const slides = useAppStore((s) => s.slides)
  const collage = useAppStore((s) => s.collage)
  const updateCollage = useAppStore((s) => s.updateCollage)
  const updateFrame = useAppStore((s) => s.updateFrame)
  const setActiveTab = useAppStore((s) => s.setActiveTab)
  const setSubTab = useAppStore((s) => s.setSubTab)
  const setCarousel = useAppStore((s) => s.setCarousel)
  // A collage frame has no route: its layout section is named after the frame.
  const collageMode = useAppStore((s) => s.mode === 'collage')
  const page = useAppStore((s): PageId => PAGES.find((p) => p.id === s.subTabs.media)?.id ?? 'photos')

  const carouselKind = useAppStore((s) => s.carouselKind)
  const setCarouselKind = useAppStore((s) => s.setCarouselKind)
  const setSlideCount = useAppStore((s) => s.setSlideCount)
  const panorama = usePanorama()
  const ribbon = useRibbon()
  const ownSpacing = useAppStore((s) => s.slides.filter((_, i) => slideException(s, i)?.spacing).length)
  const ownFrame = useAppStore((s) => s.slides.filter((_, i) => slideException(s, i)?.frame).length)
  const activeSlide = useActiveSlide()
  const slide = slides[activeSlide]
  const currentDef = layoutDef(slide.layoutKey)
  const { frame } = collage
  const format = useAppStore((s) => FORMATS[s.aspectKey])
  const isCreative = currentDef.group === 'creative'
  const showFrameControls = isCreative || frame.enabled

  const carouselSection = slides.length > 1 && (
    <Section title={t('mediaTab.carousel')}>
      <Segmented label={t('mediaTab.splitMode')} showLabel value={carouselKind} options={CAROUSEL_KIND_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))} onChange={setCarouselKind} />
      {ribbon ? (
        <>
          <Segmented label={t('mediaTab.slideCount')} showLabel value={String(slides.length)} options={SLIDE_COUNT_OPTIONS} onChange={(n) => setSlideCount(Number(n))} />
          <p className="hint">{t(panorama ? 'mediaTab.panoramaHint' : 'mediaTab.ribbonHint')}</p>
        </>
      ) : (
        <p className="hint">{t('mediaTab.slidesHint')}</p>
      )}
    </Section>
  )

  // A profile or summary has no photos: the tab shows only its own options. A photo slide left without photos keeps its layouts.
  const seriesSlide = !ribbon && activeSlide > 0 && <ThisSlideSection />
  if (!panorama && slideKind(slide) !== 'photos') return seriesSlide || null

  return (
    <>
      {/* The page last open stays open: coming back to the photos is usually coming back to the same job. */}
      <div className="subtabs media-pages" role="tablist" aria-label={t('mediaTab.pages')}>
        <div className="subtabs-row" role="presentation">
          {PAGES.map((p) => (
            <button key={p.id} type="button" role="tab" id={`media-page-${p.id}`} aria-selected={p.id === page} aria-controls="media-page" className={p.id === page ? 'subtab active' : 'subtab'} data-family={PAGE_LOOKS[p.label].family} onClick={() => setSubTab('media', p.id)}>
              <span className="subtab-icon">{PAGE_LOOKS[p.label].icon}</span>
              {t(p.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="focus-page" role="tabpanel" id="media-page" aria-labelledby={`media-page-${page}`}>
        {page === 'photos' && (
          <>
            {seriesSlide}
            <PhotoPool />
            {!collageMode && <CameraClockSection />}
            {hasPhotos && <PhotoLookSection />}
          </>
        )}

        {page === 'layout' && (
          <>
            {collageMode && (
              <Section title={t('mediaTab.output')}>
                {format.carousel ? (
                  <Segmented label={t('mediaTab.output')} value={slides.length > 1 ? 'carousel' : 'single'} options={OUTPUT_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))} onChange={(out) => setCarousel(out === 'carousel')} />
                ) : (
                  <p className="hint">{t('mediaTab.singleFrameHint')}</p>
                )}
              </Section>
            )}
            {carouselSection}
            {!panorama && <LayoutPicker />}
          </>
        )}

        {page === 'finish' &&
          (hasPhotos ? (
            <>
              {!panorama && (
                <>
                  <Section title={t('mediaTab.spacing')}>
                    {ownSpacing > 0 && <p className="hint">{t('mediaTab.ownSpacing', { count: ownSpacing })}</p>}
                    <SliderField label={t('mediaTab.gap')} unit="px" min={0} max={60} value={collage.gap} defaultValue={DEFAULT_COLLAGE.gap} onChange={(gap) => updateCollage({ gap })} />
                    <SliderField label={t('mediaTab.margin')} unit="px" min={0} max={150} value={collage.margin} defaultValue={DEFAULT_COLLAGE.margin} onChange={(margin) => updateCollage({ margin })} />
                    <p className="hint">
                      {t('mediaTab.backgroundHint')}{' '}
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => {
                          setActiveTab('style')
                          setSubTab('style', 'background')
                        }}
                      >
                        {t('mediaTab.styleBackground')}
                      </button>
                      .
                    </p>
                  </Section>

                  <Section title={t('mediaTab.frame')}>
                    {ownFrame > 0 && <p className="hint">{t('mediaTab.ownFrame', { count: ownFrame })}</p>}
                    {!isCreative && <CheckboxField label={t('mediaTab.frameAround')} checked={frame.enabled} onChange={(enabled) => updateFrame({ enabled })} />}
                    {showFrameControls && (
                      <>
                        <ColorField label={t('mediaTab.frameColor')} value={frame.color} onChange={(color) => updateFrame({ color })} />
                        <SliderField label={t('mediaTab.thickness')} unit="px" min={0} max={60} value={frame.thickness} defaultValue={DEFAULT_COLLAGE.frame.thickness} onChange={(thickness) => updateFrame({ thickness })} />
                        <Segmented label={t('mediaTab.frameStyle')} value={frame.style} options={FRAME_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))} onChange={(style) => updateFrame({ style })} />
                      </>
                    )}
                  </Section>
                </>
              )}

              {collageMode ? (
                <CropSection />
              ) : (
                <Section title={t('mediaTab.fit')}>
                  <Segmented label={t('mediaTab.fitLabel')} value={collage.fit} options={FIT_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))} onChange={(fit) => updateCollage({ fit })} />
                  {collage.fit === 'contain' && <p className="hint">{t('mediaTab.containHint')}</p>}
                </Section>
              )}
            </>
          ) : (
            <p className="hint">{t('mediaTab.finishEmpty')}</p>
          ))}
      </div>
    </>
  )
}

function CropSection() {
  const { t } = useTranslation()
  const slides = useAppStore((s) => s.slides)
  const fit = useAppStore((s) => s.collage.fit)
  const setCrop = useAppStore((s) => s.setCrop)
  const fallback: SlotCrop = fit === 'contain' ? 'fit' : 'manual'
  const current = slides.flatMap((sl) => Object.values(sl.slots)).map((a) => a.crop ?? fallback)
  const value = current.every((c) => c === current[0]) ? current[0] : undefined

  // One photo's crop is set in its own frame view; here, all of them at once.
  return (
    <Section title={t('mediaTab.crop')}>
      <Segmented label={t('mediaTab.cropAll')} showLabel value={value ?? ('' as SlotCrop)} options={CROP_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))} onChange={(crop) => setCrop(crop, null)} />
      <p className="hint">{value === 'manual' ? t('mediaTab.cropManualHint') : t('mediaTab.cropOneHint')}</p>
    </Section>
  )
}
