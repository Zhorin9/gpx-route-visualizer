import { describe, expect, it } from 'vitest'
import { FORMATS } from '../../../core/formats/registry'
import { useAppStore } from '../../../store/useAppStore'
import type { Slide } from '../../../types'
import { mapWindow } from './window'

const { w } = FORMATS['4:5']
const slides = ['a', 'b', 'c', 'd'].map((id): Slide => ({ id, layoutKey: 'g1', slots: {} }))
const { wrapper, map } = useAppStore.getState()
const scene = { aspectKey: '4:5' as const, slides, carouselKind: 'ribbon' as const, wrapper, map: { ...map, kind: 'tiles' as const, blur: 0 } }

describe('the part of the map under the slides shown', () => {
  it('is as wide as those slides', () => {
    expect(mapWindow(scene, { from: 2, count: 1 })).toEqual({ x: 2 * w, width: w })
    expect(mapWindow(scene, { from: 0, count: 4 })).toEqual({ x: 0, width: 4 * w })
  })

  it('takes in what a blur draws from past the border, never past the carousel', () => {
    const blurred = { ...scene, map: { ...scene.map, blur: 10 } }
    expect(mapWindow(blurred, { from: 1, count: 1 })).toEqual({ x: w - 30, width: w + 60 })
    expect(mapWindow(blurred, { from: 3, count: 1 })).toEqual({ x: 3 * w - 30, width: w + 30 })
  })

  it('grows under a wrapper, which shrinks the map', () => {
    const { x, width } = mapWindow({ ...scene, carouselKind: 'slides', wrapper: { ...wrapper, id: 'postcard' } }, { from: 0, count: 1 })
    expect(x).toBe(0)
    expect(width).toBeGreaterThan(w)
  })
})
