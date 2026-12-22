// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { registerStats } from '../features/stats'
import { STATS_KIND } from '../features/stats/model/header'
import { useAppStore } from '../store/useAppStore'
import { hidesRouteTab } from './panelTabs'

registerStats()

const initial = useAppStore.getState()
const get = () => useAppStore.getState()

describe('the route tab in a series', () => {
  beforeEach(() => {
    useAppStore.setState(initial, true)
    get().startProject('map')
    get().addSeriesSlide('photos')
    get().setActiveSlide(0)
    get().setActiveTab('route')
  })

  it('hides on a slide without the route and keeps the tab chosen for the first slide', () => {
    expect(hidesRouteTab(get())).toBe(false)
    get().setActiveSlide(1)
    expect(hidesRouteTab(get())).toBe(true)
    expect(get().activeTab).toBe('route')
    get().setActiveSlide(0)
    expect(hidesRouteTab(get())).toBe(false)
  })

  it('stays for a route element on a later slide, without moving to the first', () => {
    get().setActiveSlide(1)
    get().select({ kind: 'element', element: STATS_KIND })
    expect(get()).toMatchObject({ activeSlide: 1, activeTab: 'route' })
    expect(hidesRouteTab(get())).toBe(false)
  })

  it('goes back to the first slide when it is asked for from elsewhere', () => {
    get().setActiveSlide(1)
    get().setActiveTab('route')
    expect(get()).toMatchObject({ activeSlide: 0, activeTab: 'route' })
  })

  it('stays on every slide of a ribbon, which the route runs across', () => {
    get().setCarouselKind('ribbon')
    get().setActiveSlide(1)
    expect(hidesRouteTab(get())).toBe(false)
  })
})
