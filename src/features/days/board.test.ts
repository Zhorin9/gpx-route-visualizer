import { describe, expect, it } from 'vitest'
import { FORMATS } from '../../core/formats/registry'
import { DEFAULT_COLLAGE } from '../../store/defaults'
import { contrastRatio } from '../../utils/color'
import { projectLook } from '../../utils/series'
import { BUILT_IN_TEMPLATES } from '../../utils/templates'
import type { AspectKey, DayEdit } from '../../types'
import type { BarsInput } from './bars'
import { SHORT_MAX, autoShort, boardColors, boardLayout, boardLook, titleRows, type BoardColors } from './board'
import type { DayRow } from './model'
import { DAY_PRESETS, presetLook, rolesOf, rolesOn, type DayPresetId } from './roles'

const fake = {
  font: '',
  measureText(text: string): Partial<TextMetrics> {
    const width = text.length * Number(/([\d.]+)px/.exec(fake.font)?.[1]) * 0.45
    return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, actualBoundingBoxAscent: 0, actualBoundingBoxDescent: 0 }
  },
}
const ctx = fake as unknown as CanvasRenderingContext2D

const day = (i: number, edit: DayEdit = {}): DayRow =>
  ({ key: `p${i}`, kind: 'day', n: i + 1, hidden: false, date: `2026-06-${10 + i}`, name: 'Przez Połoninę Wetlińską aż na koniec świata', from: '', to: 'Cisna', km: 21.4, gain: 1120, edit }) as DayRow

const input = (aspect: AspectKey, rows: DayRow[], title = 'Bieszczady', over: Partial<BarsInput> = {}): BarsInput => {
  const { w, h, safeZone } = FORMATS[aspect]
  return { w, h, safe: safeZone, poster: {}, title, rows, totals: { days: rows.length, km: 187, gain: 13340 }, units: 'metric', roles: rolesOf(boardLook('Inter')), faces: {} as never, photos: new Map(), ...over }
}

const NAMES = ['Hel', 'Połonina', 'Połonina Wetlińska', 'Najdłuższa wyprawa przez Tatry']
const cases = (['4:5', '9:16', '1:1', '16:9'] as const).flatMap((aspect) => [1, 5, 7].flatMap((count) => NAMES.map((name) => ({ aspect, count, name }))))

describe('the board', () => {
  it.each(cases)('fits $aspect with $count days named "$name"', ({ aspect, count, name }) => {
    const data = input(aspect, Array.from({ length: count }, (_, i) => day(i, { short: name })), name)
    const { w, h, safe } = data
    const lay = boardLayout(ctx, data)
    const right = w - Math.max(50, safe?.right ?? 0) + 5.01
    const bottom = h - (safe?.bottom ?? 0)
    for (const t of [...lay.title, ...lay.rows.flatMap((r) => r.tiles), ...lay.totals.tiles]) {
      expect(t.x + t.w * t.chars.length).toBeLessThanOrEqual(right)
      expect(t.y).toBeGreaterThanOrEqual(safe?.top ?? 0)
      expect(t.y + t.h).toBeLessThanOrEqual(bottom)
      expect(t.h).toBeGreaterThan(40)
    }
    for (const { tiles } of [...lay.rows, lay.totals]) tiles.slice(1).forEach((t, i) => expect(t.x).toBeGreaterThanOrEqual(tiles[i].x + tiles[i].w * tiles[i].chars.length - 0.01))
    lay.rows.slice(1).forEach((r, i) => expect(r.box.y).toBeGreaterThanOrEqual(lay.rows[i].box.y + lay.rows[i].box.h - 0.01))
    for (const { texts, box } of lay.rows) for (const t of texts) expect(t.y).toBeLessThanOrEqual(box.y + box.h)
    expect(lay.rows[0].tiles[1].chars.join('').trim()).toBe(name.toLocaleUpperCase('pl-PL').slice(0, SHORT_MAX).trim())
    expect(lay.title.map((t) => t.chars.join('').trim()).join(' ')).toBe(name.toLocaleUpperCase('pl-PL'))
  })

  it('fills a short trip with blank rows', () => {
    const lay = boardLayout(ctx, input('4:5', [day(0), day(1)]))
    expect(lay.rows.map((r) => r.row?.key ?? null)).toEqual(['p0', 'p1', null, null, null])
  })

  it('drops the names under the tiles only when seven days crowd it', () => {
    const texts = (n: number) => boardLayout(ctx, input('4:5', Array.from({ length: n }, (_, i) => day(i)))).rows[0].texts.length
    expect([5, 6, 7].map(texts)).toEqual([1, 1, 0])
  })

  it('leaves out a column nobody has figures for', () => {
    const rows = [{ ...day(0), km: null, gain: null }]
    const lay = boardLayout(ctx, input('4:5', rows, 'Hel', { totals: { days: 1, km: null, gain: null } }))
    expect(lay.rows[0].tiles).toHaveLength(2)
    expect(lay.totals.tiles).toEqual([])
    expect(boardLayout(ctx, input('4:5', [day(0)], 'Hel', { poster: { hide: ['gain'] } })).rows[0].tiles).toHaveLength(3)
  })

  it('breaks a long title between words', () => {
    expect(titleRows('Bieszczady')).toEqual(['BIESZCZADY'])
    expect(titleRows('Najdłuższa wyprawa przez Tatry')).toEqual(['NAJDŁUŻSZA WYPRAWA', 'PRZEZ TATRY'])
    expect(titleRows('Najdłuższa wyprawa przez Tatry', 3)).toEqual(['NAJDŁUŻSZA', 'WYPRAWA', 'PRZEZ TATRY'])
    expect(titleRows('Konstantynopolitańczykiewiczówna')).toHaveLength(1)
  })

  it('names a day after where it led', () => {
    expect(autoShort({ to: 'Cisna', name: 'Deszcz' })).toBe('Cisna')
    expect(autoShort({ to: 'Ustrzyki Górne', name: 'Deszcz' })).toBe('Ustrzyki')
    expect(autoShort({ to: '', name: 'Na San i dalej' })).toBe('dalej')
    expect(autoShort({ to: '', name: '' })).toBe('')
  })
})

describe('colours of the board', () => {
  const check = (c: BoardColors) => {
    const pairs = [[c.accent, c.high], [c.accent, c.low], [c.accent, c.ground], [c.text, c.high], [c.text, c.low], [c.text, c.ground], [c.muted, c.ground]]
    for (const [a, b] of pairs) expect(contrastRatio(a, b)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(c.ground, '#000000')).toBeLessThan(2)
  }

  it.each(Object.keys(DAY_PRESETS) as DayPresetId[])('read well in %s', (id) => check(boardColors(rolesOf(presetLook(id, 'Inter')))))

  it.each(BUILT_IN_TEMPLATES.map((t) => [t.id, t] as const))('read well in the style %s', (_, t) => {
    const look = projectLook({ collage: { ...DEFAULT_COLLAGE, bgKind: 'gradient', gradient: t.gradient }, statsStyle: { color: t.textColor }, titleStyle: { fontFamily: 'Inter' } as never, routeStyle: { color: t.route.color } as never })
    check(boardColors(rolesOf(look, t.gradient)))
  })

  it.each(['#ffffff', '#ffd6e0', '#7a8a90', '#0b2a4a', '#000000'])('keep the picked ground %s as it is', (ground) => {
    const colors = boardColors(rolesOn(presetLook('brick', 'Inter'), ground))
    expect(colors.ground).toBe(ground)
    for (const color of [colors.text, colors.accent]) for (const tile of [colors.high, colors.low]) expect(contrastRatio(color, tile)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(colors.muted, ground)).toBeGreaterThanOrEqual(4.5)
  })

  it('takes the yellow only when the route would vanish on the tiles', () => {
    const accent = (color: string) => boardColors(rolesOf({ paper: '#101820', ink: '#ffffff', accent: color, font: 'Inter' })).accent
    expect(accent('#ff7a3a')).toBe('#ff7a3a')
    expect(accent('#8a1020')).toBe('#ffcf33')
    expect(accent('#fefefe')).toBe('#ffcf33')
  })
})
