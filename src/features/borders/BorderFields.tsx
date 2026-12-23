import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import './borders.css'
import CheckboxField from '../../components/fields/CheckboxField'
import Button from '../../components/ui/Button'
import ColorField from '../../components/fields/ColorField'
import FontField from '../../components/fields/FontField'
import SliderField from '../../components/fields/SliderField'
import Segmented from '../../components/ui/Segmented'
import { useAppStore } from '../../store/useAppStore'
import type { BorderSceneState } from './useBorderScene'
import {
  BORDER_LEVELS,
  BORDER_LINES,
  borderColors,
  DEFAULT_NAME_LOOK,
  DEFAULT_PARK_LABEL,
  isDimmed,
  LABEL_CASES,
  LABEL_HALOS,
  NAME_WHICH,
  PARK_LOOKS,
  parkColors,
  type BorderSettings,
  type LabelLook,
} from '../../core/model/borders'

interface BorderFieldsProps {
  borders: BorderSettings
  onChange: (patch: Partial<BorderSettings>) => void
  // Picks the automatic line colour.
  lightGround: boolean
  scene: BorderSceneState
  // The parks the route passes through, as the live map found them (null: its tiles not read yet; left out: no live
  // map to look); the map in the background only.
  parkNames?: string[] | null
  // The map in the background offers parks and names; the sticker neither.
  parks?: boolean
  names?: boolean
}

// The section Granice i parki, the same for the map in the background and the map sticker: the lines first, then
// the names and the parks that sit on them, then which countries step back. Each group carries its own hint.
export default function BorderSettingsFields({ borders, onChange, lightGround, scene, parks = false, names = true, parkNames }: BorderFieldsProps) {
  const { t } = useTranslation()
  const autoColor = borderColors({ color: null }, lightGround).line
  const lines = borders.level !== 'none'
  const dataFont = useAppStore((s) => s.statsStyle.fontFamily)
  const titleFont = useAppStore((s) => s.titleStyle.fontFamily)
  const autoPark = parkColors({ parkColor: null }, lightGround).line
  const moved = Object.keys(borders.offsets).length > 0
  const showsNames = names && lines && borders.names
  const showsParkNames = parks && borders.parks && borders.parkNames
  // The drag hint stands once, by the first names on the card.
  const dragHere: 'names' | 'parks' | null = !parks ? null : showsNames ? 'names' : showsParkNames ? 'parks' : null
  const dragHint = (
    <>
      <p className="hint">{t('map.borders.dragHint')}</p>
      {moved && (
        <button type="button" className="link-btn border-reset-places" onClick={() => onChange({ offsets: {} })}>
          {t('map.borders.resetPlaces')}
        </button>
      )}
    </>
  )
  const linesHint = !lines ? t('map.borders.noneHint') : [t(parks ? 'map.borders.hint' : 'map.borders.stickerHint'), borders.level === 'regions' ? t('map.borders.regionsHint') : ''].filter(Boolean).join(' ')

  return (
    <div className="border-fields">
      <BorderStatus scene={scene} />
      <BorderGroup title={t('map.borders.groups.lines')}>
        <Segmented label={t('map.borders.level')} showLabel value={borders.level} options={BORDER_LEVELS.map((value) => ({ value, label: t(`map.borders.levels.${value}`) }))} onChange={(level) => onChange({ level })} />
        {lines && (
          <>
            <Segmented label={t('map.borders.line')} showLabel value={borders.line} options={BORDER_LINES.map((value) => ({ value, label: t(`map.borders.lines.${value}`) }))} onChange={(line) => onChange({ line })} />
            <ColorField
              label={t('map.borders.color')}
              value={borders.color ?? autoColor}
              onChange={(color) => onChange({ color })}
              reset={borders.color != null ? { label: t('map.borders.auto'), onReset: () => onChange({ color: null }) } : null}
            />
            <CheckboxField label={t('map.borders.crossings')} checked={borders.crossings} onChange={(crossings) => onChange({ crossings })} />
          </>
        )}
        <p className="hint">{linesHint}</p>
      </BorderGroup>

      {names && lines && (
        <BorderGroup title={t('map.borders.groups.names')}>
          <CheckboxField label={t('map.borders.names')} checked={borders.names} onChange={(on) => onChange({ names: on })} />
          {borders.names && (
            <details className="trip-options border-look">
              <summary>{t('map.borders.namesLook')}</summary>
              <Segmented label={t('map.borders.nameWhich')} showLabel value={borders.nameWhich} options={NAME_WHICH.map((value) => ({ value, label: t(`map.borders.nameWhichOptions.${value}`) }))} onChange={(nameWhich) => onChange({ nameWhich })} />
              <LabelLookFields look={borders.nameLook} defaults={DEFAULT_NAME_LOOK} styleFont={dataFont} autoColor={borders.color ?? autoColor} sample={scene.countries[0]?.name} onChange={(nameLook) => onChange({ nameLook })} />
            </details>
          )}
          {dragHere === 'names' && dragHint}
        </BorderGroup>
      )}

      {parks && (
        <BorderGroup title={t('map.borders.groups.parks')}>
          <CheckboxField label={t('map.borders.parks')} checked={borders.parks} onChange={(on) => onChange({ parks: on })} />
          {borders.parks && (
            <details className="trip-options border-look">
              <summary>{t('map.borders.parksLook')}</summary>
              <Segmented label={t('map.borders.parkLook')} showLabel value={borders.parkLook} options={PARK_LOOKS.map((value) => ({ value, label: t(`map.borders.parkLooks.${value}`) }))} onChange={(parkLook) => onChange({ parkLook })} />
              <ColorField
                label={t('map.borders.parkColor')}
                value={borders.parkColor ?? autoPark}
                onChange={(parkColor) => onChange({ parkColor })}
                reset={borders.parkColor != null ? { label: t('map.borders.auto'), onReset: () => onChange({ parkColor: null }) } : null}
              />
              <CheckboxField label={t('map.borders.parkNames')} checked={borders.parkNames} onChange={(parkNames) => onChange({ parkNames })} />
              {borders.parkNames && <LabelLookFields look={borders.parkLabel} defaults={DEFAULT_PARK_LABEL} styleFont={titleFont} autoColor={borders.parkColor ?? autoPark} onChange={(parkLabel) => onChange({ parkLabel })} />}
            </details>
          )}
          {borders.parks && parkNames !== undefined && <p className="hint">{parkNames === null ? t('map.borders.parksLooking') : parkNames.length ? t('map.borders.parksFound', { names: parkNames.join(', ') }) : t('map.borders.parksNone')}</p>}
          {dragHere === 'parks' && dragHint}
        </BorderGroup>
      )}

      <DimChips borders={borders} onChange={onChange} scene={scene} />
    </div>
  )
}

// A titled run of fields inside the section; the title is a label, not a heading of its own section.
function BorderGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <div className="border-group" role="group" aria-labelledby={id}>
      <span id={id} className="border-group-title">
        {title}
      </span>
      {children}
    </div>
  )
}

// What the lookup of countries is doing, in one line under the section's title: announced to screen readers,
// with a way to ask again when it failed. Quiet once the countries are known.
function BorderStatus({ scene }: { scene: BorderSceneState }) {
  const { t } = useTranslation()
  const message =
    scene.status === 'loading' ? t('map.borders.loading') : scene.status === 'error' ? t('map.borders.failed') : scene.status === 'ready' && !scene.countries.length ? t('map.borders.noCountries') : null
  return (
    <div className="border-status" role="status" aria-live="polite">
      {message && (
        <>
          <p className={scene.status === 'error' ? 'border-status-text is-error' : 'border-status-text'}>{message}</p>
          {scene.status === 'error' && (
            <Button size="sm" onClick={scene.retry}>
              {t('map.borders.retry')}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

// Which countries are dimmed: „only visited” first, then each country in view.
function DimChips({ borders, onChange, scene }: Pick<BorderFieldsProps, 'borders' | 'onChange' | 'scene'>) {
  const { t } = useTranslation()
  const routeColor = useAppStore((s) => s.routeStyle.color)
  const title = t('map.borders.dim')
  if (scene.countries.length < 2) return null
  const countries = [...scene.countries].sort((a, b) => Number(scene.visited.has(b.code)) - Number(scene.visited.has(a.code)) || a.name.localeCompare(b.name))
  const preset = borders.dimUnvisited && !Object.keys(borders.dim).length
  return (
    <BorderGroup title={title}>
      <div className="filter-chips">
        <button type="button" className="filter-chip dim-preset" aria-pressed={preset} onClick={() => onChange({ dimUnvisited: !preset, dim: {} })}>
          {t('map.borders.onlyVisited')}
        </button>
        {countries.map((c) => {
          const visited = scene.visited.has(c.code)
          const on = isDimmed(borders, c.code, visited)
          return (
            <button key={c.code} type="button" className="filter-chip" aria-pressed={on} onClick={() => onChange({ dim: { ...borders.dim, [c.code]: !on } })}>
              {visited && <span className="chip-route-dot" style={{ background: routeColor }} title={t('map.borders.onRoute')} aria-label={t('map.borders.onRoute')} />}
              {c.name}
            </button>
          )
        })}
      </div>
      <p className="hint">{t('map.borders.dimHint')}</p>
    </BorderGroup>
  )
}

interface LabelLookProps {
  look: LabelLook
  defaults: LabelLook
  // The card style's font, used while the names have none of their own.
  styleFont: string
  autoColor: string
  sample?: string
  onChange: (look: LabelLook) => void
}

// Size, font, letters, colour and ring of a set of names.
function LabelLookFields({ look, defaults, styleFont, autoColor, sample, onChange }: LabelLookProps) {
  const { t } = useTranslation()
  const set = (patch: Partial<LabelLook>) => onChange({ ...look, ...patch })
  return (
    <>
      <SliderField label={t('map.borders.nameSize')} unit="%" min={50} max={250} step={5} value={look.size} defaultValue={defaults.size} onChange={(size) => set({ size })} />
      <FontField value={look.font ?? styleFont} sample={sample} onChange={(font) => set({ font })} reset={look.font != null ? { label: t('map.borders.fromStyle'), onReset: () => set({ font: null }) } : null} />
      <Segmented label={t('map.borders.nameCase')} showLabel value={look.case} options={LABEL_CASES.map((value) => ({ value, label: t(`map.borders.nameCases.${value}`) }))} onChange={(c) => set({ case: c })} />
      <CheckboxField label={t('map.borders.italic')} checked={look.italic} onChange={(italic) => set({ italic })} />
      <ColorField label={t('map.borders.nameColor')} value={look.color ?? autoColor} onChange={(color) => set({ color })} reset={look.color != null ? { label: t('map.borders.auto'), onReset: () => set({ color: null }) } : null} />
      <Segmented label={t('map.borders.halo')} showLabel value={look.halo} options={LABEL_HALOS.map((value) => ({ value, label: t(`map.borders.halos.${value}`) }))} onChange={(halo) => set({ halo })} />
    </>
  )
}
