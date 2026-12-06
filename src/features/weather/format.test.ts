import { describe, expect, it } from 'vitest'
import { hasParts, weatherParts, wrapWords } from './format'
import { DEFAULT_WEATHER_SHOW, type ShownWeather } from './model'

const shown: ShownWeather = { tempC: 24, windKmh: 30, gustKmh: 40, precipMm: 6, group: 'rain', windRel: 'head' }
const words = { windRel: 'w twarz', sky: 'deszcz' }

describe('wrapWords', () => {
  const measure = (text: string) => text.length * 10

  it('keeps a short text on one line', () => {
    expect(wrapWords('Wiatr: 30 km/h.', 500, measure)).toEqual(['Wiatr: 30 km/h.'])
  })

  it('breaks at spaces so no line is wider than the limit', () => {
    const lines = wrapWords('Pogoda: deszcz, 24°C. Wiatr: 30 km/h w twarz. Opady: 6 mm.', 200, measure)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.every((l) => measure(l) <= 200)).toBe(true)
    expect(lines.join(' ')).toBe('Pogoda: deszcz, 24°C. Wiatr: 30 km/h w twarz. Opady: 6 mm.')
  })

  it('gives a word longer than the limit a line of its own', () => {
    expect(wrapWords('a bardzodlugiewyrazenie b', 50, measure)).toEqual(['a', 'bardzodlugiewyrazenie', 'b'])
  })
})

describe('weatherParts', () => {
  it('prints temperature, wind and rain by default, without the wind side or the sky word', () => {
    const parts = weatherParts(shown, DEFAULT_WEATHER_SHOW, 'metric', words)
    expect(parts.temp).toBe('24°C')
    expect(parts.wind).toMatch(/^30 km\/h$/)
    expect(parts.precip).toMatch(/^6[.,]0 mm$/)
    expect(parts.desc).toBeNull()
  })

  it('adds the wind side only when its switch is on', () => {
    expect(weatherParts(shown, { ...DEFAULT_WEATHER_SHOW, windDir: true }, 'metric', words).wind).toBe('30 km/h w twarz')
  })

  it('leaves out a wind side that is not known', () => {
    expect(weatherParts(shown, { ...DEFAULT_WEATHER_SHOW, windDir: true }, 'metric', { ...words, windRel: null }).wind).toBe('30 km/h')
  })

  it('drops what is switched off or has no value', () => {
    const parts = weatherParts({ ...shown, precipMm: null }, { ...DEFAULT_WEATHER_SHOW, temp: false }, 'metric', words)
    expect(parts.temp).toBeNull()
    expect(parts.precip).toBeNull()
  })

  it('shows imperial units', () => {
    const parts = weatherParts(shown, DEFAULT_WEATHER_SHOW, 'imperial', words)
    expect(parts.temp).toBe('75°F')
    expect(parts.wind).toMatch(/mph$/)
  })

  it('names the sky when asked', () => {
    expect(weatherParts(shown, { ...DEFAULT_WEATHER_SHOW, desc: true }, 'metric', words).desc).toBe('deszcz')
  })
})

describe('hasParts', () => {
  it('is false when everything is switched off', () => {
    const none = { temp: false, wind: false, precip: false, desc: false, windDir: false }
    expect(hasParts(weatherParts(shown, none, 'metric', words))).toBe(false)
    expect(hasParts(weatherParts(shown, DEFAULT_WEATHER_SHOW, 'metric', words))).toBe(true)
  })
})
