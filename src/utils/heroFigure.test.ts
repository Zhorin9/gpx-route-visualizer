import { describe, expect, it } from 'vitest'
import { heroChoices, heroContent, heroFigure, heroLayout, type HeroFonts, type HeroInput, type Measure } from './heroFigure'
import { SUMMARY_FIGURES, newSlide, seriesRoute, type FigureSource } from './series'
import type { GpxPoint } from '../types'

const points: GpxPoint[] = Array.from({ length: 11 }, (_, i) => ({ lat: 46 + i * 0.01, lon: 10, ele: 1000 + i * 50, time: Date.UTC(2026, 6, 14, 6, i * 10) }))

// A stand-in font: every glyph 0.6 em wide, digits 0.72 em tall, no descenders.
const sizeOf = (font: string) => Number(/(\d+)px/.exec(font)![1])
const measure: Measure = (text, font) => ({ width: text.length * 0.6 * sizeOf(font), ascent: 0.72 * sizeOf(font), descent: 0 })
const px = (s: number) => `${Math.round(s)}px x`
const fonts: HeroFonts = { number: px, unit: px, label: px, caption: px }

// A 4:5 frame: the band between Instagram's safe zones and the padding.
const W = 1080
const H = 1350
const PAD = W * 0.08
const SAFE = H * 0.08
const input = (over: Partial<HeroInput> = {}): HeroInput => ({
  w: W,
  top: SAFE + PAD,
  bottom: H - SAFE - PAD,
  pad: PAD,
  unit: W,
  align: 'center',
  label: 'PRZEWYŻSZENIE',
  parts: { value: '2 340', unit: 'm' },
  captionLines: ['tyle w pionie w trzy dni'],
  ...over,
})

describe('hero layout', () => {
  it('makes a long number smaller than a short one', () => {
    const short = heroLayout(input({ parts: { value: '342', unit: 'm' } }), fonts, measure)
    const long = heroLayout(input({ parts: { value: '12 345 678', unit: 'm' } }), fonts, measure)
    expect(long.number.size).toBeLessThan(short.number.size)
  })

  it('keeps the number and its unit inside the padding', () => {
    for (const value of ['7', '2 340', '1 234 567 890']) {
      const lay = heroLayout(input({ parts: { value, unit: 'km/h' } }), fonts, measure)
      const right = lay.unit!.x + measure('km/h', px(lay.unit!.size)).width
      expect(lay.number.x).toBeGreaterThanOrEqual(PAD - 1)
      expect(right).toBeLessThanOrEqual(W - PAD + 1)
    }
  })

  it('sets the unit on the number’s baseline, smaller', () => {
    const lay = heroLayout(input(), fonts, measure)
    expect(lay.unit!.y).toBe(lay.number.y)
    expect(lay.unit!.size).toBeLessThan(lay.number.size * 0.5)
  })

  it('lets a single digit grow only up to its share of the height, clear of the caption', () => {
    const lay = heroLayout(input({ parts: { value: '7', unit: 'dni' } }), fonts, measure)
    const digit = 0.72 * lay.number.size
    expect(digit).toBeLessThanOrEqual((input().bottom - input().top) * 0.45 + 1)
    expect(lay.caption!.y - lay.caption!.size * 0.72).toBeGreaterThan(lay.number.y)
  })

  it('stays between the safe zones, with many caption lines too', () => {
    for (const lines of [[], ['jedna'], Array(6).fill('linia podpisu')]) {
      const lay = heroLayout(input({ captionLines: lines }), fonts, measure)
      expect(lay.inkTop).toBeGreaterThanOrEqual(input().top - 1)
      expect(lay.inkBottom).toBeLessThanOrEqual(input().bottom + 1)
    }
  })

  it('lines everything up on the left edge when asked', () => {
    const lay = heroLayout(input({ align: 'left' }), fonts, measure)
    expect([lay.label!.x, lay.number.x, lay.caption!.x]).toEqual([PAD, PAD, PAD])
  })

  it('leaves the label out when there is none', () => {
    expect(heroLayout(input({ label: ' ' }), fonts, measure).label).toBeNull()
  })
})

describe('hero content', () => {
  const source: FigureSource = { route: null, units: 'metric', movingMs: null, durationMs: null, gainM: null, days: 3 }
  const slide = { ...newSlide('summary'), summaryStyle: 'hero' as const }

  it('takes the typed number without a route, and the first figure with one', () => {
    expect(heroFigure(slide, false)).toBe('custom')
    expect(heroFigure(slide, true)).toBe(slide.figures![0])
  })

  it('draws the typed number and unit, with no label unless one is typed', () => {
    expect(heroContent({ ...slide, heroValue: ' 7 ', heroUnit: 'dni' }, source)).toEqual({ label: '', parts: { value: '7', unit: 'dni' } })
    expect(heroContent({ ...slide, heroLabel: 'Lofoty' }, source).label).toBe('Lofoty')
  })

  it('names a route figure after itself unless a label is typed', () => {
    expect(heroContent({ ...slide, heroFigure: 'days' }, source)).toEqual({ label: 'Dni', parts: { value: '3', unit: '' } })
  })

  it('keeps a typed number when a route comes later', () => {
    const typed = { ...slide, heroValue: '7', heroUnit: 'dni' }
    expect(heroFigure(typed, true)).toBe('custom')
    expect(heroContent(typed, { ...source, route: seriesRoute(points, []) }).parts).toEqual({ value: '7', unit: 'dni' })
  })

  it('keeps a picked figure over a typed number', () => {
    expect(heroFigure({ ...slide, heroValue: '7', heroFigure: 'gain' }, true)).toBe('gain')
  })
})

describe('hero choices', () => {
  const slide = { ...newSlide('summary'), summaryStyle: 'hero' as const }

  it('offers every figure and the typed number with a route', () => {
    expect(heroChoices(slide, true)).toEqual([...SUMMARY_FIGURES, 'custom'])
  })

  it('offers the typed number without a route', () => {
    expect(heroChoices(slide, false)).toEqual(['custom'])
  })

  it('still shows a route figure once the route is gone, with the way out to a typed number', () => {
    expect(heroChoices({ ...slide, heroFigure: 'distance' }, false)).toEqual(['distance', 'custom'])
  })
})
