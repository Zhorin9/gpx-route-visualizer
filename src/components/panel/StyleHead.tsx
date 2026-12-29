import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import useLookChanged from './useLookChanged'
import { restyle } from './restyle'
import { useAppStore } from '../../store/useAppStore'
import { useAppliedTemplate } from '../../store/selectors'
import { templatePartsFor } from '../../store/slices/templatesSlice'
import { templateName } from '../../utils/templates'
import { projectTextFont } from '../../utils/fontPairs'
import { ensureFontLoaded, fontWeight } from '../../utils/fonts'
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

function FontName({ font }: { font: string }) {
  useEffect(() => {
    void ensureFontLoaded(font)
  }, [font])
  return <span style={{ fontFamily: `'${font}', serif`, fontWeight: fontWeight(font) }}>{font}</span>
}

// The style now on the card: its name, its two faces each set in itself, and its four colours. No picture of it: the
// post beside is one. A colour opens Kolory i tło, where it is changed.
export default function StyleHead() {
  const { t } = useTranslation()
  const preview = useAppStore((s) => s.templatePreview)
  const applied = useAppliedTemplate()
  const current = preview?.template ?? applied
  const changed = useLookChanged(preview ? undefined : applied)
  const name = current ? templateName(current) : t('templatesPage.customLook')
  const look = useAppStore(useShallow((s) => ({ text: s.statsStyle.color, titleFont: s.titleStyle.fontFamily, textFont: projectTextFont(s), route: s.routeStyle })))
  const ground = useGround()
  const colors: Record<Role, string | null> = { route: look.route.color ?? look.text, bg: ground, text: look.text, accent: look.route.glowColor ?? null }
  const setSubTab = useAppStore((s) => s.setSubTab)
  const applyTemplate = useAppStore((s) => s.applyTemplate)

  const restore = () => {
    if (!applied) return
    const s = useAppStore.getState()
    applyTemplate(applied, templatePartsFor(s, applied))
  }

  return (
    <div className="style-head">
      <div className="style-head-line">
        <h3 key={name} className="style-head-name">
          {name}
        </h3>
        {changed && (
          <button type="button" className="link-btn" title={t('styleHead.restoreTitle')} onClick={() => restyle(restore)}>
            {t('styleHead.restore')}
          </button>
        )}
      </div>
      <div className="style-head-swatches">
        {ROLES.map(({ key, label }) => {
          const color = colors[key]
          const title = `${t(label)}: ${color ?? t('styleHead.none')}`
          return (
            <button key={key} type="button" className={color ? 'style-head-swatch' : 'style-head-swatch is-empty'} style={color ? { backgroundColor: color } : undefined} title={title} aria-label={title} onClick={() => setSubTab('style', COLORS_PAGE)} />
          )
        })}
      </div>
      <p key={`${look.titleFont} ${look.textFont}`} className="style-head-fonts">
        <FontName font={look.titleFont} />
        {look.textFont && look.textFont !== look.titleFont && (
          <>
            <span className="style-head-dot" aria-hidden="true">
              ·
            </span>
            <FontName font={look.textFont} />
          </>
        )}
      </p>
    </div>
  )
}
