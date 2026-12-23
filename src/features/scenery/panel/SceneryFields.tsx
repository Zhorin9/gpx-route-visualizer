import { useTranslation } from 'react-i18next'
import CheckboxField from '../../../components/fields/CheckboxField'
import ColorField from '../../../components/fields/ColorField'
import type { TKey } from '../../../i18n'
import type { SceneryData } from '../../../core/model/sceneryBands'
import { hillsOf } from '../model/beasts'
import { isWild, type Scenery, type SceneryPalette, type SceneryStyle } from '../../../core/model/scenery'
import SceneryCanvas from '../SceneryCanvas'
import { useSceneryData } from '../useScenery'
import './scenery.css'

const STYLES: { value: SceneryStyle; label: TKey }[] = [
  { value: 'ridges', label: 'scenery.ridges' },
  { value: 'lines', label: 'scenery.lines' },
  { value: 'planet', label: 'scenery.planet' },
  { value: 'cup', label: 'scenery.cup' },
  { value: 'beasts', label: 'scenery.beasts' },
]

const PALETTES: { value: SceneryPalette; label: TKey }[] = [
  { value: 'dusk', label: 'scenery.dusk' },
  { value: 'dawn', label: 'scenery.dawn' },
  { value: 'night', label: 'scenery.night' },
  { value: 'project', label: 'scenery.project' },
  { value: 'custom', label: 'scenery.custom' },
]

// Any sky stands for a wild style's own colours; dusk is the one written down.
const WILD_PALETTES: { value: SceneryPalette; label: TKey }[] = [
  { value: 'dusk', label: 'scenery.original' },
  { value: 'project', label: 'scenery.project' },
  { value: 'custom', label: 'scenery.custom' },
]

const THUMB_W = 132

function Choices<T extends string>({ label, value, options, scenery, onPick, wide }: { label: string; value: T; options: { value: T; label: TKey }[]; scenery: (value: T) => Scenery; onPick: (value: T) => void; wide?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className={wide ? 'scenery-choices is-wide' : 'scenery-choices'} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className={o.value === value ? 'bg-kind active' : 'bg-kind'} onClick={() => onPick(o.value)}>
          <SceneryCanvas scenery={scenery(o.value)} cssWidth={THUMB_W} />
          {t(o.label)}
        </button>
      ))}
    </div>
  )
}

function StyleHint({ style, data }: { style: SceneryStyle; data: SceneryData }) {
  const { t } = useTranslation()
  const bands = data.bands.length
  if (style === 'planet' || style === 'cup') return <p className="hint">{t('scenery.ringHint')}</p>
  if (style === 'beasts') return <p className="hint">{data.single ? t('scenery.hillBeastsHint', { count: hillsOf(data.whole).length }) : t('scenery.dayBeastsHint', { count: bands })}</p>
  if (data.single) return <p className="hint">{t('scenery.oneDayHint')}</p>
  return <p className="hint">{data.days > bands ? t('scenery.mergedHint', { days: data.days, bands }) : t('scenery.daysHint')}</p>
}

interface Props {
  scenery: Scenery
  update: (patch: Partial<Scenery>) => void
}

export function StyleFields({ scenery, update }: Props) {
  const { t } = useTranslation()
  const data = useSceneryData()
  if (!data) return null
  return (
    <>
      <Choices label={t('scenery.style')} wide value={scenery.style} options={STYLES} scenery={(style) => ({ ...scenery, style })} onPick={(style) => update({ style })} />
      <StyleHint style={scenery.style} data={data} />
    </>
  )
}

export function ColorFields({ scenery, update }: Props) {
  const { t } = useTranslation()
  const wild = isWild(scenery.style)
  const palette = wild && scenery.palette !== 'project' && scenery.palette !== 'custom' ? 'dusk' : scenery.palette
  return (
    <>
      <Choices label={t('scenery.colors')} value={palette} options={wild ? WILD_PALETTES : PALETTES} scenery={(palette) => ({ ...scenery, palette })} onPick={(palette) => update({ palette })} />
      {scenery.palette === 'custom' && (
        <>
          <ColorField label={t(wild ? 'scenery.ground' : 'scenery.sky')} value={scenery.sky} onChange={(sky) => update({ sky })} />
          <ColorField label={t(wild ? 'scenery.dark' : 'scenery.near')} value={scenery.near} onChange={(near) => update({ near })} />
        </>
      )}
      {!wild && <CheckboxField label={t('scenery.disc')} checked={scenery.disc} onChange={(disc) => update({ disc })} />}
    </>
  )
}
