import { describe, expect, it } from 'vitest'
import { FORMATS } from '../../core/formats/registry'
import { contrastRatio } from '../../utils/color'
import { projectLook } from '../../utils/series'
import { BUILT_IN_TEMPLATES } from '../../utils/templates'
import { DEFAULT_COLLAGE } from '../../store/defaults'
import type { AspectKey, GradientStyle } from '../../types'
import { MIN_NAME, barsLayout, figuresText, type BarsInput } from './bars'
import type { DayRow } from './model'
import { DAY_PRESETS, groundAt, presetLook, readable, rolesOf, type DayPresetId, type DayRoles } from './roles'
import { dayFaces } from './type'

const WIDTHS: Record<string, number> = { 'extra-condensed': 0.42, condensed: 0.5, 'semi-condensed': 0.56, normal: 0.6, 'semi-expanded': 0.66, expanded: 0.75 }

// Letters as boxes: as wide as the font's width keyword says, capitals 0.7 of the size.
function fakeContext(): CanvasRenderingContext2D {
  const ctx = {
    font: '',
    measureText(text: string) {
      const size = Number(/([\d.]+)px/.exec(ctx.font)?.[1])
      const width = text.length * size * (WIDTHS[/(\S+) [\d.]+px/.exec(ctx.font)?.[1] ?? ''] ?? 0.6)
      return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, actualBoundingBoxAscent: size * 0.7, actualBoundingBoxDescent: 0 }
    },
  }
  return ctx as unknown as CanvasRenderingContext2D
}

const LONG = 'Najdłuższa wyprawa przez Tatry'
const day = (i: number): DayRow => ({
  key: `p${i}`,
  kind: 'day',
  n: i + 1,
  hidden: false,
  date: `2026-06-${10 + i}`,
  name: i % 2 ? 'Smerek' : 'Przez Połoninę Wetlińską aż na koniec świata',
  from: 'Ustrzyki Górne',
  to: 'Cisna',
  km: 21.4,
  gain: 1120,
  picture: 'route',
  auto: { date: null, dateFrom: null, name: '', from: '', to: '', km: null, gain: null, picture: null },
  edit: {},
  photos: [],
  top: null,
  water: false,
  profile: null,
  shape: null,
  time: null,
  ele: null,
})

const input = (aspect: AspectKey, count: number, title: string, poster = true): BarsInput => {
  const { w, h, safeZone } = FORMATS[aspect]
  const ctx = fakeContext()
  return {
    w,
    h,
    safe: safeZone,
    poster: {},
    title,
    rows: Array.from({ length: count }, (_, i) => day(i)),
    totals: { days: count, km: 87, gain: 3340 },
    units: 'metric',
    roles: rolesOf(presetLook('brick', 'Inter')),
    faces: dayFaces(ctx, { title: 'Inter', text: 'Inter', data: 'Inter' }, poster, 1),
    photos: new Map(),
  }
}

const cases = (['4:5', '9:16', '1:1', '16:9'] as const).flatMap((aspect) => [1, 3, 5, 7].flatMap((count) => ['Hel', 'BIESZCZADY', LONG].map((title) => ({ aspect, count, title }))))

describe('the bars', () => {
  it.each(cases)('fit $aspect with $count days under "$title"', ({ aspect, count, title }) => {
    const data = input(aspect, count, title)
    const { w, h, safe } = data
    const lay = barsLayout(fakeContext(), data)
    const right = w - (safe?.right ?? 0)
    expect(lay.title.text).toBe(title)
    expect(lay.title.x + lay.title.width).toBeLessThanOrEqual(right)
    expect(lay.title.box.y - lay.echoes * lay.echoStep).toBeGreaterThanOrEqual(safe?.top ?? 0)
    const wide = aspect === '16:9'
    const drop = Math.tan(Math.abs(lay.band.angle)) * (w / 2)
    if (!wide) expect(lay.band.y + lay.band.h + drop).toBeLessThanOrEqual(lay.rows[0].box.y + 1)
    expect(lay.band.y + lay.band.h).toBeLessThanOrEqual(h - (safe?.bottom ?? 0))
    lay.rows.forEach((bar, i) => {
      const { box, picture } = bar
      if (i) expect(box.y).toBeGreaterThanOrEqual(lay.rows[i - 1].box.y + lay.rows[i - 1].box.h)
      expect(box.y + box.h).toBeLessThanOrEqual(h - (safe?.bottom ?? 0) + 0.01)
      expect(box.x + box.w).toBeLessThanOrEqual(right)
      expect(box.h).toBeGreaterThan(80)
      for (const line of [bar.name, bar.figures, bar.places]) {
        if (!line) continue
        expect(line.x + line.width).toBeLessThanOrEqual(picture!.x + 0.5)
        expect(line.y).toBeLessThanOrEqual(box.y + box.h)
        expect(line.y - line.size * 0.7).toBeGreaterThanOrEqual(box.y)
      }
      expect(bar.name.size).toBeGreaterThanOrEqual(MIN_NAME)
      // The places go before a figure is cut.
      expect(bar.figures!.text.startsWith(figuresText(bar.row, 'metric', {}))).toBe(true)
      expect(bar.figures!.size).toBeGreaterThanOrEqual(aspect === '16:9' ? 20 : 26)
    })
  })

  it('has no copies of the title in a square', () => {
    expect(barsLayout(fakeContext(), input('1:1', 5, 'BIESZCZADY')).echoes).toBe(0)
    expect(barsLayout(fakeContext(), input('4:5', 5, 'BIESZCZADY')).echoes).toBeGreaterThan(0)
  })
})

// Every text of the slide with what it stands on, as the drawing pairs them.
function weakest(roles: DayRoles): number {
  const pairs: [string, string][] = [
    [roles.ink, roles.paper],
    [roles.ink, roles.profile],
    [roles.onDeep, roles.deep],
    [readable(roles.accent, roles.paper), roles.paper],
  ]
  for (const [x, y] of [[48, 60], [1032, 60], [48, 400], [1032, 400]]) {
    const ends = [groundAt(roles, x, y, 1080, 1350), groundAt(roles, 1080 - x, y, 1080, 1350)]
    const on = readable(roles.on, ends)
    for (const g of ends) pairs.push([on, g])
  }
  return Math.min(...pairs.map(([a, b]) => contrastRatio(a, b)))
}

describe('colours of the days', () => {
  it.each(Object.keys(DAY_PRESETS) as DayPresetId[])('read well in %s', (id) => {
    expect(weakest(rolesOf(presetLook(id, 'Inter')))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(BUILT_IN_TEMPLATES.map((t) => [t.id, t] as const))('read well in the style %s', (_, t) => {
    const gradient = { ...DEFAULT_COLLAGE.gradient, ...t.gradient } as GradientStyle
    const look = projectLook({
      collage: { ...DEFAULT_COLLAGE, bgKind: 'gradient', gradient },
      statsStyle: { color: t.textColor },
      titleStyle: { fontFamily: t.fonts.title } as never,
      routeStyle: { color: t.route.color! } as never,
    })
    expect(weakest(rolesOf(look, gradient))).toBeGreaterThanOrEqual(4.5)
  })
})
