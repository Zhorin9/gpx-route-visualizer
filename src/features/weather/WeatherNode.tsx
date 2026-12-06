import { Group, Text } from 'react-konva'
import { useTranslation } from 'react-i18next'
import DraggableElement from '../../core/canvas/DraggableElement'
import { canvasElement } from '../../core/canvas/registry'
import { FORMATS, bottomInset } from '../../core/formats/registry'
import IconGlyph from '../../components/place/IconGlyph'
import useIconLook from '../../components/place/useIconLook'
import type { TKey } from '../../i18n'
import { useStickerColor } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { konvaFontStyle } from '../../utils/fonts'
import { measureTextWidth } from '../../utils/measureText'
import { PROFILE_KIND, profileHeight } from '../elevation-profile/types'
import { hasParts, weatherParts, wrapWords } from './format'
import { applyOverrides, GROUP_ICON, WEATHER_KIND, weatherShow, type ShownWeather } from './model'
import { useWeatherSummary } from './hooks'

// A strip and a sentence are one line of 30 px beside a 40 px icon; the hero is a large temperature
// with a small line under it, beside a larger icon.
const LINE = 30
const LINE_ICON = 40
const HERO = 76
const SMALL = 28
const HERO_ICON = 64
const GAP = 16
const HERO_GAP = 4
const MARGIN = 48
// A sentence wraps to this share of the frame's width, so it never runs past the edge.
const NOTE_WIDTH = 0.62
// Kept between the sticker and the elevation profile under it.
const PROFILE_GAP = 24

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
  const show = weatherShow(settings)
  const group = shown.group
  const parts = weatherParts(shown, show, units, {
    windRel: shown.windRel ? t(`weather.wind.${shown.windRel}` as TKey) : null,
    sky: group ? t(`weather.groups.${group}` as TKey) : null,
  })
  // With everything switched off, or nothing known yet, there is nothing to print; the editor says why.
  if (!hasParts(parts)) return null

  const fontStyle = konvaFontStyle(fontFamily)
  const { h, safeZone } = FORMATS[aspectKey]
  const hero = settings.variant === 'card'
  const iconSize = hero ? HERO_ICON : LINE_ICON

  // The text blocks, each with its own size: the hero's temperature stands apart from the rest.
  const blocks: { text: string; size: number }[] = []
  if (hero) {
    if (parts.temp) blocks.push({ text: parts.temp, size: HERO })
    const small = [parts.desc, parts.wind, parts.precip].filter(Boolean).join(' · ')
    if (small) blocks.push({ text: small, size: SMALL })
  } else if (settings.variant === 'note') {
    const adjective = show.desc && group ? t(`weather.adjective.${group}` as TKey) : null
    const sky = [adjective, parts.temp].filter(Boolean).join(', ')
    const sentences = [
      sky && t('weather.note.sky', { value: sky }),
      parts.wind && t('weather.note.wind', { value: parts.wind }),
      parts.precip && t('weather.note.precip', { value: parts.precip }),
    ].filter(Boolean)
    const maxWidth = FORMATS[aspectKey].w * NOTE_WIDTH - iconSize - GAP
    for (const line of wrapWords(sentences.join(' '), maxWidth, (text) => measureTextWidth(text, fontFamily, LINE, fontStyle))) blocks.push({ text: line, size: LINE })
  } else {
    blocks.push({ text: [parts.desc, parts.temp, parts.wind, parts.precip].filter(Boolean).join(' · '), size: LINE })
  }

  const textWidth = Math.max(0, ...blocks.map((b) => measureTextWidth(b.text, fontFamily, b.size, fontStyle)))
  const textHeight = blocks.reduce((sum, b) => sum + b.size, 0) + (blocks.length - 1) * HERO_GAP
  const width = Math.ceil(iconSize + GAP + textWidth)
  const height = Math.max(iconSize, textHeight)

  // Bottom left, above the map credit; with the elevation profile there, just above the profile.
  const x = (safeZone?.left ?? 0) + MARGIN
  const floor = h - Math.min(bottomInset(aspectKey), (safeZone?.bottom ?? 0) + MARGIN)
  const profileTop = profile.layout === 'overlay' ? h - profileHeight(profile) : h - bottomInset(aspectKey) - profileHeight(profile)
  const y = (profileShown ? Math.min(floor, profileTop - PROFILE_GAP) : floor) - height

  let top = (height - textHeight) / 2
  return (
    <DraggableElement kind={WEATHER_KIND} width={width} height={height} defaultX={x} defaultY={y}>
      <Group x={iconSize / 2} y={height / 2}>
        <IconGlyph icon={GROUP_ICON[group ?? 'cloud']} size={iconSize} finish={finish} color={color} paper={paper} />
      </Group>
      {blocks.map((block, i) => {
        const at = top
        top += block.size + HERO_GAP
        return (
          <Text
            key={i}
            text={block.text}
            x={iconSize + GAP}
            y={at}
            fontSize={block.size}
            fontFamily={fontFamily}
            fontStyle={fontStyle}
            fill={color}
            listening={false}
            perfectDrawEnabled={false}
          />
        )
      })}
    </DraggableElement>
  )
}
