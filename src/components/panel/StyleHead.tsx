import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import TemplateThumb from './TemplateThumb'
import useLookChanged from './useLookChanged'
import { useAppStore } from '../../store/useAppStore'
import { useAppliedTemplate } from '../../store/selectors'
import { templatePartsFor } from '../../store/slices/templatesSlice'
import { BUILT_IN_TEMPLATES, templateName } from '../../utils/templates'
import { projectTextFont } from '../../utils/fontPairs'
import { ensureFontLoaded, fontWeight } from '../../utils/fonts'
import type { GradientStyle, StyleTemplate } from '../../types'
import type { TKey } from '../../i18n'
import './Legend.css'
import './StyleHead.css'
import { sceneryGround } from '../../core/model/sceneryColors'
import { terrainGround } from '../../core/model/terrainModel'
import { mapColors } from '../../core/model/mapColors'

// Kolory i tło: a colour in the head opens it.
const COLORS_PAGE = 'colors'

type Role = 'route' | 'bg' | 'text' | 'accent'

const ROLES: { key: Role; label: TKey }[] = [
  { key: 'route', label: 'photoPaletteSection.route' },
  { key: 'bg', label: 'photoPaletteSection.background' },
  { key: 'text', label: 'photoPaletteSection.text' },
  { key: 'accent', label: 'photoPaletteSection.accent' },
]

// The colour the card is laid on, whatever its kind; null when nothing is (a transparent card).
function useGround(): string | null {
  return useAppStore((s) => {
    const { bgKind, bgColor, gradient } = s.collage
    if (bgKind === 'color') return bgColor
    if (bgKind === 'gradient') return gradient.from
    // Under a map the card shows the map's land: its palette's when it has one, else the style's own ground.
    if (bgKind === 'map') return mapColors(s.map)?.land ?? gradient.from
    if (bgKind === 'scenery') return sceneryGround(s.collage)
    if (bgKind === 'terrain') return terrainGround(s.collage.terrain)
    return null
  })
}

// The look as it stands now, drawn like a style card: the user's changes show, not only the style they started from.
function useLiveLook(base: StyleTemplate | undefined, name: string): StyleTemplate {
  const look = useAppStore(
    useShallow((s) => ({
      collage: s.collage,
      land: mapColors(s.map)?.land,
      text: s.statsStyle.color,
      title: s.titleStyle.color,
      titleFont: s.titleStyle.fontFamily,
      textFont: projectTextFont(s),
      route: s.routeStyle,
    })),
  )
  const flat = (color: string): GradientStyle => ({ ...look.collage.gradient, from: color, to: color, pattern: 'none' })
  const kind = look.collage.bgKind
  const gradient = kind === 'color' ? flat(look.collage.bgColor) : kind === 'map' && look.land ? flat(look.land) : kind === 'scenery' ? flat(sceneryGround(look.collage)) : kind === 'terrain' ? flat(terrainGround(look.collage.terrain)) : look.collage.gradient
  const from = base ?? BUILT_IN_TEMPLATES[0]
  return {
    ...from,
    id: base?.id ?? 'own',
    name,
    gradient,
    textColor: look.text,
    titleColor: look.title,
    route: look.route,
    fonts: { ...from.fonts, title: look.titleFont, text: look.textFont },
  }
}

function FontName({ font }: { font: string }) {
  useEffect(() => {
    void ensureFontLoaded(font)
  }, [font])
  return <span style={{ fontFamily: `'${font}', serif`, fontWeight: fontWeight(font) }}>{font}</span>
}

// The style now on the card as its own specimen, like the type specimen in Teksty and the route in Trasa: its card,
// its name, its two faces each set in itself, and its four colours. A colour opens Kolory i tło, where it is changed.
export default function StyleHead() {
  const { t } = useTranslation()
  const preview = useAppStore((s) => s.templatePreview)
  const applied = useAppliedTemplate()
  const current = preview?.template ?? applied
  const changed = useLookChanged(preview ? undefined : applied)
  const name = current ? templateName(current) : t('templatesPage.customLook')
  const look = useLiveLook(current, name)
  const ground = useGround()
  const colors: Record<Role, string | null> = { route: look.route.color ?? look.textColor, bg: ground, text: look.textColor, accent: look.route.glowColor ?? null }
  const setSubTab = useAppStore((s) => s.setSubTab)
  const applyTemplate = useAppStore((s) => s.applyTemplate)

  const restore = () => {
    if (!applied) return
    const s = useAppStore.getState()
    applyTemplate(applied, templatePartsFor(s, applied))
  }

  return (
    <div className="style-head">
      <div className="style-head-card">
        <TemplateThumb template={look} />
      </div>
      <div className="style-head-body">
        <h3 className="style-head-name">{name}</h3>
        <p className="style-head-fonts">
          <FontName font={look.fonts.title} />
          {look.fonts.text && look.fonts.text !== look.fonts.title && (
            <>
              <span className="style-head-dot" aria-hidden="true">
                ·
              </span>
              <FontName font={look.fonts.text} />
            </>
          )}
        </p>
        <div className="style-head-swatches">
          {ROLES.map(({ key, label }) => {
            const color = colors[key]
            const title = `${t(label)}: ${color ?? t('styleHead.none')}`
            return (
              <button key={key} type="button" className={color ? 'style-head-swatch' : 'style-head-swatch is-empty'} style={color ? { background: color } : undefined} title={title} aria-label={title} onClick={() => setSubTab('style', COLORS_PAGE)} />
            )
          })}
        </div>
        {preview ? (
          <p className="style-head-state">{t('styleHead.previewing')}</p>
        ) : (
          changed && (
            <p className="style-head-state">
              {t('templatesPage.changed')} ·{' '}
              <button type="button" className="link-btn" onClick={restore}>
                {t('styleHead.restore')}
              </button>
            </p>
          )
        )}
      </div>
    </div>
  )
}
