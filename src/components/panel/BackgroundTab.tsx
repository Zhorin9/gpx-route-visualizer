import SliderField from '../fields/SliderField'
import ColorField from '../fields/ColorField'
import CheckboxField from '../fields/CheckboxField'
import Section from '../ui/Section'
import Segmented from '../ui/Segmented'
import Button from '../ui/Button'
import { useHasPhotos, usePhotoBackground } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { DEFAULT_COLLAGE } from '../../store/defaults'
import GradientPresetGrid from './GradientPresetGrid'
import { takesOverride } from '../../utils/layouts'
import { backgroundKind, backgroundKinds } from '../../core/background/registry'
import { useTranslation } from 'react-i18next'
import type { BackgroundKind, BackgroundPattern } from '../../types'
import type { TKey } from '../../i18n'
import { mapColors } from '../../features/map/model/styles'
import './BackgroundTab.css'

const BACKGROUND_OPTIONS: { value: BackgroundKind; label: TKey }[] = [
  { value: 'transparent', label: 'backgroundTab.transparent' },
  { value: 'color', label: 'backgroundTab.color' },
  { value: 'gradient', label: 'backgroundTab.gradient' },
]

const PATTERN_OPTIONS: { value: BackgroundPattern; label: TKey }[] = [
  { value: 'none', label: 'backgroundTab.patternNone' },
  { value: 'grid', label: 'backgroundTab.patternGrid' },
  { value: 'contours', label: 'backgroundTab.patternContours' },
]

// Each kind drawn in the colours it would use now: the checks of "nothing", the colour, the gradient, a scrap of map.
function KindSwatch({ kind }: { kind: BackgroundKind }) {
  const collage = useAppStore((s) => s.collage)
  // The map's land: its palette's when it has one, else the style's own ground.
  const ground = useAppStore((s) => mapColors(s.map)?.land ?? s.collage.gradient.from)
  if (kind === 'map')
    return (
      <svg className="bg-kind-swatch" viewBox="0 0 60 40" preserveAspectRatio="none" aria-hidden="true">
        <rect width="60" height="40" style={{ fill: ground }} />
        <path className="glyph-sky" d="M38 40 C40 30 50 26 60 27 V40 Z" />
        <path className="glyph-hill-far" d="M0 0 H20 C18 8 9 12 0 11 Z" />
        <path className="bg-kind-road" d="M0 26 L60 18 M26 0 L32 40" />
      </svg>
    )
  const paint = kind === 'color' ? collage.bgColor : kind === 'gradient' ? `linear-gradient(${collage.gradient.angle}deg, ${collage.gradient.from}, ${collage.gradient.to})` : undefined
  return <span className={kind === 'transparent' ? 'bg-kind-swatch is-empty' : 'bg-kind-swatch'} style={paint ? { background: paint } : undefined} />
}

function KindTile({ kind, label, active }: { kind: BackgroundKind; label: string; active: boolean }) {
  const { t } = useTranslation()
  const updateBackground = useAppStore((s) => s.updateBackground)
  const added = backgroundKind(kind)
  // A tile's kind never changes, so neither do its hooks.
  const blocker = added?.useBlocker?.() ?? null
  const Swatch = added?.Swatch
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      className={active ? 'bg-kind active' : 'bg-kind'}
      disabled={!!blocker && !active}
      title={blocker ? t(blocker) : undefined}
      onClick={() => (added?.select ?? (() => updateBackground({ bgKind: kind })))()}
    >
      {Swatch ? <Swatch /> : <KindSwatch kind={kind} />}
      {label}
    </button>
  )
}

function KindBlocker({ kind }: { kind: BackgroundKind }) {
  const { t } = useTranslation()
  const blocker = backgroundKind(kind)?.useBlocker?.() ?? null
  return blocker ? <p className="hint">{t(blocker)}</p> : null
}

export default function BackgroundTab() {
  const { t } = useTranslation()
  const collage = useAppStore((s) => s.collage)
  const updateBackground = useAppStore((s) => s.updateBackground)
  const hasPhotos = useHasPhotos()
  const photoBackground = usePhotoBackground()
  const setActiveTab = useAppStore((s) => s.setActiveTab)
  // A collage has no map.
  const collageMode = useAppStore((s) => s.mode === 'collage')
  const ownBackgrounds = useAppStore((s) => s.slides.filter((sl, i) => takesOverride(s, i) && sl.collageOverride?.background).length)
  const { gradient, bgKind } = collage
  // Kinds added by features (the map) follow the built-in ones and bring their own settings.
  const kindOptions = (collageMode ? BACKGROUND_OPTIONS : [...BACKGROUND_OPTIONS, ...backgroundKinds().map((k) => ({ value: k.kind, label: k.label }))]).map((o) => ({ ...o, label: t(o.label) }))
  const added = backgroundKind(bgKind)

  // A photo covers the whole frame: a colour or gradient underneath could never be seen.
  if (photoBackground) {
    return (
      <Section title={t('backgroundTab.background')}>
        <p className="hint">{t('backgroundTab.photoBackgroundHint')}</p>
        <Button block onClick={() => setActiveTab('media')}>
          {t('backgroundTab.goToPhotos')}
        </Button>
      </Section>
    )
  }

  return (
    <>
      {!collageMode && <p className="hint">{t('backgroundTab.layerHint')}</p>}
      {ownBackgrounds > 0 && <p className="hint">{t('backgroundTab.ownBackgrounds', { count: ownBackgrounds })}</p>}

      <Section title={t('backgroundTab.kind')}>
        <div className="bg-kinds" role="radiogroup" aria-label={t('backgroundTab.kind')}>
          {kindOptions.map(({ value, label }) => (
            <KindTile key={value} kind={value} label={label} active={value === bgKind} />
          ))}
        </div>
        {kindOptions.map(({ value }) => (
          <KindBlocker key={value} kind={value} />
        ))}
        {bgKind === 'color' && (
          <>
            <ColorField label={t('backgroundTab.bgColor')} value={collage.bgColor} onChange={(bgColor) => updateBackground({ bgColor })} />
            <CheckboxField label={t('backgroundTab.autoContrast')} checked={collage.autoContrast} onChange={(autoContrast) => updateBackground({ autoContrast })} />
            <p className="hint">{hasPhotos ? t('backgroundTab.colorHintPhotos') : t('backgroundTab.colorHint')}</p>
          </>
        )}
        {bgKind === 'transparent' && (
          <p className="hint">
            {hasPhotos
              ? t('backgroundTab.transparentHintPhotos')
              : t('backgroundTab.transparentHint')}
          </p>
        )}
      </Section>

      {added && <added.Panel />}

      {bgKind === 'gradient' && (
        <>
          <Section title={t('backgroundTab.gradientPresets')}>
            <GradientPresetGrid value={gradient} onPick={(colors) => updateBackground({ gradient: colors })} />
          </Section>

          <Section title={t('backgroundTab.refine')}>
            <ColorField label={t('backgroundTab.fromColor')} value={gradient.from} onChange={(from) => updateBackground({ gradient: { from } })} />
            <ColorField label={t('backgroundTab.toColor')} value={gradient.to} onChange={(to) => updateBackground({ gradient: { to } })} />
            <SliderField label={t('backgroundTab.angle')} unit="°" min={0} max={360} value={gradient.angle} defaultValue={DEFAULT_COLLAGE.gradient.angle} onChange={(angle) => updateBackground({ gradient: { angle } })} />
            <SliderField label={t('backgroundTab.grain')} unit="%" min={0} max={30} value={gradient.grain} defaultValue={DEFAULT_COLLAGE.gradient.grain} onChange={(grain) => updateBackground({ gradient: { grain } })} />
            <CheckboxField label={t('backgroundTab.smooth')} checked={gradient.smooth} onChange={(smooth) => updateBackground({ gradient: { smooth } })} />
            <Segmented label={t('backgroundTab.pattern')} showLabel value={gradient.pattern ?? 'none'} options={PATTERN_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))} onChange={(pattern) => updateBackground({ gradient: { pattern } })} />
            <CheckboxField label={t('backgroundTab.autoContrast')} checked={collage.autoContrast} onChange={(autoContrast) => updateBackground({ autoContrast })} />
            <p className="hint">{t('backgroundTab.gradientHint')}</p>
          </Section>
        </>
      )}

    </>
  )
}
