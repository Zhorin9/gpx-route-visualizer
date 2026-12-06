import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Button from '../../components/ui/Button'
import Segmented from '../../components/ui/Segmented'
import { distanceIn, distanceToKm } from '../../core/units'
import type { TKey } from '../../i18n'
import { useAppStore } from '../../store/useAppStore'
import { applyOverrides, type WeatherGroup, type WeatherOverrides, type WeatherVariant, type WindRel } from './model'
import { useWeatherSummary } from './hooks'
import { weatherProvider } from './provider'
import { loadWeather } from './store'

const VARIANTS: WeatherVariant[] = ['chip', 'card', 'note']
const WIND: WindRel[] = ['head', 'side', 'tail']
const GROUPS: WeatherGroup[] = ['clear', 'cloud', 'fog', 'drizzle', 'rain', 'snow', 'storm']

// Input values are in the shown unit; the document keeps metric, so the conversion sits here.
const toShownTemp = (c: number, imperial: boolean) => (imperial ? c * 1.8 + 32 : c)
const fromShownTemp = (v: number, imperial: boolean) => (imperial ? (v - 32) / 1.8 : v)

// A whole or decimal number, negative too, with a dot or a comma: what a temperature can be.
const NUMBER = /^-?\d+([.,]\d+)?$/
const shownNumber = (v: number | null) => (v == null ? '' : String(Math.round(v * 10) / 10))

// The text stays as typed while editing ("-", "2,"), so a half-typed number is never thrown away;
// it is stored once it reads as a number, and emptied it goes back to the fetched value.
function NumberInput({ id, label, value, auto, onChange }: { id: string; label: string; value: number | null; auto: number | null; onChange: (v: number | null) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={draft ?? shownNumber(value)}
        placeholder={shownNumber(auto)}
        onFocus={() => setDraft(shownNumber(value))}
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          const raw = e.target.value
          setDraft(raw)
          const text = raw.trim()
          if (text === '') onChange(null)
          else if (NUMBER.test(text)) onChange(Number(text.replace(',', '.')))
        }}
      />
    </div>
  )
}

export default function WeatherFields() {
  const { t } = useTranslation()
  const id = useId()
  const settings = useAppStore((s) => s.weather)
  const updateWeather = useAppStore((s) => s.updateWeather)
  const units = useAppStore((s) => s.statsContent.units)
  const imperial = units === 'imperial'
  const { status, summary, query } = useWeatherSummary()
  const o = settings.overrides
  const shown = applyOverrides(summary, o)
  const setOverrides = (patch: Partial<WeatherOverrides>) => updateWeather({ overrides: { ...o, ...patch } })

  const numberInput = (key: string, label: string, value: number | null, auto: number | null, onChange: (v: number | null) => void) => (
    <NumberInput id={`${id}-${key}`} label={label} value={value} auto={auto} onChange={onChange} />
  )

  const service = weatherProvider.name
  const statusText = query == null ? t('weather.status.none') : t(`weather.status.${status}` as TKey, { service })

  return (
    <>
      <p className="hint">{t('weather.hint', { service })}</p>
      <Segmented
        label={t('weather.variantLabel')}
        value={settings.variant}
        options={VARIANTS.map((v) => ({ value: v, label: t(`weather.variant.${v}` as TKey) }))}
        onChange={(variant) => updateWeather({ variant })}
        showLabel
      />
      {numberInput(
        'temp',
        t('weather.fields.temp', { unit: imperial ? '°F' : '°C' }),
        o.tempC == null ? null : toShownTemp(o.tempC, imperial),
        summary == null ? null : toShownTemp(summary.tempC, imperial),
        (v) => setOverrides({ tempC: v == null ? null : fromShownTemp(v, imperial) }),
      )}
      {numberInput(
        'wind',
        t('weather.fields.wind', { unit: imperial ? 'mph' : 'km/h' }),
        o.windKmh == null ? null : distanceIn(o.windKmh, units),
        summary == null ? null : distanceIn(summary.windKmh, units),
        (v) => setOverrides({ windKmh: v == null ? null : distanceToKm(v, units) }),
      )}
      {numberInput(
        'precip',
        t('weather.fields.precip'),
        o.precipMm,
        summary?.precipMm ?? null,
        (v) => setOverrides({ precipMm: v }),
      )}
      <Segmented<WindRel | 'auto'>
        label={t('weather.fields.windRel')}
        value={o.windRel ?? 'auto'}
        options={[{ value: 'auto', label: t('weather.auto') }, ...WIND.map((w) => ({ value: w, label: t(`weather.wind.${w}` as TKey) }))]}
        onChange={(v) => setOverrides({ windRel: v === 'auto' ? null : v })}
        showLabel
      />
      <div className="field">
        <label htmlFor={`${id}-group`} className="field-label">
          {t('weather.fields.group')}
        </label>
        <select id={`${id}-group`} value={o.group ?? ''} onChange={(e) => setOverrides({ group: (e.target.value || null) as WeatherGroup | null })}>
          <option value="">{t('weather.auto')}</option>
          {GROUPS.map((g) => (
            <option key={g} value={g}>
              {t(`weather.groups.${g}` as TKey)}
            </option>
          ))}
        </select>
      </div>
      <p className="hint">{statusText}</p>
      {query != null && (
        <Button onClick={() => loadWeather(query, true)} disabled={status === 'loading'}>
          {t('weather.refresh', { service })}
        </Button>
      )}
      {shown.tempC == null && shown.windKmh == null && <p className="hint">{t('weather.manualHint')}</p>}
      <Button onClick={() => updateWeather({ shown: false })}>{t('weather.hide')}</Button>
    </>
  )
}
