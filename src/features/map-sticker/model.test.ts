import { describe, expect, it } from 'vitest'
import { DEFAULT_MAP_STICKER, frameDefaults, hasFrameDefaults, withLook } from './model'

describe('resetting a map sticker', () => {
  it('brings back size, surroundings, turn, zoom, pan and days and keeps the look', () => {
    const changed = { ...DEFAULT_MAP_STICKER, ...withLook('sketch', null), size: 0.8, rotation: 12, zoom: 2, pan: { x: 0.1, y: 0 }, scope: { kind: 'day' as const, day: 1, only: true } }
    expect(hasFrameDefaults(changed)).toBe(false)
    const reset = { ...changed, ...frameDefaults() }
    expect(hasFrameDefaults(reset)).toBe(true)
    expect(reset).toMatchObject({ size: DEFAULT_MAP_STICKER.size, rotation: 0, zoom: 1, look: 'sketch' })
  })
})
