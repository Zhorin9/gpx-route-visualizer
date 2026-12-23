import { useTranslation } from 'react-i18next'
import CheckboxField from '../fields/CheckboxField'
import ColorField from '../fields/ColorField'
import SliderField from '../fields/SliderField'
import Button from '../ui/Button'
import Section from '../ui/Section'
import Segmented from '../ui/Segmented'
import { IconAlert } from '../icons'
import GradientPresetGrid from './GradientPresetGrid'
import { FORMATS } from '../../core/formats/registry'
import { DEFAULT_COLLAGE } from '../../store/defaults'
import { useAppStore } from '../../store/useAppStore'
import { contrastRatio, mixHex } from '../../utils/color'
import { slideCovered, slideException, takesOverride } from '../../utils/layouts'
import { slideLabel, slideNumbers } from '../../utils/series'
import type { FrameKind, SlideBgKind } from '../../types'
import type { TKey } from '../../i18n'

const BG_OPTIONS: { value: SlideBgKind; label: TKey }[] = [
  { value: 'transparent', label: 'photoSlideStyle.kindTransparent' },
  { value: 'color', label: 'photoSlideStyle.kindColor' },
  { value: 'gradient', label: 'photoSlideStyle.kindGradient' },
]

const FRAME_OPTIONS: { value: FrameKind; label: TKey }[] = [
  { value: 'equal', label: 'photoSlideStyle.styleEqual' },
  { value: 'polaroid', label: 'photoSlideStyle.stylePolaroid' },
]

// The style of one photo slide in a series: its own background, frame and spacing, each an exception to the shared look.
export default function PhotoSlideStyle({ index }: { index: number }) {
  const { t } = useTranslation()
  const slides = useAppStore((s) => s.slides)
  const mode = useAppStore((s) => s.mode)
  const carouselKind = useAppStore((s) => s.carouselKind)
  const collage = useAppStore((s) => s.collage)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const textColor = useAppStore((s) => s.statsStyle.color)
  const setSlideOverride = useAppStore((s) => s.setSlideOverride)
  const updateSlideBackground = useAppStore((s) => s.updateSlideBackground)
  const updateSlideFrame = useAppStore((s) => s.updateSlideFrame)
  const updateSlideSpacing = useAppStore((s) => s.updateSlideSpacing)
  const clearSlideOverride = useAppStore((s) => s.clearSlideOverride)
  const applySlideOverrideToPhotoSlides = useAppStore((s) => s.applySlideOverrideToPhotoSlides)

  // Other photo slides a copy of this exception would reach.
  const scope = { slides, carouselKind, mode }
  const override = slideException(scope, index)
  const bg = override?.background
  const frame = override?.frame
  const spacing = override?.spacing
  const numbers = slideNumbers(slides)
  const { w, h } = FORMATS[aspectKey]
  const others = slides.filter((_, i) => i !== index && takesOverride(scope, i)).length
  // Text on a paint: warn when the colour is hard to read on it. A photo that covers the slide hides the paint, so no warning there.
  const paint = bg?.bgKind === 'color' ? bg.bgColor : bg?.bgKind === 'gradient' ? mixHex(bg.gradient.from, bg.gradient.to) : null
  const covered = slideCovered(collage, scope, index, w, h)
  const weakContrast = paint !== null && !covered && contrastRatio(textColor, paint) < 3
  // A map stays shared, so a transparent exception would show it; that option is only offered over a plain project background.
  const bgOptions = (collage.bgKind === 'map' ? BG_OPTIONS.filter((o) => o.value !== 'transparent') : BG_OPTIONS).map((o) => ({ ...o, label: t(o.label) }))
  const frameOptions = FRAME_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))

  return (
    <>
      <Section title={t('photoSlideStyle.backgroundTitle', { n: numbers[index] ?? '—', label: slideLabel(slides[index], index, mode) })}>
        <CheckboxField label={t('photoSlideStyle.ownBackground')} checked={!!bg} onChange={(on) => setSlideOverride(index, 'background', on)} />
        {!bg && <p className="hint">{t('photoSlideStyle.sharedBackgroundHint')}</p>}
        {bg && (
          <>
            <Segmented
              label={t('photoSlideStyle.bgKind')}
              showLabel
              value={bg.bgKind}
              options={bgOptions}
              onChange={(bgKind) => updateSlideBackground(index, { bgKind })}
            />
            {bg.bgKind === 'color' && (
              <ColorField label={t('photoSlideStyle.bgColor')} value={bg.bgColor} onChange={(bgColor) => updateSlideBackground(index, { bgColor })} />
            )}
            {bg.bgKind === 'gradient' && (
              <>
                <GradientPresetGrid value={bg.gradient} onPick={(colors) => updateSlideBackground(index, { gradient: colors })} />
                <ColorField label={t('photoSlideStyle.gradientFrom')} value={bg.gradient.from} onChange={(from) => updateSlideBackground(index, { gradient: { from } })} />
                <ColorField label={t('photoSlideStyle.gradientTo')} value={bg.gradient.to} onChange={(to) => updateSlideBackground(index, { gradient: { to } })} />
                <SliderField
                  label={t('photoSlideStyle.angle')}
                  unit="°"
                  min={0}
                  max={360}
                  value={bg.gradient.angle}
                  defaultValue={DEFAULT_COLLAGE.gradient.angle}
                  onChange={(angle) => updateSlideBackground(index, { gradient: { angle } })}
                />
              </>
            )}
            {weakContrast && (
              <p className="hint">
                <IconAlert /> {t('photoSlideStyle.weakContrast')}
              </p>
            )}
          </>
        )}
      </Section>

      <Section title={t('photoSlideStyle.frameTitle')}>
        <CheckboxField label={t('photoSlideStyle.ownFrame')} checked={!!frame} onChange={(on) => setSlideOverride(index, 'frame', on)} />
        {frame && (
          <>
            <CheckboxField label={t('photoSlideStyle.frameEnabled')} checked={frame.enabled} onChange={(enabled) => updateSlideFrame(index, { enabled })} />
            <ColorField label={t('photoSlideStyle.frameColor')} value={frame.color} onChange={(color) => updateSlideFrame(index, { color })} />
            <SliderField
              label={t('photoSlideStyle.thickness')}
              unit="px"
              min={0}
              max={60}
              value={frame.thickness}
              defaultValue={DEFAULT_COLLAGE.frame.thickness}
              onChange={(thickness) => updateSlideFrame(index, { thickness })}
            />
            <Segmented label={t('photoSlideStyle.frameStyle')} showLabel value={frame.style} options={frameOptions} onChange={(style) => updateSlideFrame(index, { style })} />
          </>
        )}
      </Section>

      <Section title={t('photoSlideStyle.spacingTitle')}>
        <CheckboxField label={t('photoSlideStyle.ownSpacing')} checked={!!spacing} onChange={(on) => setSlideOverride(index, 'spacing', on)} />
        {spacing && (
          <>
            <SliderField
              label={t('photoSlideStyle.gap')}
              unit="px"
              min={0}
              max={60}
              value={spacing.gap}
              defaultValue={DEFAULT_COLLAGE.gap}
              onChange={(gap) => updateSlideSpacing(index, { gap })}
            />
            <SliderField
              label={t('photoSlideStyle.margin')}
              unit="px"
              min={0}
              max={150}
              value={spacing.margin}
              defaultValue={DEFAULT_COLLAGE.margin}
              onChange={(margin) => updateSlideSpacing(index, { margin })}
            />
          </>
        )}
      </Section>

      {override && (
        <Section title={t('photoSlideStyle.actions')}>
          {others > 0 && (
            <Button block onClick={() => applySlideOverrideToPhotoSlides(index)}>
              {t('photoSlideStyle.applyAll', { count: others })}
            </Button>
          )}
          <Button block variant="ghost" onClick={() => clearSlideOverride(index)}>
            {t('photoSlideStyle.reset')}
          </Button>
          {others > 0 && <p className="hint">{t('photoSlideStyle.othersKeep', { count: others })}</p>}
        </Section>
      )}
    </>
  )
}
