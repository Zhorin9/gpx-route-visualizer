// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { useAppStore } from '../../store/useAppStore'
import { isMountainSlide, seriesRoute, slideLabel } from '../../utils/series'
import type { GpxPoint } from '../../types'
import { autoCaption, mountainWords } from './slide'

const initial = useAppStore.getState()
const get = () => useAppStore.getState()
const points = Array.from({ length: 200 }, (_, i) => ({ lat: 50 + i * 0.001, lon: 20, ele: 100 + 50 * Math.sin(i / 20) })) as GpxPoint[]
const route = seriesRoute(points, [])!
const source = { route, units: 'metric' as const, movingMs: null, durationMs: null, gainM: 496, days: 1 }

describe('the mountains slide', () => {
  beforeEach(() => useAppStore.setState(initial, true))

  it('is added next to the selected slide, with a different picture than the cover', () => {
    get().startProject('map')
    get().updateBackground({ bgKind: 'scenery', scenery: { style: 'cup' } })
    get().addSeriesSlide('scenery')
    const slide = get().slides[1]
    expect(isMountainSlide(slide)).toBe(true)
    expect(slide).toMatchObject({ scenery: { style: 'beasts' } })
    expect(slideLabel(slide, 1, 'map')).toBe('Góry')
  })

  it('fills empty words from the route and lets typed ones win', () => {
    expect(mountainWords({}, 'Coffee Wanoga', source)).toEqual({ title: 'Coffee Wanoga', caption: '22 km, 496 m w górę' })
    expect(mountainWords({ sceneryText: { shown: true, title: ' Po kawę ' } }, 'x', source)?.title).toBe('Po kawę')
    expect(autoCaption({ ...source, gainM: null })).toBe('22 km')
  })

  it('hides the words without losing them', () => {
    const sceneryText = { shown: false, title: 'Po kawę' }
    expect(mountainWords({ sceneryText }, 'x', source)).toBeNull()
    expect(mountainWords({ sceneryText: { ...sceneryText, shown: true } }, 'x', source)?.title).toBe('Po kawę')
  })
})
