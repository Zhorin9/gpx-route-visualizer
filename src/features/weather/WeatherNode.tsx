import { Group, Rect, Text } from 'react-konva'
import { useTranslation } from 'react-i18next'
import DraggableElement from '../../core/canvas/DraggableElement'
import { canvasElement } from '../../core/canvas/registry'
import { FORMATS, bottomInset } from '../../core/formats/registry'
import { distanceIn, type Units } from '../../core/units'
import IconGlyph from '../../components/place/IconGlyph'
import useIconLook from '../../components/place/useIconLook'
import type { TKey } from '../../i18n'
import { useStickerColor } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { konvaFontStyle } from '../../utils/fonts'
import { formatNumber } from '../../utils/format'
import { measureTextWidth } from '../../utils/measureText'
import { PROFILE_KIND, profileHeight } from '../elevation-profile/types'
import { applyOverrides, GROUP_ICON, WEATHER_KIND, type ShownWeather } from './model'
import { useWeatherSummary } from './hooks'

const SIZE = 30
const ICON = 40
const MARGIN = 48
const PAD = 16
const CARD_W = 230
// Kept between the sticker and the elevation profile under it.
const GAP = 24

const tempText = (tempC: number, units: Units) =>
  units === 'imperial' ? `${formatNumber(tempC * 1.8 + 32)}°F` : `${formatNumber(tempC)}°C`

const windText = (kmh: number, units: Units) => `${formatNumber(distanceIn(kmh, units))} ${units === 'imperial' ? 'mph' : 'km/h'}`

const precipText = (mm: number) => `${formatNumber(mm, 1)} mm`

export default function WeatherNode() {
  const settings = useAppStore((s) => s.weather)
  const units = useAppStore((s) => s.statsContent.units)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const fontFamily = useAppStore((s) => s.statsStyle.fontFamily)
  const ownColor = useAppStore((s) => s.statsStyle.color)
  const sticker = useStickerColor(0)
  const color = sticker ?? ownColor
  const { finish, paper } = useIconLook()
  useAppStore((s) => s.fontsVersion)
  const { t } = useTranslation()
  const { summary } = useWeatherSummary()
  const profile = useAppStore((s) => s.profile)
  const profileShown = canvasElement(PROFILE_KIND)?.useIsAvailable() ?? false
  const shown: ShownWeather = applyOverrides(summary, settings.overrides)
  // Without a temperature or a wind there is nothing to print; the editor says why.
  if (shown.tempC == null && shown.windKmh == null) return null
  const group = shown.group ?? 'cloud'
  const fontStyle = konvaFontStyle(fontFamily)
  const { h, safeZone } = FORMATS[aspectKey]
  const windLabel = shown.windRel ? t(`weather.wind.${shown.windRel}` as TKey) : null
  const temp = shown.tempC == null ? null : tempText(shown.tempC, units)
  const wind = shown.windKmh == null ? null : windText(shown.windKmh, units)
  const precip = shown.precipMm == null ? null : precipText(shown.precipMm)
  const icon = <IconGlyph icon={GROUP_ICON[group]} size={ICON} finish={finish} color={color} paper={paper} />

  const chipLine = [temp, wind && (windLabel ? `${wind} ${windLabel}` : wind)].filter(Boolean).join(' · ')
  const note = t('weather.note', {
    weather: t(`weather.adjective.${group}` as TKey),
    wind: windLabel ?? t('weather.windUnknown'),
    mood: t(`weather.mood.${shown.windRel ?? 'side'}` as TKey),
  })

  // Chip and note are one line; a card stacks its three values.
  const lines = settings.variant === 'card' ? [temp, wind && (windLabel ? `${wind} ${windLabel}` : wind), precip].filter((l): l is string => l != null) : [settings.variant === 'note' ? note : chipLine]
  const textWidth = Math.max(0, ...lines.map((l) => measureTextWidth(l, fontFamily, SIZE, fontStyle)))
  // A card grows with its longest line; the chip and the note are as wide as their text.
  const width = settings.variant === 'card' ? Math.max(CARD_W, Math.ceil(textWidth) + PAD * 2) : Math.ceil(ICON + PAD + textWidth)
  const height = settings.variant === 'card' ? PAD * 2 + ICON + 12 + lines.length * (SIZE + 6) : Math.max(ICON, SIZE)

  // Bottom left, above the map credit; with the elevation profile there, just above the profile.
  const x = (safeZone?.left ?? 0) + MARGIN
  const floor = h - Math.min(bottomInset(aspectKey), (safeZone?.bottom ?? 0) + MARGIN)
  const profileTop = profile.layout === 'overlay' ? h - profileHeight(profile) : h - bottomInset(aspectKey) - profileHeight(profile)
  const y = (profileShown ? Math.min(floor, profileTop - GAP) : floor) - height

  return (
    <DraggableElement kind={WEATHER_KIND} width={width} height={height} defaultX={x} defaultY={y}>
      {settings.variant === 'card' && <Rect width={width} height={height} fill={paper} cornerRadius={12} listening={false} perfectDrawEnabled={false} />}
      <Group x={settings.variant === 'card' ? PAD : 0} y={settings.variant === 'card' ? PAD : 0}>
        <Group x={ICON / 2} y={ICON / 2}>
          {icon}
        </Group>
        {settings.variant === 'card' ? (
          lines.map((line, i) => (
            <Text
              key={i}
              text={line}
              x={0}
              y={ICON + 12 + i * (SIZE + 6)}
              fontSize={SIZE}
              fontFamily={fontFamily}
              fontStyle={fontStyle}
              fill={color}
              listening={false}
              perfectDrawEnabled={false}
            />
          ))
        ) : (
          <Text
            text={lines[0]}
            x={ICON + PAD}
            y={(ICON - SIZE) / 2}
            fontSize={SIZE}
            fontFamily={fontFamily}
            fontStyle={fontStyle}
            fill={color}
            listening={false}
            perfectDrawEnabled={false}
          />
        )}
      </Group>
    </DraggableElement>
  )
}
