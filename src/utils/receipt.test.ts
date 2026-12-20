import { describe, expect, it } from 'vitest'
import { INK } from './color'
import { barcodeWidths, receiptInk, receiptLayout, seedDigits } from './receipt'

describe('receipt layout', () => {
  it('stacks the lines top to bottom, with the items in order', () => {
    const lay = receiptLayout(3, 10_000, 40, 10)
    const order = [lay.title, lay.head, lay.meta, lay.rule, ...lay.items, lay.total, lay.totalRule, lay.barcode, lay.barcode + lay.barcodeH, lay.digits, lay.thanks]
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(lay.items).toHaveLength(3)
    expect(lay.height).toBeGreaterThan(lay.thanks)
  })

  it('keeps the start size when the lines fit', () => {
    const lay = receiptLayout(3, 10_000, 40, 10)
    expect(lay.fontSize).toBe(40)
    expect(lay.fits).toBe(true)
  })

  it('shrinks the font until many items fit the height', () => {
    const lay = receiptLayout(30, 800, 40, 10)
    expect(lay.fontSize).toBeLessThan(40)
    expect(lay.fontSize).toBeGreaterThanOrEqual(10)
    expect(lay.height).toBeLessThanOrEqual(800)
    expect(lay.fits).toBe(true)
  })

  it('stops at the smallest font and leaves off the items that still do not fit', () => {
    const lay = receiptLayout(200, 300, 40, 10)
    expect(lay.fontSize).toBe(10)
    expect(lay.fits).toBe(false)
    expect(lay.items.length).toBeGreaterThan(0)
    expect(lay.items.length).toBeLessThan(200)
    expect(lay.height).toBeLessThanOrEqual(300)
    expect(lay.thanks).toBeLessThan(lay.height)
  })
})

describe('receipt ink', () => {
  it('keeps a dark look ink and swaps a light one for the dark default', () => {
    expect(receiptInk('#1a1a1a')).toBe('#1a1a1a')
    expect(receiptInk('#f3f2f2')).toBe(INK)
  })
})

describe('receipt barcode', () => {
  it('is the same for the same name and differs for another', () => {
    expect(barcodeWidths('Dolomity', 40)).toEqual(barcodeWidths('Dolomity', 40))
    expect(barcodeWidths('Dolomity', 40)).not.toEqual(barcodeWidths('Alpy', 40))
  })

  it('gives the asked number of bars of 1 to 3 units', () => {
    const widths = barcodeWidths('x', 25)
    expect(widths).toHaveLength(25)
    expect(widths.every((w) => w >= 1 && w <= 3)).toBe(true)
  })
})

describe('receipt digits', () => {
  it('gives the asked number of digits, the same for the same name', () => {
    expect(seedDigits('Dolomity', 13)).toMatch(/^\d{13}$/)
    expect(seedDigits('Dolomity', 4)).toBe(seedDigits('Dolomity', 4))
    expect(seedDigits('Dolomity', 13)).not.toBe(seedDigits('Alpy', 13))
  })
})
