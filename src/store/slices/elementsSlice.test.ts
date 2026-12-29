// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { useAppStore } from '../useAppStore'
import { FORMATS } from '../../core/formats/registry'
import { makeText } from '../defaults'
import { selectStampTime } from '../../features/stamp/model'
import { terrainPlace } from '../../core/model/terrainModel'
import { modelsOnFrame } from '../../features/terrain-element/scenes'
import { routeHidden } from '../sceneryData'
import { freshStore, get, fakePhoto } from '../testing'

freshStore()

describe('elements', () => {
  it('delete shows an undoable toast and undo restores the text', () => {
    const id = get().addText()
    vi.advanceTimersByTime(1000)
    get().deleteText(id)
    expect(get().toast).toMatchObject({ message: 'Usunięto tekst', action: 'undo' })
    get().undo()
    expect(get().texts.map((t) => t.id)).toEqual([id])
    expect(get().toast).toMatchObject({ message: 'Cofnięto: usunięcie tekstu', action: 'redo' })
  })

  it('scales vertical positions when the aspect ratio changes', () => {
    get().addText()
    const y = get().texts[0].y
    get().setAspectKey('1:1')
    expect(get().texts[0].y).toBeCloseTo(y * (1080 / 1920))
  })
})

describe('duplicate text', () => {

  it('a title copy is a plain text', () => {
    const id = get().addText()
    get().updateText(id, { role: 'title' })
    const copyId = get().duplicateText(id)!
    expect(get().texts.find((t) => t.id === copyId)?.role).toBeUndefined()
    expect(get().texts.find((t) => t.id === id)?.role).toBe('title')
  })

  it('a sticker copy has its own badge, not a shared one', () => {
    const id = get().addText()
    get().updateText(id, { badge: { shape: 'star', color: '#f39' } })
    const original = get().texts.find((t) => t.id === id)!
    expect(original.badge).toBeDefined()
    const copyId = get().duplicateText(id)!
    const copy = get().texts.find((t) => t.id === copyId)!
    expect(copy.badge).toEqual(original.badge)
    expect(copy.badge).not.toBe(original.badge)
  })

})

describe('layer order', () => {
  it('takes each change of the order as its own undo step', () => {
    get().setLayerOrder(['route', 'text:1'])
    get().setLayerOrder(['text:1', 'route'])
    get().undo()
    expect(get().layerOrder).toEqual(['route', 'text:1'])
  })

  it('is the same in every format', () => {
    get().setLayerOrder(['text:1', 'route'])
    get().setAspectKey('4:5')
    expect(get().layerOrder).toEqual(['text:1', 'route'])
  })
})

describe('date stamp', () => {
  const timedGpx = (iso: string) =>
    new File([`<gpx><trk><trkseg><trkpt lat="50" lon="19"><time>${iso}</time></trkpt><trkpt lat="50.01" lon="19"><time>${iso}</time></trkpt></trkseg></trk></gpx>`], 'timed.gpx')

  it('shows a time set by hand over the route start, undoes it, and drops it with a new route', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(timedGpx('2026-08-12T06:42:00Z'))
    const routeStart = Date.parse('2026-08-12T06:42:00Z')
    expect(selectStampTime(get())).toBe(routeStart)

    const byHand = Date.parse('2026-09-01T18:30:00Z')
    get().setStampTime(byHand)
    expect(selectStampTime(get())).toBe(byHand)
    get().undo()
    expect(selectStampTime(get())).toBe(routeStart)
    get().redo()
    expect(selectStampTime(get())).toBe(byHand)

    await get().loadGpxFile(timedGpx('2026-10-05T08:00:00Z'))
    expect(selectStampTime(get())).toBe(Date.parse('2026-10-05T08:00:00Z'))
  })
})

describe('annotation arrows', () => {
  it('adds an arrow in the middle of the slide in view, selected, and undoes it', () => {
    const kind = get().addArrow()
    const arrow = get().arrows[0]
    expect(kind).toBe(`annotationArrow:${arrow.id}`)
    expect(get().selection).toEqual({ kind: 'element', element: kind })
    expect(arrow.x2).toBeGreaterThan(arrow.x1)
    get().undo()
    expect(get().arrows).toHaveLength(0)
  })

  it('updates, duplicates and removes an arrow, clearing the selection on removal', () => {
    get().addArrow()
    const id = get().arrows[0].id
    get().updateArrow(id, { bend: -0.6, head: 'both' })
    expect(get().arrows[0]).toMatchObject({ bend: -0.6, head: 'both' })
    get().duplicateArrow(id)
    expect(get().arrows).toHaveLength(2)
    const copy = get().arrows[1]
    expect(copy).toMatchObject({ bend: -0.6, head: 'both', x1: get().arrows[0].x1 + 40 })
    get().removeArrow(copy.id)
    expect(get().arrows.map((a) => a.id)).toEqual([id])
    get().removeArrow(id)
    expect(get().arrows).toHaveLength(0)
    expect(get().selection).toBeNull()
  })
})

describe('arrow from a caption', () => {
  it('starts an arrow at the caption and selects it', () => {
    const textId = get().addText()
    const kind = get().addArrowFromText(textId)
    expect(kind).toMatch(/^annotationArrow:\d+$/)
    expect(get().selection).toEqual({ kind: 'element', element: kind })
    const arrow = get().arrows[0]
    expect(arrow.x2).not.toBe(arrow.x1)
    expect(get().addArrowFromText(9999)).toBeNull()
  })
})

describe('marker', () => {
  const line = (x: number, y: number): [number, number, number][] => Array.from({ length: 10 }, (_, i) => [x + i * 10, y, 0.5])
  const stroke = (x = 100, y = 100) => ({ pen: 'felt' as const, color: '#e2452f', size: 1, points: line(x, y) })

  it('adds strokes to one drawing per slide, each its own undo step', () => {
    const id = get().addMarkerStroke('first', stroke())
    get().addMarkerStroke('first', stroke(200, 300))
    expect(get().markers).toHaveLength(1)
    expect(get().markers[0]).toMatchObject({ id, font: 'Kalam', linked: true })
    expect(get().markers[0].strokes.map((s) => s.id)).toEqual([1, 2])
    get().undo()
    expect(get().markers[0].strokes).toHaveLength(1)
    get().undo()
    expect(get().markers).toHaveLength(0)
  })

  it("starts a drawing in the slide's handwritten font", () => {
    useAppStore.setState({ texts: [{ ...makeText(1, 'first', 1080, 1350), fontFamily: 'Caveat' }] })
    get().addMarkerStroke('first', stroke())
    expect(get().markers[0].font).toBe('Caveat')
    expect(get().markers[0].strokes[0].font).toBe('Caveat')
  })

  it('moves, reorders, duplicates and recolours a stroke, one step each', () => {
    const d = get().addMarkerStroke('first', stroke())
    get().addMarkerStroke('first', stroke(100, 400))
    get().moveMarkerStroke(d, 1, 5, 7)
    expect(get().markers[0].strokes[0].points[0]).toEqual([105, 107, 0.5])
    get().reorderMarkerStroke(d, 1, 'front')
    expect(get().markers[0].strokes.map((s) => s.id)).toEqual([2, 1])
    get().duplicateMarkerStroke(d, 1)
    expect(get().markers[0].strokes.map((s) => s.id)).toEqual([2, 1, 3])
    expect(get().markerStroke).toEqual({ drawing: d, stroke: 3 })
    expect(get().selection).toEqual({ kind: 'element', element: `marker:${d}` })
    get().updateMarkerStroke(d, 3, { color: '#2b6cb0' })
    expect(get().markers[0].strokes[2].color).toBe('#2b6cb0')
    for (let i = 0; i < 4; i++) get().undo()
    expect(get().markers[0].strokes.map((s) => s.id)).toEqual([1, 2])
    expect(get().markers[0].strokes[0].points[0]).toEqual([100, 100, 0.5])
  })

  it('deletes the drawing with its last stroke', () => {
    const d = get().addMarkerStroke('first', stroke())
    get().selectMarkerStroke(d, 1)
    get().removeMarkerStroke(d, 1)
    expect(get().markers).toHaveLength(0)
    expect(get().selection).toBeNull()
    expect(get().markerStroke).toBeNull()
  })

  it("changes the slide's handwritten texts with the font, not the title, in one step", () => {
    useAppStore.setState({
      texts: [
        { ...makeText(1, 'first', 1080, 1350), fontFamily: 'Kalam', role: 'title' },
        { ...makeText(2, 'first', 1080, 1350), fontFamily: 'Kalam' },
        { ...makeText(3, 'first', 1080, 1350), fontFamily: 'Inter' },
      ],
    })
    const d = get().addMarkerStroke('first', stroke())
    get().setMarkerFont(d, 'Permanent Marker')
    expect(get().markers[0].font).toBe('Permanent Marker')
    expect(get().texts.map((t) => t.fontFamily)).toEqual(['Kalam', 'Permanent Marker', 'Inter'])
    get().undo()
    expect(get().markers[0].font).toBe('Kalam')
    expect(get().texts.map((t) => t.fontFamily)).toEqual(['Kalam', 'Kalam', 'Inter'])
  })

  it('goes with its slide when slides move, and with it when it is removed', () => {
    get().addSeriesSlide('photos')
    get().addSeriesSlide('photos')
    get().addMarkerStroke(get().slides[1].id, stroke(20, 200))
    get().moveSlide(1, 2)
    expect(get().markers[0].slide).toBe(get().slides[2].id)
    get().removeSlide(2)
    expect(get().markers).toHaveLength(0)
  })

  it('forgets a picked stroke an undo took away, and deleting it then leaves no step', () => {
    const d = get().addMarkerStroke('first', stroke())
    get().duplicateMarkerStroke(d, 1)
    expect(get().markerStroke).toEqual({ drawing: d, stroke: 2 })
    get().undo()
    expect(get().markerStroke).toBeNull()
    const steps = get().past.length
    get().removeMarkerStroke(d, 2)
    expect(get().past).toHaveLength(steps)
    expect(get().markers[0].strokes).toHaveLength(1)
  })

  it('keeps a dragged stroke from carrying its drawing to another slide', () => {
    get().addSeriesSlide('photos')
    const w = FORMATS[get().aspectKey].w
    const d = get().addMarkerStroke('first', stroke(100, 100))
    get().moveMarkerStroke(d, 1, 5 * w, 40)
    const xs = get().markers[0].strokes[0].points.map((p) => p[0])
    const centre = (Math.min(...xs) + Math.max(...xs)) / 2
    expect(centre).toBeLessThan(w)
    expect(centre).toBeGreaterThan(w - 2)
    expect(get().markers[0].strokes[0].points[0][1]).toBe(140)
  })

  it('enters drawing mode on the slide in view and leaves it on Escape-like end', () => {
    get().startMarker()
    expect(get().markerMode).toEqual({ slide: 0 })
    expect(get().activeTab).toBe('texts')
    get().setPen({ pen: 'crayon' })
    expect(get().pen.pen).toBe('crayon')
    get().endMarker()
    expect(get().markerMode).toBeNull()
  })
})

describe('conversation stickers', () => {
  it('adds one with a question and two answers, duplicates it off its spot, and removes it', () => {
    const kind = get().addChatSticker()
    const id = get().chatStickers[0].id
    expect(get().chatStickers[0].messages.map((m) => m.from)).toEqual(['quote', 'them'])
    expect(get().selection).toEqual({ kind: 'element', element: kind })
    get().setPlacement(kind, { slide: 'first', x: 100, y: 200 })
    get().updateChatSticker(id, { theme: 'dark', replyLabel: null })
    get().duplicateChatSticker(id)
    const copy = get().chatStickers[1]
    expect(copy).toMatchObject({ theme: 'dark', replyLabel: null })
    expect(get().placements[`chatSticker:${copy.id}`]).toEqual({ slide: 'first', x: 140, y: 240 })
    get().removeChatSticker(copy.id)
    expect(get().chatStickers.map((c) => c.id)).toEqual([id])
    expect(get().placements[`chatSticker:${copy.id}`]).toBeUndefined()
  })
})

describe('boarding passes', () => {
  it('adds one by hand without a trip, keeps typed fields, duplicates and removes it', () => {
    const kind = get().addBoardingPass()
    const pass = get().boardingPasses[0]
    expect(pass).toMatchObject({ partId: null, variant: 'plane', stamp: true })
    expect(get().selection).toEqual({ kind: 'element', element: kind })
    get().updateBoardingPass(pass.id, { fields: { ...pass.fields, from: 'Kraków', fromCode: 'KRK' } })
    get().duplicateBoardingPass(pass.id)
    const copy = get().boardingPasses[1]
    expect(copy.fields).toMatchObject({ from: 'Kraków', fromCode: 'KRK' })
    get().removeBoardingPass(copy.id)
    expect(get().boardingPasses.map((p) => p.id)).toEqual([pass.id])
  })
})

describe('terrain models', () => {
  const model = (id: number) => get().terrainModels.find((m) => m.id === id)!

  it('adds, changes, duplicates and removes one, each undone in one step', () => {
    const kind = get().addTerrainModel()
    expect(get().selection).toEqual({ kind: 'element', element: kind })
    expect(model(1)).toMatchObject({ width: 1080, x: 0, settings: { light: 'day' }, view: { yaw: 335, zoom: 1 } })
    vi.advanceTimersByTime(1000)
    get().updateTerrainModel(1, { view: { yaw: 10, pitch: 50, zoom: 2 } })
    get().duplicateTerrainModel(1)
    expect(model(2).view).toEqual({ yaw: 10, pitch: 50, zoom: 2 })
    get().removeTerrainModel(2)
    get().undo()
    expect(get().terrainModels.map((m) => m.id)).toEqual([1, 2])
    get().undo()
    get().undo()
    expect(model(1).view.yaw).toBe(335)
    get().undo()
    expect(get().terrainModels).toEqual([])
    get().redo()
    expect(get().terrainModels).toHaveLength(1)
  })

  it('grows around its middle, placed by hand or not', () => {
    const kind = get().addTerrainModel()
    const place = () => terrainPlace(model(1), get().aspectKey)
    const middle = { x: place().x + 540, y: place().y + 432 }
    get().resizeTerrainModel(1, 600)
    expect({ x: place().x + 300, y: place().y + 240 }).toEqual(middle)
    get().setPlacement(kind, { slide: get().slides[0].id, x: 100, y: 200 })
    get().resizeTerrainModel(1, 800)
    expect(get().placements[kind]).toMatchObject({ x: 0, y: 120 })
    get().resizeTerrainModel(1, 9)
    expect(model(1).width).toBe(300)
  })

  it('has a whole place of its own in every format', () => {
    get().addTerrainModel()
    for (const key of ['4:5', '9:16', '1:1', '16:9'] as const) {
      get().setAspectKey(key)
      const { x, y } = terrainPlace(model(1), key)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x + model(1).width).toBeLessThanOrEqual(key === '16:9' ? 1152 : 1080)
      expect(y).toBeGreaterThan(FORMATS[key].h * 0.09)
      expect(y + model(1).width * 0.8).toBeLessThanOrEqual(FORMATS[key].h)
    }
  })

  it('stands for the route only on the slide the route is on', () => {
    const kind = get().addTerrainModel()
    expect(routeHidden(get())).toBe(true)
    get().updateTerrainModel(1, { routeOutside: true })
    expect(routeHidden(get())).toBe(false)
    get().updateTerrainModel(1, { routeOutside: false })
    get().setCarousel(true)
    get().addSeriesSlide('photos')
    get().setPlacement(kind, { slide: get().slides[1].id, x: 0, y: 0 })
    expect(routeHidden(get())).toBe(false)
  })

  it('is drawn into a file for every slide it reaches', () => {
    const kind = get().addTerrainModel()
    get().setCarousel(true)
    get().addSeriesSlide('photos')
    get().setPlacement(kind, { slide: get().slides[0].id, x: 0, y: 0 })
    expect([0, 1].map((i) => modelsOnFrame(get(), i).length)).toEqual([1, 0])
    get().setPlacement(kind, { slide: get().slides[0].id, x: 200, y: 0 })
    expect([0, 1].map((i) => modelsOnFrame(get(), i).length)).toEqual([1, 1])
  })
})

describe('photo fill', () => {
  it('keeps a text photo fill when its photo leaves the pool', () => {
    useAppStore.setState({ photos: [fakePhoto(1)] })
    const id = get().addText()
    get().updateText(id, { photoFill: { photoId: 1, zoom: 1, x: 0.5, y: 0.6 } })
    get().removePhoto(1)
    expect(get().photos).toHaveLength(0)
    expect(get().texts.find((t) => t.id === id)?.photoFill?.photoId).toBe(1)
  })

  it('coalesces a crop drag into one undo step', () => {
    const id = get().addText()
    const before = get().past.length
    for (const x of [0.4, 0.45, 0.5]) get().updateText(id, { photoFill: { photoId: 1, zoom: 1, x, y: 0.5 } })
    expect(get().past.length).toBe(before + 1)
  })
})
