import { describe, expect, it } from 'vitest'
import { wantsZoom } from './useMapNavigation'

describe('wantsZoom', () => {
  it('ignores a plain wheel', () => expect(wantsZoom({ ctrlKey: false, metaKey: false })).toBe(false))
  it('zooms with Ctrl, Cmd or a pinch', () => {
    expect(wantsZoom({ ctrlKey: true, metaKey: false })).toBe(true)
    expect(wantsZoom({ ctrlKey: false, metaKey: true })).toBe(true)
  })
})
