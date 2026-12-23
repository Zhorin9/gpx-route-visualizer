// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { selectTrack } from './derived'
import { DOCUMENT_KEYS, pickDocument } from './document'
import { usePreferences } from './preferences'
import { useAppStore } from './useAppStore'
import { freshStore, initial, get, fakePhoto } from './testing'

freshStore()

describe('history', () => {
  it('snapshots every document field and nothing else', () => {
    const doc = pickDocument(get())
    expect(Object.keys(doc).sort()).toEqual([...DOCUMENT_KEYS].sort())
    for (const key of DOCUMENT_KEYS) expect(doc[key]).toBe(get()[key])
    expect(doc).not.toHaveProperty('past')
  })

  it('coalesces repeats of the same action into one undo step', () => {
    get().updateRouteStyle({ coreWidth: 6 })
    get().updateRouteStyle({ coreWidth: 7 })
    get().updateRouteStyle({ coreWidth: 8 })
    expect(get().past).toHaveLength(1)
    get().undo()
    expect(get().routeStyle.coreWidth).toBe(initial.routeStyle.coreWidth)
  })

  it('starts a new step for a different action even within the coalescing window', () => {
    get().updateRouteStyle({ coreWidth: 6 })
    get().updateStatsStyle({ fontSize: 50 })
    expect(get().past).toHaveLength(2)
  })

  it('redo re-applies an undone change and a new change clears redo', () => {
    get().updateRouteStyle({ color: '#ff0000' })
    get().undo()
    get().redo()
    expect(get().routeStyle.color).toBe('#ff0000')
    get().undo()
    get().updateStatsStyle({ fontSize: 50 })
    expect(get().future).toHaveLength(0)
  })

  it('drops a selection that no longer exists after undo', () => {
    const id = get().addText()
    expect(get().selection).toEqual({ kind: 'text', id })
    get().undo()
    expect(get().texts).toHaveLength(0)
    expect(get().selection).toBeNull()
  })

  it('drops the selection of whatever an edit removes', () => {
    get().deleteText(get().addText())
    expect(get().selection).toBeNull()
    get().setCarousel(true)
    get().setSlideCount(3)
    get().select({ kind: 'slot', slide: 2, index: 0 })
    get().setSlideCount(2)
    expect(get().selection).toBeNull()
  })
})

describe('tab switching on selection', () => {
  it('keeps a waypoint selected from Napisy in Napisy, and opens Trasa from the canvas', () => {
    get().addWaypoint(0)
    const id = get().waypoints[0].id
    get().setActiveTab('texts')
    get().select({ kind: 'waypoint', id })
    expect(get().activeTab).toBe('texts')
    get().setActiveTab('media')
    get().select({ kind: 'waypoint', id })
    expect(get().activeTab).toBe('route')
  })

  it('opens Zdjęcia for a photo frame picked from any tab', () => {
    get().setActiveTab('texts')
    get().select({ kind: 'slot', slide: 0, index: 0 })
    expect(get().activeTab).toBe('media')
  })
})

describe('gradient background', () => {
  it('flips text and route to dark on a light gradient and back, only when asked to', () => {
    get().updateBackground({ bgKind: 'gradient', gradient: { from: '#f8f4f4', to: '#d7d3d3' } })
    expect(get().statsStyle.color).toBe('#2d2b2b')
    expect(get().routeStyle.color).toBe('#2d2b2b')
    get().updateBackground({ gradient: { from: '#2f5a47', to: '#17302a' } })
    expect(get().statsStyle.color).toBe('#f3f2f2')
  })

  it('leaves text and route colours alone when photos cover the background', () => {
    useAppStore.setState({ photos: [fakePhoto(1)] })
    get().assignPhoto(0, 0, 1)
    const route = get().routeStyle.color
    get().updateBackground({ bgKind: 'gradient', gradient: { from: '#f8f4f4', to: '#d7d3d3' } })
    get().updateBackground({ bgKind: 'color', bgColor: '#111111' })
    expect(get().routeStyle.color).toBe(route)
  })

  it('lets the route glow follow the flipped line instead of keeping a neon colour', () => {
    useAppStore.setState({ routeStyle: { ...get().routeStyle, glowEnabled: true, glowColor: '#ff3dac' } })
    get().updateBackground({ bgKind: 'gradient', gradient: { from: '#f8f4f4', to: '#d7d3d3' } })
    expect(get().routeStyle.glowColor).toBeNull()
  })

  it('leaves colours alone with auto contrast off', () => {
    get().updateBackground({ autoContrast: false })
    get().updateBackground({ bgKind: 'gradient', gradient: { from: '#f8f4f4', to: '#d7d3d3' } })
    expect(get().statsStyle.color).toBe(initial.statsStyle.color)
  })
})

describe('preferences', () => {
  it("reads its own fields from storage and leaves the rest, an older look's, behind", () => {
    const merge = usePreferences.persist.getOptions().merge!
    const saved = { sheetMap: 'off', aspectKey: '16:9', templateParts: { photo: true } }
    const read = merge(saved, usePreferences.getInitialState())
    expect(read).toMatchObject({ sheetMap: 'off', editorPlacement: 'auto', templateParts: { photo: true, fonts: true } })
    expect(read).not.toHaveProperty('aspectKey')
  })
})

describe('stats header rotation', () => {
  it('is not remembered', () => {
    get().updateStatsStyle({ rotation: 90 })
    const saved = useAppStore.persist.getOptions().partialize!(get()) as { statsStyle: Record<string, unknown> }
    expect(saved.statsStyle).not.toHaveProperty('rotation')
    const merged = useAppStore.persist.getOptions().merge!(saved, initial) as typeof initial
    expect(merged.statsStyle.rotation).toBe(0)
  })
})

describe('stats saved before the new stats existed', () => {
  it('keeps the saved order and visibility and adds the new stats hidden at the end', () => {
    const merge = useAppStore.persist.getOptions().merge!
    const saved = { statsContent: { dayLabel: 'D', visible: { day: false, distance: true, elevation: true, time: true }, order: ['time', 'distance'] } }
    const out = merge(saved, get()) as typeof initial
    expect(out.statsContent.order).toEqual(['time', 'distance', 'day', 'elevation', 'movingTime', 'avgSpeed', 'maxElevation'])
    // A stat the saved data doesn't know takes its default: average speed is shown, moving time isn't.
    expect(out.statsContent.visible).toMatchObject({ day: false, movingTime: false, avgSpeed: true })
    expect(out.statsContent.units).toBe('metric')
  })

  it('moves a stat in the display order and can undo it', () => {
    get().moveStat('time', 0)
    expect(get().statsContent.order.slice(0, 2)).toEqual(['time', 'day'])
    get().undo()
    expect(get().statsContent.order[0]).toBe('day')
  })
})

describe('project modes', () => {

  it('crops one selected photo, or all of them, and filling centres the photo again', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2)] })
    get().setLayout(0, 'g2h')
    get().assignPhoto(0, 0, 1)
    get().assignPhoto(0, 1, 2)
    get().updateSlot(0, 0, { zoom: 2, offsetX: 10 })
    get().setCrop('fit', { slide: 0, index: 1 })
    expect([get().slides[0].slots[0].crop, get().slides[0].slots[1].crop]).toEqual([undefined, 'fit'])
    get().setCrop('fill', null)
    expect(get().slides[0].slots[0]).toMatchObject({ crop: 'fill', zoom: 1, offsetX: 0 })
    expect(get().slides[0].slots[1].crop).toBe('fill')
  })
})

describe('changing the project type', () => {
  const file = new File([`<gpx><trk><name>Pętla</name><trkseg>${[0, 1, 2].map((i) => `<trkpt lat="${50 + i * 0.01}" lon="19"><ele>10</ele></trkpt>`).join('')}</trkseg></trk></gpx>`], 'petla.gpx')

  it('drops the route and its places in a collage, and one undo brings them back', async () => {
    vi.useRealTimers()
    get().startProject('map')
    await get().loadGpxFile(file)
    get().addWaypoint(1)
    get().changeMode('collage')
    expect([get().mode, get().activeTab, selectTrack(get()), get().waypoints]).toEqual(['collage', 'media', null, []])
    get().undo()
    expect([get().mode, selectTrack(get()) !== null, get().waypoints.length]).toEqual(['map', true, 1])
  })
})
