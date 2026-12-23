// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { slideIsOpaque } from '../../store/selectors'
import { sceneryHidesRoute } from '../../store/sceneryData'
import { usePreferences } from '../../store/preferences'
import { useAppStore } from '../../store/useAppStore'
import { toneOf } from '../../utils/color'
import { BUILT_IN_TEMPLATES } from '../../utils/templates'

const initial = useAppStore.getState()

const hills = () =>
  new File(
    [`<gpx><trk><name>Wzgórza</name><trkseg>${Array.from({ length: 60 }, (_, i) => `<trkpt lat="${50 + i * 0.002}" lon="19"><ele>${200 + Math.sin(i / 6) * 80}</ele></trkpt>`).join('')}</trkseg></trk></gpx>`],
    'hills.gpx',
  )
const get = () => useAppStore.getState()

beforeEach(() => {
  vi.useFakeTimers()
  useAppStore.setState(initial, true)
  get().startProject('map')
})

describe('mountains as the background', () => {
  it('goes back in one undo step', () => {
    const before = get().collage
    get().updateBackground({ bgKind: 'scenery' })
    expect(slideIsOpaque(get(), 0)).toBe(true)
    get().undo()
    expect(get().collage).toEqual(before)
  })

  it('turns the texts dark on a light sky and light again on a dark one', () => {
    get().updateBackground({ bgKind: 'scenery', scenery: { palette: 'dawn' } })
    expect(toneOf(get().statsStyle.color)).toBe('dark')
    get().updateBackground({ scenery: { palette: 'night' } })
    expect(toneOf(get().statsStyle.color)).toBe('light')
    expect(get().collage.scenery).toMatchObject({ palette: 'night' })
  })

  it('turns dark texts light when it replaces a light map', () => {
    get().showMapBackground()
    get().updateStatsStyle({ color: '#2d2b2b' })
    get().updateBackground({ bgKind: 'scenery' })
    expect(toneOf(get().statsStyle.color)).toBe('light')
  })

  it('hides the route only while the mountains are drawn and in sight', async () => {
    get().updateBackground({ bgKind: 'scenery' })
    expect(sceneryHidesRoute(get())).toBe(false)
    vi.useRealTimers()
    await get().loadGpxFile(hills())
    get().updateBackground({ bgKind: 'scenery' })
    expect(sceneryHidesRoute(get())).toBe(true)
    useAppStore.setState((s) => ({ slides: [{ ...s.slides[0], layoutKey: 'g1', slots: { 0: { photoId: 1, zoom: 1, offsetX: 0, offsetY: 0 } } }, ...s.slides.slice(1)] }))
    expect(sceneryHidesRoute(get())).toBe(false)
  })

  it('styles the mountains with the colour a style or a photo theme gave the route', () => {
    get().updateRouteStyle({ color: '#123456' })
    expect(get().routeStyle.styleColor).toBe('#123456')
    get().applyPhotoTheme({ bg: '#f0e0d0', text: '#222222', route: '#aa3300', accent: '#004488' })
    expect(get().routeStyle.styleColor).toBe('#aa3300')
  })

  it('shows the route again only when asked', () => {
    get().updateBackground({ bgKind: 'scenery', scenery: { showRoute: true } })
    expect(sceneryHidesRoute(get())).toBe(false)
  })

  it('leaves with the route when the project becomes photos alone', () => {
    get().updateBackground({ bgKind: 'scenery' })
    get().changeMode('collage')
    expect(get().collage.bgKind).toBe('gradient')
  })

  it('gives way to a template unless its colours come from the style', () => {
    get().updateBackground({ bgKind: 'scenery' })
    get().applyTemplate(BUILT_IN_TEMPLATES[1], { ...usePreferences.getState().templateParts, colors: true })
    expect(get().collage.bgKind).toBe('gradient')
    get().updateBackground({ bgKind: 'scenery', scenery: { palette: 'project' } })
    get().applyTemplate(BUILT_IN_TEMPLATES[2], { ...usePreferences.getState().templateParts, colors: true })
    expect(get().collage.bgKind).toBe('scenery')
  })
})
