import { describe, expect, it } from 'vitest'
import { fitted } from './lettering'

const FONT = { family: 'Lora', weight: 600 }
// Widths rounded up, as a browser's hinting may do.
const ctx = () => {
  const c = { font: '', measureText: (text: string) => ({ width: Math.ceil(text.length * parseFloat(c.font.split(' ')[1]) * 0.5) + 1 }) }
  return c as unknown as CanvasRenderingContext2D
}

describe('fitted', () => {
  it('keeps every letter of a name that fits once made smaller', () => {
    expect(fitted(ctx(), 'Zamek Królewski na Wawelu', FONT, 26, 300).name).toBe('Zamek Królewski na Wawelu')
  })

  it('cuts a name too long even when smaller', () => {
    expect(fitted(ctx(), 'Podwyższenia Krzyża Świętego i Niepokalanego Poczęcia', FONT, 26, 300).name).toMatch(/…$/)
  })
})
