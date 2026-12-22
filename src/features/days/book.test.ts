import { describe, expect, it } from 'vitest'
import { FORMATS } from '../../core/formats/registry'
import { DEFAULT_COLLAGE } from '../../store/defaults'
import { contrastRatio } from '../../utils/color'
import { projectLook } from '../../utils/series'
import { BUILT_IN_TEMPLATES } from '../../utils/templates'
import type { AspectKey, DayEdit } from '../../types'
import type { BarsInput } from './bars'
import { autoStampText, bookColors, bookLayout, stampsLook, wantedShape, type BookColors } from './book'
import type { DayRow } from './model'
import { DAY_PRESETS, presetLook, rolesOf, type DayPresetId } from './roles'

const fake = {
  font: '',
  measureText(text: string): Partial<TextMetrics> {
    const width = text.length * Number(/([\d.]+)px/.exec(fake.font)?.[1]) * (fake.font.includes('Alfa') ? 0.72 : 0.45)
    return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, actualBoundingBoxAscent: 0, actualBoundingBoxDescent: 0 }
  },
}
const ctx = fake as unknown as CanvasRenderingContext2D

const day = (i: number, over: Partial<DayRow> = {}, edit: DayEdit = {}): DayRow =>
  ({ key: `p${i}`, kind: 'day', n: i + 1, hidden: false, date: `2026-06-${10 + i}`, name: 'Dzień', from: '', to: 'Cisna', km: 21.4, gain: 1120, top: null, water: false, edit, ...over }) as DayRow
const days = (n: number, edit: DayEdit = {}) => Array.from({ length: n }, (_, i) => day(i, {}, edit))

const input = (aspect: AspectKey, rows: DayRow[], over: Partial<BarsInput> = {}): BarsInput => {
  const { w, h, safeZone } = FORMATS[aspect]
  return { w, h, safe: safeZone, poster: {}, title: 'Bieszczady', rows, totals: { days: rows.length, km: 187, gain: 13340 }, units: 'metric', roles: rolesOf(stampsLook('Inter')), faces: {} as never, photos: new Map(), ...over }
}
const shapes = (rows: DayRow[], aspect: AspectKey = '4:5') => bookLayout(ctx, input(aspect, rows)).stamps.map((s) => s.plan.shape)

const NAMES = ['Hel', 'Połonina', 'Połonina Wetlińska', 'Najdłuższa wyprawa przez Tatry']
const cases = (['4:5', '9:16', '1:1', '16:9'] as const).flatMap((aspect) => [1, 5, 7].flatMap((count) => NAMES.map((name) => ({ aspect, count, name }))))

describe('the book of stamps', () => {
  it.each(cases)('fits $aspect with $count days named "$name"', ({ aspect, count, name }) => {
    const data = input(aspect, days(count, { stampText: name }), { title: name, poster: { closing: 'i dwa razy pierogi, bo za pierwszym razem było ich stanowczo za mało' } })
    const { w, h, safe } = data
    const lay = bookLayout(ctx, data)
    const boxes = [...lay.stamps.map((s) => s.box), ...lay.empty, lay.sum.box]
    expect(boxes).toHaveLength(count > 5 ? 8 : 6)
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(safe?.left ?? 0)
      expect(b.x + b.w).toBeLessThanOrEqual(w - (safe?.right ?? 0) + 0.01)
      expect(b.y + b.h).toBeLessThanOrEqual(h - (safe?.bottom ?? 0) + 0.01)
    }
    expect(lay.titleBox.y).toBeGreaterThanOrEqual(safe?.top ?? 0)
    expect(lay.title[lay.title.length - 1].y).toBeLessThan(boxes[0].y)
    for (const t of lay.title) expect(t.x + t.width).toBeLessThan(lay.year!.x)
    for (const { box, figures } of lay.stamps)
      for (const f of figures) {
        expect(f.x).toBeGreaterThan(box.x)
        expect(f.y).toBeLessThan(box.y + box.h)
        expect(f.size).toBeGreaterThanOrEqual(36)
      }
    const { box, label, lines, closing } = lay.sum
    for (const t of [label, ...lines, ...closing]) {
      expect(t.x + t.width).toBeLessThanOrEqual(box.x + box.w)
      expect(t.y).toBeLessThanOrEqual(box.y + box.h)
    }
  })

  it('leans every stamp at most nine degrees, the same way each time', () => {
    const angles = () => bookLayout(ctx, input('4:5', days(7))).stamps.map((s) => s.angle)
    for (const a of angles()) expect(Math.abs(a)).toBeLessThanOrEqual((9 * Math.PI) / 180)
    expect(angles()).toEqual(angles())
  })

  it('leaves no closing line when the user wrote none', () => {
    expect(bookLayout(ctx, input('4:5', days(2))).sum.closing).toEqual([])
  })
})

describe('the shape of a stamp', () => {
  it('follows the day', () => {
    const trip = [day(0, { top: 1346 }), day(1, { to: 'Jezioro Solińskie' }), day(2, { water: true }), day(3, { km: 9 }), day(4, { km: null }), day(5), day(6)]
    expect(trip.map((d, i) => wantedShape(d, i, trip))).toEqual(['triangle', 'oval', 'oval', 'rect', 'rect', 'hexagon', 'circle'])
  })

  it('takes water for a word, not a part of one', () => {
    const shape = (to: string) => wantedShape(day(0, { to }), 0, [])
    expect(['Morskie Oko', 'Zalew Soliński', 'Nad morzem', 'Stary Staw'].map(shape)).toEqual(['circle', 'oval', 'oval', 'oval'])
    expect(['Stawiska', 'Chelsea', 'Seattle'].map(shape)).toEqual(['circle', 'circle', 'circle'])
  })

  it('never stands beside its like, unless the user says so', () => {
    for (const aspect of ['4:5', '16:9'] as const) {
      const lakes = shapes(Array.from({ length: 7 }, (_, i) => day(i, { water: true })), aspect)
      const cols = aspect === '4:5' ? 2 : 4
      lakes.forEach((s, i) => {
        if (i % cols) expect(s).not.toBe(lakes[i - 1])
        if (i >= cols) expect(s).not.toBe(lakes[i - cols])
      })
    }
    expect(shapes(days(4, { stamp: 'oval' }))).toEqual(['oval', 'oval', 'oval', 'oval'])
  })

  it('names the stamp after the board, the end of the day, then its name', () => {
    expect(autoStampText(day(0, {}, { short: 'Pierogi' }))).toBe('Pierogi')
    expect(autoStampText(day(0))).toBe('Cisna')
    expect(autoStampText(day(0, { to: '', name: 'Smerek' }))).toBe('Smerek')
  })
})

describe('colours of the book', () => {
  const check = (c: BookColors) => {
    for (const ink of [...c.inks, c.pen]) expect(contrastRatio(ink, c.page)).toBeGreaterThanOrEqual(5)
    expect(contrastRatio(c.page, '#000000')).toBeGreaterThan(12)
  }

  it.each(Object.keys(DAY_PRESETS) as DayPresetId[])('read well in %s', (id) => check(bookColors(rolesOf(presetLook(id, 'Inter')))))

  it.each(BUILT_IN_TEMPLATES.map((t) => [t.id, t] as const))('read well in the style %s', (_, t) => {
    const look = projectLook({ collage: { ...DEFAULT_COLLAGE, bgKind: 'gradient', gradient: t.gradient }, statsStyle: { color: t.textColor }, titleStyle: { fontFamily: 'Inter' } as never, routeStyle: { color: t.route.color } as never })
    check(bookColors(rolesOf(look, t.gradient)))
  })

  it('keep the five inks of the original', () => {
    expect(bookColors(rolesOf(stampsLook('Inter')), true).inks).toEqual(['#1f4fa8', '#b3202c', '#2a3138', '#6a2c91', '#12755a'])
  })
})
