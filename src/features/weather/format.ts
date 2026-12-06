import { distanceIn, type Units } from '../../core/units'
import { formatNumber } from '../../utils/format'
import type { ShownWeather, WeatherShow } from './model'

// Words that need translating, passed in so the composition stays plain and testable.
export interface WeatherWords {
  // "headwind", "tailwind", "crosswind"; null when the wind has no side yet.
  windRel: string | null
  // "sunny", "rain"; null when there is no sky to name.
  sky: string | null
}

// The sticker's values as printed, each null when switched off or without a value.
export interface WeatherParts {
  temp: string | null
  wind: string | null
  precip: string | null
  desc: string | null
}

export const tempText = (tempC: number, units: Units) =>
  units === 'imperial' ? `${formatNumber(tempC * 1.8 + 32)}°F` : `${formatNumber(tempC)}°C`

export const windText = (kmh: number, units: Units) => `${formatNumber(distanceIn(kmh, units))} ${units === 'imperial' ? 'mph' : 'km/h'}`

export const precipText = (mm: number) => `${formatNumber(mm, 1)} mm`

export function weatherParts(shown: ShownWeather, show: WeatherShow, units: Units, words: WeatherWords): WeatherParts {
  const wind = show.wind && shown.windKmh != null ? windText(shown.windKmh, units) : null
  return {
    temp: show.temp && shown.tempC != null ? tempText(shown.tempC, units) : null,
    // The ride-relative side is appended only when asked for.
    wind: wind && show.windDir && words.windRel ? `${wind} ${words.windRel}` : wind,
    precip: show.precip && shown.precipMm != null ? precipText(shown.precipMm) : null,
    desc: show.desc ? words.sky : null,
  }
}

export const hasParts = (parts: WeatherParts) => Object.values(parts).some((p) => p != null)

// Breaks a text into lines no wider than `maxWidth`, at spaces; a single word wider than that keeps a line of its own.
export function wrapWords(text: string, maxWidth: number, measure: (text: string) => number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (line && measure(next) > maxWidth) {
      lines.push(line)
      line = word
    } else line = next
  }
  if (line) lines.push(line)
  return lines
}
