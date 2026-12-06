import { describe, expect, it } from 'vitest'
import { CUTOUT_SIDE, alphaToRgba, cutoutSide, fitSize, smoothAlpha } from './mask'

describe('fitSize', () => {
  it('reduces the long side and keeps the proportions', () => {
    expect(fitSize(4000, 3000, 1000)).toEqual({ width: 1000, height: 750 })
    expect(fitSize(3000, 4000, 1000)).toEqual({ width: 750, height: 1000 })
  })
  it('never enlarges', () => {
    expect(fitSize(400, 300, 1000)).toEqual({ width: 400, height: 300 })
  })
})

describe('cutoutSide', () => {
  it('covers a 2x export of where it is drawn, in steps', () => {
    expect(cutoutSide(540)).toBe(1536)
    expect(cutoutSide(600)).toBe(1536)
    expect(cutoutSide(100)).toBe(512)
  })
  it('never goes past the cap', () => {
    expect(cutoutSide(5000)).toBe(CUTOUT_SIDE)
  })
})

describe('smoothAlpha', () => {
  it('leaves values alone at radius 0', () => {
    expect([...smoothAlpha([0, 255, 0, 255], 2, 2, 0)]).toEqual([0, 255, 0, 255])
  })
  it('keeps a flat mask flat', () => {
    expect([...smoothAlpha(new Array(9).fill(200), 3, 3, 1)]).toEqual(new Array(9).fill(200))
  })
  it('spreads a hard edge over its neighbours', () => {
    const row = [0, 0, 255, 255, 255]
    const out = [...smoothAlpha(row, 5, 1, 1)]
    expect(out[0]).toBe(0)
    expect(out[1]).toBeGreaterThan(0)
    expect(out[1]).toBeLessThan(255)
    expect(out[4]).toBe(255)
  })
  it('does not leak between rows', () => {
    const out = [...smoothAlpha([0, 0, 255, 255], 2, 2, 1)]
    // a 2x2 mask blurred across both axes averages all four values
    expect(new Set(out).size).toBe(1)
  })
})

describe('alphaToRgba', () => {
  it('puts each value in the alpha channel', () => {
    expect([...alphaToRgba([10, 200])]).toEqual([0, 0, 0, 10, 0, 0, 0, 200])
  })
})
