import { describe, expect, it } from 'vitest'
import { TERRAIN_BACKGROUND, cleanSceneView, framedView, terrainGround, terrainScene, DEFAULT_TERRAIN_SETTINGS, DEFAULT_TERRAIN_VIEW, TERRAIN_SHOTS, type TerrainView } from '../../core/model/terrainModel'
import { INITIAL_DOCUMENT } from '../../store/document'
import { landPhotos, backgroundHidesRoute, landShown, landSlide, placesOnModel, routeOnCard } from '../../store/sceneryData'
import { useAppStore } from '../../store/useAppStore'
import { freshStore, get } from '../../store/testing'
import { projectRecord, restoredDocument } from '../session/model'
import { withTemplate } from '../../store/slices/templatesSlice'
import { BUILT_IN_TEMPLATES } from '../../utils/templates'
import { contrastRatio } from '../../utils/color'
import { inFront, roomOf, sceneAt, sceneOf, selectSubject } from './scenes'

freshStore()

const withRoute = () => {
  const points = [0, 1, 2].map((i) => ({ lat: 54 + i / 100, lon: 18, ele: 10, time: null }))
  useAppStore.setState({ routeSource: { parts: [{ id: 1, sourceKey: 'k', name: 'x' }] } as never, trackCache: { k: points } as never })
}

describe('the land filling a slide', () => {
  it('is the first slide\'s background and follows its light with the ink', () => {
    get().updateBackground({ bgKind: 'terrain' })
    get().updateTerrainScene(TERRAIN_BACKGROUND, { settings: { look: 'kraina' } })
    const byDay = get().statsStyle.color
    get().updateTerrainScene(TERRAIN_BACKGROUND, { settings: { light: 'night' } })
    expect(sceneOf(get(), TERRAIN_BACKGROUND)?.settings).toMatchObject({ light: 'night', terrainHeight: 1 })
    expect(get().statsStyle.color).not.toBe(byDay)
    expect(contrastRatio(get().statsStyle.color, '#1b2534')).toBeGreaterThan(7)
    get().undo()
    expect(get().statsStyle.color).toBe(byDay)
  })

  it('is a further slide with a view of its own, copied and removed with it', () => {
    get().setCarousel(true)
    get().addSeriesSlide('terrain')
    const { slides, activeSlide } = get()
    const key = slides[activeSlide].id
    expect(sceneAt(get(), activeSlide)).toBe(key)
    get().updateTerrainScene(key, { view: { yaw: 20, pitch: 50, zoom: 2, x: 0.1, y: 0 } })
    get().duplicateSlide(activeSlide)
    const copy = get().slides[get().activeSlide]
    expect(copy.id).not.toBe(key)
    expect(sceneOf(get(), copy.id)?.view?.yaw).toBe(20)
    get().updateTerrainScene(copy.id, { view: { yaw: 90, pitch: 50, zoom: 1 } })
    expect(sceneOf(get(), key)?.view?.yaw).toBe(20)
    expect(landSlide(get())).toBe(key)
    for (const id of [key, copy.id]) get().removeSlide(get().slides.findIndex((s) => s.id === id))
    expect(landShown(get())).toBe(false)
  })

  it('takes the flat route\'s place unless asked not to, and only with a route to draw', () => {
    get().updateBackground({ bgKind: 'terrain' })
    expect(sceneAt(get(), 0)).toBeNull()
    withRoute()
    expect(sceneAt(get(), 0)).toBe(TERRAIN_BACKGROUND)
    expect(backgroundHidesRoute(get())).toBe(true)
    get().showRouteOnBackground()
    expect(backgroundHidesRoute(get())).toBe(false)
    get().showRouteOnBackground(false)
    expect(backgroundHidesRoute(get())).toBe(true)
  })

  it('lends the card its flat route only while a place is being put on it', () => {
    get().updateBackground({ bgKind: 'terrain' })
    withRoute()
    const { collage } = get()
    expect(routeOnCard(get())).toBe(false)
    get().setAddingWaypoint(true)
    expect(routeOnCard(get())).toBe(true)
    expect(routeOnCard({ ...get(), exporting: true })).toBe(false)
    get().addWaypoint(1)
    expect(routeOnCard(get())).toBe(false)
    expect(get().collage).toBe(collage)
    expect(placesOnModel(get())).toEqual({ key: TERRAIN_BACKGROUND, boards: 'both' })
    get().showRouteOnBackground()
    expect(placesOnModel(get())).toBeNull()
  })

  it('changes its look in one step, starts with the realistic one, and names the photos only where they are seen', () => {
    get().updateBackground({ bgKind: 'terrain' })
    const look = () => terrainScene(sceneOf(get(), TERRAIN_BACKGROUND)).settings.look
    expect([look(), landPhotos(get())]).toEqual(['real', true])
    expect(contrastRatio(get().statsStyle.color, terrainGround(get().collage.terrain))).toBeGreaterThan(4.5)
    get().updateTerrainScene(TERRAIN_BACKGROUND, { settings: { look: 'origami' } })
    expect(landPhotos(get())).toBe(false)
    expect(look()).toBe('origami')
    expect(contrastRatio(get().statsStyle.color, terrainGround(get().collage.terrain))).toBeGreaterThan(4.5)
    get().undo()
    expect(look()).toBe('real')
    get().updateTerrainScene(TERRAIN_BACKGROUND, { settings: { look: 'kraina' } })
    const model = get().addTerrainModel()
    expect(landPhotos(get())).toBe(true)
    get().updateTerrainScene(model, { settings: { look: 'kraina' } })
    expect(landPhotos(get())).toBe(false)
  })

  it('comes back from a saved project as settings alone', () => {
    const terrain = { settings: { look: 'origami' as const, light: 'night' as const, weather: 'clouds' as const, area: 1.5, terrainHeight: 1, groundThickness: 1, trees: 0.5, houses: 2, sun: 40, routeWidth: 1, boards: 'names' as const, boardSize: 1.2, sights: [{ name: 'Zamek', lat: 54, lon: 18, shown: true, labelled: false, text: 'Mój zamek' }] }, view: { yaw: 20, pitch: 35, zoom: 1.5, x: 0.1, y: 0 }, showRoute: false }
    const record = projectRecord({ ...INITIAL_DOCUMENT, collage: { ...INITIAL_DOCUMENT.collage, bgKind: 'terrain', terrain }, photos: [], activeSlide: 0, trackCache: {} }, 'p', 'Trip', 1)
    const saved = JSON.stringify(record)
    expect(saved).not.toContain('data:')
    expect(restoredDocument(JSON.parse(saved)).collage.terrain).toEqual(terrain)
  })

  it('keeps what was decided about each sight, step by step, for the background and for a model alike', () => {
    get().updateBackground({ bgKind: 'terrain' })
    const [castle, church] = [{ name: 'Zamek', lat: 54, lon: 18 }, { name: 'Kościół', lat: 54.1, lon: 18 }]
    for (const key of [TERRAIN_BACKGROUND, get().addTerrainModel()]) {
      const sights = () => terrainScene(sceneOf(get(), key)).settings.sights
      get().chooseSight(key, church, { shown: true })
      get().chooseSight(key, castle, { shown: false })
      // The map has moved it a little meanwhile, and files it under another name.
      get().chooseSight(key, { name: 'Zamek Górny', also: ['Zamek'], lat: 54.001, lon: 18.001 }, { text: 'Mój zamek' })
      expect(sights()).toEqual([{ ...church, shown: true }, { ...castle, shown: false, text: 'Mój zamek' }])
      get().undo()
      expect(sights()).toEqual([{ ...church, shown: true }, { ...castle, shown: false }])
      get().undo()
      expect(sights()).toEqual([{ ...church, shown: true }])
      get().redo()
      get().chooseSight(key, castle, { shown: undefined })
      expect(sights()).toEqual([{ ...church, shown: true }])
    }
  })

  it('gives a project from before the later settings their usual values', () => {
    get().updateBackground({ bgKind: 'terrain' })
    useAppStore.setState((s) => ({ collage: { ...s.collage, terrain: { settings: { look: 'kraina', light: 'night', terrainHeight: 1.5, groundThickness: 1 } as never } } }))
    expect(selectSubject(get(), TERRAIN_BACKGROUND)?.settings).toEqual({ ...DEFAULT_TERRAIN_SETTINGS, look: 'kraina', light: 'night', terrainHeight: 1.5 })
  })

  it('sets a model standing on a slide the same way, always whole in its frame', () => {
    const key = get().addTerrainModel()
    get().updateTerrainScene(key, { settings: { trees: 0.3 } })
    get().updateTerrainScene(key, { settings: { light: 'night' }, view: TERRAIN_SHOTS.close })
    expect(sceneOf(get(), key)?.settings).toEqual({ ...DEFAULT_TERRAIN_SETTINGS, trees: 0.3, light: 'night' })
    expect(selectSubject(get(), key)?.view).toEqual({ yaw: 348, pitch: 32, zoom: 1, x: 0, y: 0 })
    expect(inFront(get(), key)).toBe(true)
    get().select(null)
    expect(inFront(get(), key)).toBe(false)
  })

  it.each(['real', 'kraina'] as const)('stays when a style is laid on, in an ink that reads: %s', (look) => {
    get().updateBackground({ bgKind: 'terrain' })
    get().updateTerrainScene(TERRAIN_BACKGROUND, { settings: { look } })
    for (const template of BUILT_IN_TEMPLATES) {
      const next = withTemplate(get(), template, { fonts: true, effects: true, route: true, frame: true, colors: true, layout: true, points: true, photo: true })
      expect(next.collage?.bgKind).toBe('terrain')
      expect(contrastRatio(next.statsStyle!.color, terrainGround({ settings: { ...DEFAULT_TERRAIN_SETTINGS, look } }))).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps the whole block off a torn photo, until the person frames it', () => {
    get().updateBackground({ bgKind: 'terrain' })
    const seen = () => selectSubject(get(), TERRAIN_BACKGROUND)!.view as Required<TerrainView>
    for (const aspect of ['4:5', '9:16', '1:1', '16:9'] as const) {
      get().setAspectKey(aspect)
      const plain = seen()
      get().setLayout(0, 't3')
      expect(seen()).toEqual(plain)
      for (const layout of ['t1', 't2'] as const) {
        get().setLayout(0, layout)
        for (const shot of [TERRAIN_SHOTS.corner, TERRAIN_SHOTS.low, TERRAIN_SHOTS.top]) {
          get().updateTerrainScene(TERRAIN_BACKGROUND, { view: shot })
          const room = roomOf(get(), TERRAIN_BACKGROUND)!
          const h = selectSubject(get(), TERRAIN_BACKGROUND)!.height
          expect(((seen().y + 0.5) * h - room.y) / room.h).toBeCloseTo(0.46, 2)
          expect(seen().zoom).toBeLessThanOrEqual(plain.zoom + 0.001)
        }
        const own = { yaw: 10, pitch: 40, zoom: 1.5, x: 0.1, y: 0 }
        get().updateTerrainScene(TERRAIN_BACKGROUND, { view: own })
        expect(seen()).toEqual(framedView(own, aspect))
        get().updateTerrainScene(TERRAIN_BACKGROUND, { view: DEFAULT_TERRAIN_VIEW })
      }
      get().setLayout(0, 'g0')
    }
  })

  it('fits every format and keeps the view within reach', () => {
    get().updateBackground({ bgKind: 'terrain' })
    for (const key of ['4:5', '9:16', '1:1', '16:9'] as const) {
      get().setAspectKey(key)
      const { width, height, view } = selectSubject(get(), TERRAIN_BACKGROUND)!
      expect(width / height).toBeCloseTo({ '4:5': 0.8, '9:16': 0.5625, '1:1': 1, '16:9': 1.778 }[key], 2)
      expect(Math.sign(view.x ?? 0)).toBe(key === '16:9' ? -1 : 0)
    }
    expect(cleanSceneView({ yaw: -30, pitch: 5, zoom: 99, x: 9, y: -9 })).toEqual({ yaw: 330, pitch: 20, zoom: 5, x: 2.25, y: -2.25 })
    expect(framedView(terrainScene(undefined).view, '4:5').yaw).toBe(DEFAULT_TERRAIN_VIEW.yaw)
  })
})
