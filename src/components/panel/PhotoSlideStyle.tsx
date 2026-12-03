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
import { slideCovered, takesOverride } from '../../utils/layouts'
import { slideLabel, slideNumbers } from '../../utils/series'
import { plural } from '../../utils/format'
import type { FrameKind, SelectOption, SlideBgKind } from '../../types'

const BG_OPTIONS: SelectOption<SlideBgKind>[] = [
  { value: 'transparent', label: 'Przezroczyste' },
  { value: 'color', label: 'Kolor' },
  { value: 'gradient', label: 'Gradient' },
]

const FRAME_OPTIONS: SelectOption<FrameKind>[] = [
  { value: 'equal', label: 'Równa' },
  { value: 'polaroid', label: 'Polaroid' },
]

// The style of one photo slide in a series: its own background, frame and spacing, each an exception to the shared look.
export default function PhotoSlideStyle({ index }: { index: number }) {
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

  const slide = slides[index]
  const override = slide.collageOverride
  const bg = override?.background
  const frame = override?.frame
  const spacing = override?.spacing
  const numbers = slideNumbers(slides)
  const { w, h } = FORMATS[aspectKey]
  // Other photo slides a copy of this exception would reach.
  const scope = { slides, carouselKind, mode }
  const others = slides.filter((_, i) => i !== index && takesOverride(scope, i)).length
  // Text on a paint: warn when the colour is hard to read on it. A photo that covers the slide hides the paint, so no warning there.
  const paint = bg?.bgKind === 'color' ? bg.bgColor : bg?.bgKind === 'gradient' ? mixHex(bg.gradient.from, bg.gradient.to) : null
  const covered = slideCovered(collage, scope, index, w, h)
  const weakContrast = paint !== null && !covered && contrastRatio(textColor, paint) < 3
  // A map stays shared, so a transparent exception would show it; that option is only offered over a plain project background.
  const bgOptions = collage.bgKind === 'map' ? BG_OPTIONS.filter((o) => o.value !== 'transparent') : BG_OPTIONS

  return (
    <>
      <Section title={`Tło slajdu ${numbers[index] ?? '—'} · ${slideLabel(slide, index, mode)}`}>
        <CheckboxField label="Własne tło (wyjątek)" checked={!!bg} onChange={(on) => setSlideOverride(index, 'background', on)} />
        {!bg && <p className="hint">Slajd bierze tło z Styl → Tło.</p>}
        {bg && (
          <>
            <Segmented
              label="Rodzaj tła"
              showLabel
              value={bg.bgKind}
              options={bgOptions}
              onChange={(bgKind) => updateSlideBackground(index, { bgKind })}
            />
            {bg.bgKind === 'color' && (
              <ColorField label="Kolor tła" value={bg.bgColor} onChange={(bgColor) => updateSlideBackground(index, { bgColor })} />
            )}
            {bg.bgKind === 'gradient' && (
              <>
                <GradientPresetGrid value={bg.gradient} onPick={(colors) => updateSlideBackground(index, { gradient: colors })} />
                <ColorField label="Kolor początkowy" value={bg.gradient.from} onChange={(from) => updateSlideBackground(index, { gradient: { from } })} />
                <ColorField label="Kolor końcowy" value={bg.gradient.to} onChange={(to) => updateSlideBackground(index, { gradient: { to } })} />
                <SliderField
                  label="Kąt"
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
                <IconAlert /> Tekst może być słabo czytelny na tym tle — kolory tekstu są wspólne dla projektu (Styl → Kolory).
              </p>
            )}
          </>
        )}
      </Section>

      <Section title="Ramka">
        <CheckboxField label="Własna ramka (wyjątek)" checked={!!frame} onChange={(on) => setSlideOverride(index, 'frame', on)} />
        {frame && (
          <>
            <CheckboxField label="Ramka wokół zdjęć" checked={frame.enabled} onChange={(enabled) => updateSlideFrame(index, { enabled })} />
            <ColorField label="Kolor ramki" value={frame.color} onChange={(color) => updateSlideFrame(index, { color })} />
            <SliderField
              label="Grubość"
              unit="px"
              min={4}
              max={60}
              value={frame.thickness}
              defaultValue={DEFAULT_COLLAGE.frame.thickness}
              onChange={(thickness) => updateSlideFrame(index, { thickness })}
            />
            <Segmented label="Styl ramki" showLabel value={frame.style} options={FRAME_OPTIONS} onChange={(style) => updateSlideFrame(index, { style })} />
          </>
        )}
      </Section>

      <Section title="Odstępy">
        <CheckboxField label="Własne odstępy (wyjątek)" checked={!!spacing} onChange={(on) => setSlideOverride(index, 'spacing', on)} />
        {spacing && (
          <>
            <SliderField
              label="Przerwa"
              unit="px"
              min={0}
              max={60}
              value={spacing.gap}
              defaultValue={DEFAULT_COLLAGE.gap}
              onChange={(gap) => updateSlideSpacing(index, { gap })}
            />
            <SliderField
              label="Margines"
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
        <Section title="Akcje">
          {others > 0 && (
            <Button block onClick={() => applySlideOverrideToPhotoSlides(index)}>
              Zastosuj do wszystkich slajdów ze zdjęciami ({others})
            </Button>
          )}
          <Button block variant="ghost" onClick={() => clearSlideOverride(index)}>
            Wróć do wspólnych ustawień
          </Button>
          {others > 0 && <p className="hint">{plural(others, 'Pozostały slajd', 'Pozostałe slajdy', 'Pozostałych slajdów')} w karuzeli {others === 1 ? 'zachowuje' : 'zachowują'} swoje ustawienia.</p>}
        </Section>
      )}
    </>
  )
}
