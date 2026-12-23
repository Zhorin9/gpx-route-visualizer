import { describe, expect, it } from 'vitest'
import { STAMP_MIN, STAMP_SHAPES, planStamp, stampText, type StampPlan } from './stamps'

// Alfa Slab One's capitals are about 0.72 of the size wide, the other two faces about half.
const fake = {
  font: '',
  measureText(text: string): Partial<TextMetrics> {
    const size = Number(/([\d.]+)px/.exec(fake.font)?.[1])
    const width = text.length * size * (fake.font.includes('Alfa') ? 0.72 : 0.5)
    return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, actualBoundingBoxAscent: 0, actualBoundingBoxDescent: 0 }
  },
}
const ctx = fake as unknown as CanvasRenderingContext2D

// Half of the inner width at a height, by the shapes' own corners.
const half: Record<string, (y: number) => number> = {
  triangle: (y) => ((y + 112) / 209) * 134,
  hexagon: (y) => 152 - (Math.abs(y) * 76) / 132,
  oval: (y) => 168 * Math.sqrt(1 - (y / 101) ** 2),
  rect: () => 180,
}

function check(p: StampPlan, text: string) {
  if (p.shape === 'circle') {
    if (p.arc) expect(p.arc.span, text).toBeLessThan((255 * Math.PI) / 180)
    return
  }
  const lines = [...p.name, ...(p.peak ? [p.peak] : []), p.date]
  for (const l of lines) for (const y of [l.y, l.y - l.size * 0.7]) expect(l.width / 2, text).toBeLessThan(half[p.shape](y))
  const down = [...(p.peak ? [p.peak] : []), ...p.name, p.date]
  down.slice(1).forEach((l, i) => expect(l.y - l.size * 0.7, text).toBeGreaterThan(down[i].y))
}

const NAMES = ['Hel', 'Żywiec', 'Połonina', 'Połonina Wetlińska', 'Szczyrzycko-Żywiec', 'Konstantynopolitańczykiewiczówna', 'Najdłuższa wyprawa przez Tatry', '']

describe('stamps', () => {
  it.each(STAMP_SHAPES)('keep every name inside the %s', (shape) => {
    for (const text of NAMES) {
      const plan = planStamp(ctx, shape, { text, date: '12 WRZ 2026', peak: '2499' })
      check(plan, text)
      expect([shape, 'rect'], text).toContain(plan.shape)
      const shown = plan.arc?.text ?? plan.name.map((l) => l.text).join(' ')
      expect(shown.replace('- ', '-')).toBe(stampText(text))
      if (plan.shape !== 'rect') for (const l of plan.name) expect(l.size, text).toBeGreaterThanOrEqual(STAMP_MIN)
    }
  })

  it('moves a name too long for a triangle to the rectangle', () => {
    expect(planStamp(ctx, 'triangle', { text: 'Hel', date: '', peak: '1346' })).toMatchObject({ shape: 'triangle', peak: { text: '1346' } })
    expect(planStamp(ctx, 'triangle', { text: 'Konstantynopolitańczyk', date: '', peak: '1346' })).toMatchObject({ shape: 'rect', peak: null })
  })

  it('cuts the text at eighteen letters', () => {
    expect(stampText('  Najdłuższa   wyprawa przez Tatry')).toBe('NAJDŁUŻSZA WYPRAWA')
  })
})
