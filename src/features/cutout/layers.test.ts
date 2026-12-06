import { describe, expect, it } from 'vitest'
import { cutoutLayer, orderedLayers, placedAt, slotLayer, textLayer } from '../../core/canvas/layers'

describe('cutout layer', () => {
  it('is keyed by slide and slot', () => {
    expect(cutoutLayer(2, 1)).toBe('cutout:2:1')
  })

  it('starts above the texts, so a title can slip behind the subject', () => {
    const defaults = [slotLayer(0, 0), textLayer(1), textLayer(2), cutoutLayer(0, 0)]
    expect(orderedLayers(defaults, [])).toEqual(defaults)
  })

  it('keeps the place the user moved it to', () => {
    const defaults = [slotLayer(0, 0), textLayer(1), cutoutLayer(0, 0)]
    const moved = placedAt(defaults, cutoutLayer(0, 0), textLayer(1))
    expect(orderedLayers(defaults, moved)).toEqual([slotLayer(0, 0), cutoutLayer(0, 0), textLayer(1)])
  })

  it('is placed above the texts even when others were ordered before', () => {
    const stored = [textLayer(1), slotLayer(0, 0)]
    expect(orderedLayers([slotLayer(0, 0), textLayer(1), cutoutLayer(0, 0)], stored)).toEqual([textLayer(1), slotLayer(0, 0), cutoutLayer(0, 0)])
  })

  it('drops the cutout of a slide that was moved away', () => {
    expect(orderedLayers([slotLayer(1, 0)], [cutoutLayer(0, 0), slotLayer(1, 0)])).toEqual([slotLayer(1, 0)])
  })
})
