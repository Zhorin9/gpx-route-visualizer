// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { registerMapSticker } from '../features/map-sticker'
import { BUILT_IN_TEMPLATES } from '../utils/templates'
import { selectRouteDays, selectTrack, trackCumKm } from './derived'
import { DOCUMENT_KEYS, pickDocument } from './document'
import { hasOwnFonts, lookChanged } from './slices/templatesSlice'
import { useAppStore } from './useAppStore'
import { FORMATS } from '../core/formats/registry'
import { makeText } from './defaults'
import { allSlidesOpaque } from './selectors'
import { isPanorama, isRibbon, layoutDef, slotCount } from '../utils/layouts'
import { selectStampTime } from '../features/stamp/model'

const initial = useAppStore.getState()

beforeEach(() => {
  vi.useFakeTimers()
  useAppStore.setState(initial, true)
})

const get = () => useAppStore.getState()

const fakePhoto = (id: number) => ({ id, name: 'p' + id, image: {} as HTMLCanvasElement, thumb: '' })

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

  it('assigns ids that stay unique after undo', () => {
    const a = get().addText()
    vi.advanceTimersByTime(1000)
    const b = get().addText()
    expect(b).not.toBe(a)
  })

  it('scales vertical positions when the aspect ratio changes', () => {
    get().addText()
    const y = get().texts[0].y
    get().setAspectKey('1:1')
    expect(get().texts[0].y).toBeCloseTo(y * (1080 / 1920))
  })
})

describe('photo layouts', () => {
  it('keeps assigned photos when the layout changes and can undo it', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2)] })
    get().assignPhoto(0, 0, 1)
    get().assignPhoto(0, 1, 2)
    get().setLayout(0, 'g22')
    expect(get().slides[0].layoutKey).toBe('g22')
    expect(Object.keys(get().slides[0].slots)).toHaveLength(2)
    get().undo()
    expect(get().slides[0].layoutKey).toBe('g1')
  })

  it('updates the crop of an assigned slot only', () => {
    useAppStore.setState({ photos: [fakePhoto(1)] })
    get().assignPhoto(0, 0, 1)
    get().updateSlot(0, 0, { zoom: 2 })
    get().updateSlot(0, 3, { zoom: 3 })
    expect(get().slides[0].slots[0].zoom).toBe(2)
    expect(get().slides[0].slots[3]).toBeUndefined()
    get().resetSlotCrop(0, 0)
    expect(get().slides[0].slots[0].zoom).toBe(1)
  })

  it('clears a slot and drops its selection after undo restores an older state', () => {
    useAppStore.setState({ photos: [fakePhoto(1)] })
    get().assignPhoto(0, 0, 1)
    get().clearSlot(0, 0)
    expect(get().slides[0].slots[0]).toBeUndefined()
    get().undo()
    expect(get().slides[0].slots[0]?.photoId).toBe(1)
  })

  it('moves photos between slots when the backdrop is switched, and returns the backdrop photo to the pool', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2), fakePhoto(3)] })
    get().setLayout(0, 'c4')
    get().assignPhoto(0, 0, 1)
    get().assignPhoto(0, 1, 2)
    get().setSlideBackdrop(0, true)
    expect(get().slides[0].layoutKey).toBe('c4b')
    expect(get().slides[0].slots[0]).toBeUndefined()
    expect(get().slides[0].slots[1]?.photoId).toBe(1)
    expect(get().slides[0].slots[2]?.photoId).toBe(2)
    get().assignPhoto(0, 0, 3)
    get().setSlideBackdrop(0, false)
    expect(get().slides[0].layoutKey).toBe('c4')
    expect(get().slides[0].slots[0]?.photoId).toBe(1)
    expect(get().slides[0].slots[1]?.photoId).toBe(2)
    expect(Object.keys(get().slides[0].slots)).toHaveLength(2)
    // Back in the pool: still in the project, in no slot.
    expect(get().photos.map((p) => p.id)).toContain(3)
    expect(Object.values(get().slides[0].slots).map((a) => a?.photoId)).not.toContain(3)
    get().undo()
    expect(get().slides[0].layoutKey).toBe('c4b')
    expect(get().slides[0].slots[0]?.photoId).toBe(3)
  })

  it('adds no undo step when the backdrop is already switched that way', () => {
    get().setLayout(0, 'c4')
    const steps = get().past.length
    get().setSlideBackdrop(0, false)
    expect(get().past.length).toBe(steps)
    expect(get().slides[0].layoutKey).toBe('c4')
  })

  it('adds a caption text under a framed slot', () => {
    useAppStore.setState({ photos: [fakePhoto(1)] })
    get().setLayout(0, 'c1')
    get().assignPhoto(0, 1, 1)
    get().addCaption(0, 1)
    const caption = get().texts[0]
    expect(caption.fontFamily).toBe('Caveat')
    expect(get().selection).toEqual({ kind: 'text', id: caption.id })
  })
})

describe('carousel', () => {

  it('starts every carousel as one photo split, even after separate layouts', () => {
    get().setCarousel(true)
    get().setCarouselKind('slides')
    get().setCarousel(false)
    get().setCarousel(true)
    expect(get().carouselKind).toBe('panorama')
  })

  it('splits one photo over a chosen number of slides', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2)] })
    get().setCarousel(true)
    get().setSlideCount(4)
    expect(get().slides).toHaveLength(4)
    get().assignPhoto(0, 0, 1)
    get().updateSlot(0, 0, { zoom: 2 })
    get().setSlideCount(3)
    expect(get().slides[0].slots[0]).toMatchObject({ photoId: 1, zoom: 1 })
    get().setSlideCount(99)
    expect(get().slides).toHaveLength(5)
  })

  it('gives each slide of a ribbon its own photo pinned over the shared map', () => {
    useAppStore.setState({ photos: [fakePhoto(1)] })
    get().setCarousel(true)
    get().assignPhoto(0, 0, 1)
    get().setCarouselKind('ribbon')
    expect(get().slides.map((sl) => sl.layoutKey)).toEqual(['c10', 'c10'])
    expect(get().slides[0].slots[0]).toMatchObject({ photoId: 1 })
    expect(get().collage.frame.style).toBe('polaroid')
    get().setSlideCount(3)
    expect(get().slides[2].layoutKey).toBe('c10')
    expect(isRibbon(get().slides, get().carouselKind)).toBe(true)
    expect(isPanorama(get().slides, get().carouselKind)).toBe(false)
  })

  it('takes a photo out of its slot with Delete and keeps it in the library', () => {
    useAppStore.setState({ photos: [fakePhoto(1)] })
    get().assignPhoto(0, 0, 1)
    get().select({ kind: 'slot', slide: 0, index: 0 })
    get().deleteSelection()
    expect(get().slides[0].slots[0]).toBeUndefined()
    expect(get().photos).toHaveLength(1)
  })

  it('leaves a ribbon slide without photos and gives them back with a layout', () => {
    useAppStore.setState({ photos: [fakePhoto(1)] })
    get().setCarousel(true)
    get().setCarouselKind('ribbon')
    get().assignPhoto(1, 0, 1)
    get().setLayout(1, 'g0')
    expect(slotCount(get().slides[1])).toBe(0)
    get().setLayout(1, 'c10')
    expect(get().slides[1].slots[0]).toMatchObject({ photoId: 1 })
  })

  it('turns a profile slide of a series into a photo slide on the ribbon', () => {
    get().setCarousel(true)
    get().setCarouselKind('slides')
    useAppStore.setState((s) => ({ slides: [s.slides[0], { layoutKey: 'g1', slots: {}, kind: 'profile' }] }))
    get().setCarouselKind('ribbon')
    expect(get().slides[1]).toEqual({ layoutKey: 'c10', slots: {} })
  })

  it('keeps an unknown layout on one full photo', () => {
    expect(layoutDef('zz' as never).key).toBe('g1')
  })

  it('starts a panorama with empty slides and can switch to separate layouts', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2)] })
    get().setCarousel(true)
    expect(Object.keys(get().slides[1].slots)).toHaveLength(0)
    get().setCarouselKind('slides')
    expect(get().carouselKind).toBe('slides')
  })

  it('grows a series slide by slide, in 4:5, up to 20 exported slides', () => {
    get().setAspectKey('16:9')
    get().addSeriesSlide('photos')
    expect([get().aspectKey, get().carouselKind, get().slides.length, get().activeSlide]).toEqual(['4:5', 'slides', 2, 1])
    get().addSeriesSlide('summary')
    get().setActiveSlide(2)
    get().addSeriesSlide('collage')
    expect(get().slides.map((s) => s.kind)).toEqual([undefined, 'photos', 'photos', 'summary'])
    for (let i = 0; i < 20; i++) get().addSeriesSlide('photos')
    expect(get().slides).toHaveLength(20)
    get().toggleSkipSlide(5)
    get().addSeriesSlide('photos')
    expect(get().slides).toHaveLength(21)
    get().toggleSkipSlide(5)
    expect(get().slides[5].skipped).toBe(true)
  })

  it('moves, copies and removes slides with their texts; the first slide stays', () => {
    get().addSeriesSlide('photos')
    get().addSeriesSlide('profile')
    get().addText()
    get().updateText(get().texts[0].id, { x: 1080 + 50 })
    get().moveSlide(1, 2)
    expect(get().slides.map((s) => s.kind)).toEqual([undefined, 'profile', 'photos'])
    expect(get().texts[0].x).toBe(2160 + 50)
    get().removeSlide(0)
    expect(get().slides).toHaveLength(3)
    get().duplicateSlide(2)
    get().removeSlide(2)
    expect(get().slides).toHaveLength(3)
    expect(get().texts).toHaveLength(0)
    get().undo()
    expect(get().texts[0].x).toBe(2160 + 50)
  })

  it('gives each slide its own layout and photos', () => {
    useAppStore.setState({ photos: [fakePhoto(1)] })
    get().setCarousel(true)
    get().setCarouselKind('slides')
    get().setLayout(1, 'g2h')
    get().assignPhoto(1, 1, 1)
    expect(get().slides.map((s) => s.layoutKey)).toEqual(['g1', 'g2h'])
    expect(get().slides[1].slots[1]?.photoId).toBe(1)
    expect(get().slides[0].slots).toEqual({})
  })

  it('undoes removing a slide and clamps texts when the ribbon shrinks', () => {
    get().setCarousel(true)
    get().setSlideCount(3)
    get().addText()
    get().updateText(get().texts[0].id, { x: 3000 })
    get().setSlideCount(2)
    expect(get().texts[0].x).toBeLessThan(2160)
    get().undo()
    expect(get().slides).toHaveLength(3)
  })
})

describe('style templates', () => {
  const papier = BUILT_IN_TEMPLATES.find((t) => t.id === 'papier')!
  const all = { fonts: true, route: true, frame: true, colors: true, layout: false, points: true, effects: true, photo: true }

  it('applies only the chosen parts and never touches texts content or photos', () => {
    useAppStore.setState({ photos: [fakePhoto(1)] })
    get().assignPhoto(0, 0, 1)
    get().addText()
    const before = get().texts[0].text
    get().applyTemplate(papier, { ...all, layout: false, colors: false })
    expect(get().routeStyle).toMatchObject({ color: '#8a3b24', glowColor: '#8a3b24', glowOpacity: 0.18 })
    expect(get().statsStyle.fontFamily).toBe('Lora')
    // A new text is body text: the style's text font (its figures' font when it names none), not the title's.
    expect(get().texts[0].fontFamily).toBe('Lora')
    expect(get().pointStyle.marker).toBe('polaroid')
    expect(get().texts[0].text).toBe(before)
    expect(get().collage.frame.enabled).toBe(true)
    expect(get().collage.bgKind).toBe(initial.collage.bgKind)
    expect(get().slides[0].slots[0].photoId).toBe(1)
    expect(get().slides[0].layoutKey).toBe('g1')
  })

  it('changes the layout only when asked and can be undone', () => {
    vi.advanceTimersByTime(1000)
    get().applyTemplate(papier, { ...all, layout: true })
    expect(get().slides[0].layoutKey).toBe('c1')
    get().undo()
    expect(get().slides[0].layoutKey).toBe('g1')
    expect(get().routeStyle.color).toBe(initial.routeStyle.color)
  })

  it('applies the colours from the photos as one undo step', () => {
    get().addText()
    vi.advanceTimersByTime(1000)
    get().applyPhotoTheme({ route: '#458137', bg: '#ebf5e9', text: '#161d14', accent: '#6ea0dc' })
    expect(get().routeStyle).toMatchObject({ color: '#458137', glowColor: '#6ea0dc' })
    expect(get().collage).toMatchObject({ bgKind: 'gradient', gradient: { from: '#ebf5e9', to: '#ebf5e9' } })
    expect(get().statsStyle.color).toBe('#161d14')
    expect(get().texts[0].color).toBe('#161d14')
    get().undo()
    expect(get().routeStyle.color).toBe(initial.routeStyle.color)
    expect(get().collage.bgKind).toBe(initial.collage.bgKind)
  })

  it('opens settings by the window height until a placement is chosen, and remembers the choice', () => {
    expect(get().editorPlacement).toBe('auto')
    get().setEditorPlacement('inline')
    expect(get().editorPlacement).toBe('inline')
    expect(JSON.parse(localStorage.getItem('gpxVisualizer.store') ?? '{}').state?.editorPlacement).toBe('inline')
  })

  it('sets every text colour at once and leaves the background as it was', () => {
    get().addText()
    vi.advanceTimersByTime(1000)
    const bgKind = get().collage.bgKind
    get().setTextColor('#1f4e79')
    expect(get().statsStyle.color).toBe('#1f4e79')
    expect(get().titleStyle.color).toBe('#1f4e79')
    expect(get().texts[0].color).toBe('#1f4e79')
    expect(get().collage.bgKind).toBe(bgKind)
    get().undo()
    expect(get().statsStyle.color).toBe(initial.statsStyle.color)
  })

  it('picks a wrapper in one undo step and keeps the fields typed before', () => {
    get().updateWrapper({ fields: { note: 'Tu złapał nas deszcz.' } })
    vi.advanceTimersByTime(1000)
    get().setWrapper('postcard')
    expect(get().wrapper.id).toBe('postcard')
    expect(get().wrapper.fields.note).toBe('Tu złapał nas deszcz.')
    get().undo()
    expect(get().wrapper.id).toBe('none')
  })

  it('previews a template on the frame without a history step and goes back to the exact look', () => {
    get().updateRouteStyle({ color: '#123456' })
    const before = pickDocument(get())
    const steps = get().past.length
    get().previewTemplate(papier)
    get().previewTemplate(BUILT_IN_TEMPLATES.find((t) => t.id === 'neon')!)
    expect(get().routeStyle.color).toBe('#d8fff3')
    expect(get().past).toHaveLength(steps)
    get().endPreview()
    expect(pickDocument(get())).toEqual(before)
  })

  it('applies a previewed template as one undo step', () => {
    vi.advanceTimersByTime(1000)
    get().previewTemplate(papier)
    const steps = get().past.length
    get().keepPreview()
    expect(get().routeStyle.color).toBe('#8a3b24')
    expect(get().templatePreview).toBeNull()
    expect(get().past).toHaveLength(steps + 1)
    get().undo()
    expect(get().routeStyle.color).toBe(initial.routeStyle.color)
  })

  it('applies nothing, and records no step, when no part of the template is ticked', () => {
    const none = Object.fromEntries(Object.keys(all).map((key) => [key, false])) as typeof all
    get().setTemplateParts(none)
    get().previewTemplate(papier)
    const steps = get().past.length
    get().keepPreview()
    expect(get().past).toHaveLength(steps)
    expect(get().templateId).toBeNull()
  })

  describe('on a collage of photos alone', () => {
    const slot = (photoId: number) => ({ photoId, zoom: 1, offsetX: 0, offsetY: 0 })
    const neon = BUILT_IN_TEMPLATES.find((t) => t.id === 'neon')!
    const retro = BUILT_IN_TEMPLATES.find((t) => t.photoLook && t.photoLook.grade !== 'none')!
    const withPhotos = (n: number) => {
      get().startProject('collage')
      const slots = Object.fromEntries(Array.from({ length: n }, (_, i) => [i, slot(i + 1)]))
      useAppStore.setState({ slides: [{ layoutKey: 'g2h', slots }] })
    }

    it('brings the template layout when it holds every photo', () => {
      withPhotos(1)
      get().previewTemplate(papier)
      expect(get().slides[0].layoutKey).toBe(papier.layoutKey)
      get().keepPreview()
      expect(get().slides[0].layoutKey).toBe(papier.layoutKey)
    })

    it('keeps the layout when the template one has fewer slots than photos', () => {
      withPhotos(2)
      get().previewTemplate(neon)
      expect(get().slides[0].layoutKey).toBe('g2h')
    })

    it('brings the photo look', () => {
      withPhotos(1)
      get().previewTemplate(retro)
      expect(get().photoLook).toEqual(retro.photoLook)
    })

    it('leaves the preference for other projects alone when the parts are changed', () => {
      withPhotos(1)
      get().setTemplateParts({ ...get().templateParts, layout: false, photo: false })
      expect(get().photoOnlyParts).toEqual({ layout: false, photo: false })
      expect(get().templateParts).toEqual(initial.templateParts)
      get().previewTemplate(papier)
      expect(get().slides[0].layoutKey).toBe('g2h')
    })

    it('restyles as before once the collage has a text', () => {
      withPhotos(1)
      useAppStore.setState({ texts: [makeText(1, 1080, 1920)] })
      get().previewTemplate(papier)
      expect(get().slides[0].layoutKey).toBe('g2h')
    })
  })

  it('keeps a previewed template when something else is changed, as its own undo step', () => {
    vi.advanceTimersByTime(1000)
    get().previewTemplate(papier)
    get().setWrapper('postcard')
    expect(get().templatePreview).toBeNull()
    expect(get().routeStyle.color).toBe('#8a3b24')
    expect(get().wrapper.id).toBe('postcard')
    get().undo()
    expect(get().wrapper.id).toBe('none')
    expect(get().routeStyle.color).toBe('#8a3b24')
    get().undo()
    expect(get().routeStyle.color).toBe(initial.routeStyle.color)
  })

  it('keeps a previewed template when another tab opens', () => {
    get().previewTemplate(papier)
    get().setSubTab('style', 'wrapper')
    expect(get().templatePreview).toBeNull()
    expect(get().templateId).toBe('papier')
  })

  it('marks the look as changed after a hand edit and clears it when the template is applied again', () => {
    get().applyTemplate(papier, all)
    expect(lookChanged(get(), papier, all)).toBe(false)
    get().updateRouteStyle({ coreWidth: 12 })
    expect(lookChanged(get(), papier, all)).toBe(true)
    get().applyTemplate(papier, all)
    expect(lookChanged(get(), papier, all)).toBe(false)
  })

  it('does not mark an untouched look as changed when it was saved before the style colour was recorded', () => {
    get().applyTemplate(papier, all)
    const { styleColor: _, ...saved } = get().routeStyle
    useAppStore.setState({ routeStyle: saved })
    expect(lookChanged(get(), papier, all)).toBe(false)
  })

  it('turns off what a sticker style left when another style is applied', () => {
    get().addText()
    const naklejka = BUILT_IN_TEMPLATES.find((t) => t.id === 'naklejka')!
    get().applyTemplate(naklejka, all)
    expect(get().sticker?.color).toBe('#f2b8f5')
    expect(get().routeStyle.casing).toBeDefined()
    expect(get().texts[0]).toMatchObject({ outlineEnabled: true, hardShadow: naklejka.titleEffect?.hardShadow })
    get().applyTemplate(papier, all)
    expect(get().sticker).toBeNull()
    expect(get().routeStyle.casing).toBeUndefined()
    expect(get().texts[0]).toMatchObject({ outlineEnabled: false, hardShadow: undefined })
    expect(get().statsStyle.hardShadow).toBeUndefined()
  })

  it('gives a text and a place added after a style the look of that style', () => {
    const naklejka = BUILT_IN_TEMPLATES.find((t) => t.id === 'naklejka')!
    get().applyTemplate(naklejka, all)
    const textId = get().addText()
    expect(get().texts.find((t) => t.id === textId)).toMatchObject({ fontFamily: naklejka.fonts.data, color: get().titleStyle.color, outlineEnabled: true, hardShadow: naklejka.titleEffect?.hardShadow })
    const placeId = get().addWaypoint(10)
    expect(get().waypoints.find((w) => w.id === placeId)).toMatchObject({ fontFamily: naklejka.fonts.note, color: get().statsStyle.color })
  })

  it('adds plain elements with the style flag off, and lays the style on all of them on request', () => {
    const naklejka = BUILT_IN_TEMPLATES.find((t) => t.id === 'naklejka')!
    get().applyTemplate(naklejka, all)
    get().setStyleNewElements(false)
    const textId = get().addText()
    expect(get().texts.find((t) => t.id === textId)).toMatchObject({ outlineEnabled: false })
    expect(get().texts.find((t) => t.id === textId)?.fontFamily).not.toBe(naklejka.fonts.title)
    get().applyStyleEverywhere()
    expect(get().texts.find((t) => t.id === textId)).toMatchObject({ fontFamily: naklejka.fonts.data, outlineEnabled: true })
  })

  it('sets headings and body texts in their own fonts, from a style and from a pair', () => {
    useAppStore.setState({ texts: [{ ...makeText(1, 0, 0), role: 'title' }, makeText(2, 0, 0), { ...makeText(3, 0, 0), level: 'text' }] })
    const font = (id: number) => get().texts.find((t) => t.id === id)?.fontFamily
    get().applyTemplate({ ...papier, fonts: { ...papier.fonts, text: 'Raleway' } }, all)
    expect([font(1), font(2), font(3)]).toEqual(['Cinzel', 'Cinzel', 'Raleway'])
    get().setProjectFonts({ heading: 'Syne', text: 'Great Vibes' })
    expect([font(1), font(2), font(3)]).toEqual(['Syne', 'Syne', 'Great Vibes'])
    expect(get().titleStyle).toMatchObject({ fontFamily: 'Syne', textFont: 'Great Vibes' })
    const added = get().addText()
    expect(font(added)).toBe('Great Vibes')
    get().undo()
    get().undo()
    expect([font(1), font(2), font(3)]).toEqual(['Cinzel', 'Cinzel', 'Raleway'])
  })

  it('marks fonts changed over the style as the person\'s own, keeps them when unifying, and restores the style\'s', () => {
    useAppStore.setState({ texts: [{ ...makeText(1, 0, 0), role: 'title' }, { ...makeText(2, 0, 0), level: 'text' }] })
    const font = (id: number) => get().texts.find((t) => t.id === id)?.fontFamily
    get().applyTemplate(papier, all)
    expect(hasOwnFonts(get())).toBe(false)
    expect([font(1), font(2)]).toEqual(['Cinzel', 'Lora'])
    get().setProjectFonts({ heading: 'Syne', text: 'Great Vibes' })
    expect(hasOwnFonts(get())).toBe(true)
    get().applyStyleEverywhere()
    expect([font(1), font(2)]).toEqual(['Syne', 'Great Vibes'])
    get().restoreStyleFonts()
    expect(hasOwnFonts(get())).toBe(false)
    expect([font(1), font(2)]).toEqual(['Cinzel', 'Lora'])
  })

  it('leaves the photos alone unless asked, and lays the film look of a style on them when asked', () => {
    const retro = BUILT_IN_TEMPLATES.find((t) => t.id === 'retro70')!
    get().applyTemplate(retro, get().templateParts)
    expect(get().photoLook.grade).toBe('none')
    get().applyTemplate(retro, all)
    expect(get().photoLook).toEqual({ grade: 'warm', fade: 0, grain: 28 })
    get().applyTemplate(papier, all)
    expect(get().photoLook.grade).toBe('none')
  })

  it('bends only the title of a wave style, types every text of a typing style, and clears both after', () => {
    useAppStore.setState({ texts: [{ ...makeText(1, 0, 0), role: 'title' }, makeText(2, 0, 0)] })
    const byId = (id: string) => BUILT_IN_TEMPLATES.find((t) => t.id === id)!
    get().applyTemplate(byId('gravel'), all)
    expect(get().texts.map((t) => t.warp?.kind)).toEqual(['wave', undefined])
    get().applyTemplate(byId('dokument'), all)
    expect(get().texts.map((t) => [t.warp, t.typing?.cps])).toEqual([[undefined, 12], [undefined, 12]])
    get().applyTemplate(papier, all)
    expect(get().texts.every((t) => !t.typing && !t.warp)).toBe(true)
  })

  it('leaves the ink outline of a badge, an icon and a bent caption to them when a style changes the texts', () => {
    const ink = { outlineEnabled: true, outlineColor: '#111', outlineWidth: 4 }
    get().updateText(get().addText(), { badge: { shape: 'burst', color: '#f39' }, ...ink })
    get().updateText(get().addText(), { warp: { kind: 'arc', amount: 40 }, ...ink })
    get().addText('icon')
    const pieces = get().texts.map(({ outlineEnabled, hardShadow, warp }) => ({ outlineEnabled, hardShadow, warp }))
    get().applyTemplate(papier, all)
    expect(get().texts.map(({ outlineEnabled, hardShadow, warp }) => ({ outlineEnabled, hardShadow, warp }))).toEqual(pieces)
  })

  it('shows the stamp with its styles and hides it with others', () => {
    const byId = (id: string) => BUILT_IN_TEMPLATES.find((t) => t.id === id)!
    get().applyTemplate(byId('dokument'), all)
    expect(get().stamp).toBe(true)
    get().applyTemplate(papier, all)
    expect(get().stamp).toBe(false)
  })

  it('puts a map sticker on with Notes z trasy, keeps its size set by hand, and keeps it with another style', () => {
    const notes = BUILT_IN_TEMPLATES.find((t) => t.id === 'notes')!
    get().addMapSticker()
    const id = get().mapStickers[0].id
    get().updateMapSticker(id, { size: 0.7 })
    get().applyTemplate(notes, all)
    expect(get().mapStickers).toHaveLength(1)
    expect(get().mapStickers[0]).toMatchObject({ id, route: '#e9572b', size: 0.7, look: 'notes', edge: 'white', shadow: 'soft', routeOutside: false })
    const kept = get().mapStickers
    get().applyTemplate(papier, all)
    expect(get().mapStickers).toEqual(kept)
  })

  it('duplicates a map sticker with its settings, a little off the original', () => {
    const kind = get().addMapSticker()
    const id = get().mapStickers[0].id
    get().updateMapSticker(id, { look: 'sketch', zoom: 2, scope: { kind: 'day', day: 1, only: true } })
    get().setPlacement(kind, { x: 100, y: 200 })
    get().duplicateMapSticker(id)
    const [original, copy] = get().mapStickers
    expect(copy).toEqual({ ...original, id: copy.id })
    expect(copy.id).not.toBe(original.id)
    expect(get().placements[`mapSticker:${copy.id}`]).toEqual({ x: 140, y: 240 })
    expect(get().selection).toEqual({ kind: 'element', element: `mapSticker:${copy.id}` })
  })

  it('leaves no place or layer behind when a map sticker is removed, so a new one starts fresh', () => {
    const kind = get().addMapSticker()
    const id = get().mapStickers[0].id
    get().setPlacement(kind, { x: 10, y: 20 })
    get().setLayerOrder([`element:${kind}`, 'text:1'])
    get().removeMapSticker(id)
    expect(get().placements[kind]).toBeUndefined()
    expect(get().layerOrder).toEqual(['text:1'])
  })

  it('drops the selection when undo takes away the selected map sticker', () => {
    registerMapSticker()
    get().addMapSticker()
    get().undo()
    expect(get().mapStickers).toEqual([])
    expect(get().selection).toBeNull()
  })

  it('leaves saving and deleting a template out of undo', () => {
    get().updateRouteStyle({ color: '#ff0000' })
    const steps = get().past.length
    get().saveTemplate('Mój')
    get().deleteTemplate(get().customTemplates[0].id)
    get().saveTemplate('Drugi')
    expect(get().past).toHaveLength(steps)
    get().undo()
    expect(get().routeStyle.color).not.toBe('#ff0000')
    expect(get().customTemplates.map((t) => t.name)).toEqual(['Drugi'])
  })
})

describe('format layouts', () => {
  it('reflows texts between formats and keeps hand-placed ones', () => {
    get().setAspectKey('4:5')
    get().addText()
    const id = get().texts[0].id
    get().updateText(id, { x: 100, y: 1000 })

    get().setAspectKey('9:16')
    expect(get().texts[0].y).toBeCloseTo(1000 * (1920 / 1350), 0)

    get().updateText(id, { y: 900 })
    get().setAspectKey('1:1')
    expect(get().texts[0].y).toBeCloseTo(800, 0)

    get().setAspectKey('9:16')
    expect(get().texts[0].y).toBe(900)

    get().setAspectKey('4:5')
    expect(get().texts[0].y).toBe(1000)
  })

  it('keeps story elements out of the safe zones', () => {
    get().setAspectKey('4:5')
    get().addText()
    get().updateText(get().texts[0].id, { y: 20 })
    get().setAspectKey('9:16')
    expect(get().texts[0].y).toBeGreaterThanOrEqual(250)
  })

  it('returns to the automatic layout on reset', () => {
    get().setAspectKey('4:5')
    get().addText()
    const id = get().texts[0].id
    get().updateText(id, { y: 700 })
    get().setAspectKey('9:16')
    const auto = get().texts[0].y
    get().updateText(id, { y: auto + 200 })
    get().resetFormatLayout()
    expect(get().texts[0].y).toBeCloseTo(auto, 0)
  })
})

describe('multi-day routes', () => {
  const gpx = (lat: number, name: string) =>
    new File(
      [
        `<gpx><trk><name>${name}</name><trkseg>${[0, 1, 2].map((i) => `<trkpt lat="${lat + i * 0.01}" lon="19"><ele>10</ele></trkpt>`).join('')}</trkseg></trk></gpx>`,
      ],
      `${name}.gpx`,
    )

  it('forgets the days of the trip before when a new route is loaded, and undo brings them back', async () => {
    vi.useRealTimers()
    const written = { layout: 'board' as const, title: 'Bieszczady', band: '2026', firstDate: '2026-06-11', extra: [{ key: 'x1', date: '2026-06-15' }], edits: { p1: { name: 'Prom' } } }
    get().addSeriesSlide('summary')
    get().updateSlide(1, { summaryStyle: 'days', days: written, ownLook: { paper: '#ffffff', ink: '#000000', accent: '#aa0000' } })
    await get().loadGpxFile(gpx(50, 'Pierwszy'))
    await get().loadGpxFile(gpx(51, 'Drugi'), true)
    expect(get().slides[1].days).toEqual(written)
    get().removePart(2)
    get().updateDays(1, 'p2', (s) => ({ days: { ...s.days, page: 0 } }))
    await get().loadGpxFile(gpx(52, 'Trzeci'))
    expect(get().slides[1].days).toEqual({ layout: 'board', page: undefined, trip: undefined, edits: {} })
    expect(get().slides[1].ownLook?.paper).toBe('#ffffff')
    get().undo()
    expect(get().slides[1].days).toMatchObject(written)

    get().setAspectKey('16:9')
    await get().loadGpxFile(gpx(53, 'Czwarty'))
    const all = [...get().slides, ...get().parkedSlides].flatMap((s) => s.days ?? [])
    expect(all).toEqual([{ layout: 'board', page: undefined, trip: undefined, edits: {} }])
  })

  it('joins files into one track with a day each and removes a day again', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'Pierwszy'))
    expect(selectRouteDays(get())).toHaveLength(0)
    await get().loadGpxFile(gpx(51, 'Drugi'), true)
    await get().loadGpxFile(gpx(52, 'Trzeci'), true)
    expect(selectRouteDays(get()).map((d) => [d.startIdx, d.endIdx])).toEqual([[0, 2], [3, 5], [6, 8]])
    expect(new Set(selectRouteDays(get()).map((d) => d.color)).size).toBe(3)
    expect(selectTrack(get())?.points).toHaveLength(9)

    get().addWaypoint(4)
    get().removePart(selectRouteDays(get())[1].id)
    expect(selectTrack(get())?.points).toHaveLength(6)
    expect(selectRouteDays(get()).map((d) => [d.startIdx, d.endIdx])).toEqual([[0, 2], [3, 5]])
    expect(get().waypoints).toHaveLength(0)

    get().removePart(selectRouteDays(get())[0].id)
    expect(selectRouteDays(get())).toHaveLength(0)
    expect(selectTrack(get())?.points).toHaveLength(3)
  })

  it('keeps the places of the other days where they were when a day is removed', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    await get().loadGpxFile(gpx(51, 'B'), true)
    await get().loadGpxFile(gpx(52, 'C'), true)
    get().addWaypoint(1)
    get().addWaypoint(7.5)
    const before = get().waypoints.map((w) => selectTrack(get())!.points[Math.floor(w.trackPos)].lat)
    get().removePart(selectRouteDays(get())[1].id)
    expect(get().waypoints.map((w) => selectTrack(get())!.points[Math.floor(w.trackPos)].lat)).toEqual(before)
    expect(get().waypoints[1].trackPos).toBe(4.5)
  })

  it('moves a place along the route in one undo step and lets go of its planner stop', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    const id = get().addWaypoint(0)
    get().updateWaypoint(id, { stopId: 7, dx: 30, dy: -20 })
    const steps = get().past.length
    get().moveWaypoint(id, 0.8)
    get().moveWaypoint(id, 1.5)
    expect(get().waypoints[0]).toMatchObject({ trackPos: 1.5, stopId: undefined, dx: 30, dy: -20 })
    expect(get().past.length).toBe(steps + 1)
    // Kept to the visible range.
    get().moveWaypoint(id, 9)
    expect(get().waypoints[0].trackPos).toBe(2)
    get().undo()
    expect(get().waypoints[0]).toMatchObject({ trackPos: 0, stopId: 7 })
  })

  it('steps a place by a distance along the route', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    const id = get().addWaypoint(0)
    const cum = trackCumKm(selectTrack(get()), [])!
    get().stepWaypoint(id, cum[1] / 2)
    expect(get().waypoints[0].trackPos).toBeCloseTo(0.5)
    get().stepWaypoint(id, -10)
    expect(get().waypoints[0].trackPos).toBe(0)
  })

  it('undoes appending a day: the track and its range go back together', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    get().setRange({ start: 0, end: 1 })
    await get().loadGpxFile(gpx(51, 'B'), true)
    get().undo()
    expect(selectTrack(get())?.points).toHaveLength(3)
    expect(get().range).toEqual({ start: 0, end: 1 })
  })

  it('undoes loading another file: the previous route comes back with its places', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    get().addWaypoint(1)
    await get().loadGpxFile(gpx(60, 'B'))
    expect(selectTrack(get())?.points[0].lat).toBe(60)
    expect(get().waypoints).toHaveLength(0)
    get().undo()
    expect(selectTrack(get())?.points[0].lat).toBe(50)
    expect(get().waypoints).toHaveLength(1)
    expect(get().texts.find((t) => t.role === 'title')?.text).toBe('A')
  })

  it('undoes removing a day', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    await get().loadGpxFile(gpx(51, 'B'), true)
    get().removePart(selectRouteDays(get())[1].id)
    expect(selectTrack(get())?.points).toHaveLength(3)
    get().undo()
    expect(selectTrack(get())?.points).toHaveLength(6)
    expect(selectRouteDays(get())).toHaveLength(2)
  })

  it('undoes a change of a day colour', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    await get().loadGpxFile(gpx(51, 'B'), true)
    const color = selectRouteDays(get())[1].color
    get().updatePart(selectRouteDays(get())[1].id, { color: '#123456' })
    expect(selectRouteDays(get())[1].color).toBe('#123456')
    get().undo()
    expect(selectRouteDays(get())[1].color).toBe(color)
  })

  it('replaces the whole route when a file is loaded without append', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    await get().loadGpxFile(gpx(51, 'B'), true)
    await get().loadGpxFile(gpx(52, 'C'))
    expect(selectRouteDays(get())).toHaveLength(0)
    expect(selectTrack(get())?.points).toHaveLength(3)
  })

  it('turns the track name into one centred title, styled by the template', async () => {
    vi.useRealTimers()
    const plakat = BUILT_IN_TEMPLATES.find((t) => t.id === 'plakat')!
    get().applyTemplate(plakat, { fonts: true, route: false, frame: false, colors: true, layout: false, points: false, effects: false, photo: false })
    await get().loadGpxFile(gpx(50, 'Sardynia'))
    await get().loadGpxFile(gpx(51, 'Dzień 2'), true)
    const titles = get().texts.filter((t) => t.role === 'title')
    expect(titles).toHaveLength(1)
    expect(titles[0]).toMatchObject({ text: 'Sardynia', x: 0, fontFamily: 'Cinzel', color: plakat.textColor, uppercase: true })

    await get().loadGpxFile(gpx(52, 'Korsyka'))
    expect(get().texts.filter((t) => t.role === 'title').map((t) => t.text)).toEqual(['Korsyka'])
  })
})

describe('photo library', () => {
  it('removes a photo and empties the slots that used it', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2)] })
    get().setLayout(0, 'g2h')
    get().assignPhoto(0, 0, 1)
    get().assignPhoto(0, 1, 2)
    get().removePhoto(1)
    expect(get().photos.map((p) => p.id)).toEqual([2])
    expect(get().slides[0].slots[0]).toBeUndefined()
    expect(get().slides[0].slots[1]?.photoId).toBe(2)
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

describe('persisted state migration', () => {
  const migrate = useAppStore.persist.getOptions().migrate!

  it('upgrades v2 custom templates and keeps the one-row stats header', async () => {
    const legacy = { ...BUILT_IN_TEMPLATES[0], fonts: undefined, gradient: undefined, fontFamily: 'Lora', bgColor: '#123456', statsStyle: { fontSize: 30, spacing: 40 } }
    const out = (await migrate({ statsStyle: { ...initial.statsStyle }, customTemplates: [legacy] }, 2)) as Partial<typeof initial>
    expect(out.statsStyle?.arrangement).toBe('row')
    const t = out.customTemplates![0]
    expect(t.fonts).toEqual({ title: 'Lora', data: 'Lora', note: 'Lora' })
    expect(t.gradient).toMatchObject({ from: '#123456', to: '#123456', grain: 0 })
    expect(t.statsStyle.arrangement).toBe('row')
  })
})

describe('stats header rotation', () => {
  it('is not remembered, and a rotation saved by an older version is dropped', async () => {
    get().updateStatsStyle({ rotation: 90 })
    const saved = useAppStore.persist.getOptions().partialize!(get()) as { statsStyle: Record<string, unknown> }
    expect(saved.statsStyle).not.toHaveProperty('rotation')
    const migrate = useAppStore.persist.getOptions().migrate!
    const old = (await migrate({ statsStyle: { ...initial.statsStyle, rotation: 90 } }, 3)) as { statsStyle: Record<string, unknown> }
    expect(old.statsStyle).not.toHaveProperty('rotation')
    const merged = useAppStore.persist.getOptions().merge!(old, initial) as typeof initial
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

describe('slide overrides', () => {
  // Two photo slides in a series, the second one with a frame exception.
  const series = () => {
    get().addSeriesSlide('photos')
    expect(get().carouselKind).toBe('slides')
  }

  it('switching a part on copies the project value; editing it leaves the project alone', () => {
    series()
    const projectFrame = get().collage.frame
    get().setSlideOverride(1, 'frame', true)
    expect(get().slides[1].collageOverride?.frame).toEqual(projectFrame)
    get().updateSlideFrame(1, { enabled: !projectFrame.enabled })
    expect(get().slides[1].collageOverride?.frame?.enabled).toBe(!projectFrame.enabled)
    expect(get().collage.frame).toEqual(projectFrame)
    expect(get().slides[0].collageOverride).toBeUndefined()
  })

  it('removes the whole exception once its last part is switched off', () => {
    series()
    get().setSlideOverride(1, 'frame', true)
    get().setSlideOverride(1, 'spacing', true)
    get().setSlideOverride(1, 'frame', false)
    expect(get().slides[1].collageOverride?.spacing).toBeDefined()
    expect(get().slides[1].collageOverride?.frame).toBeUndefined()
    get().clearSlideOverride(1)
    expect(get().slides[1].collageOverride).toBeUndefined()
  })

  it('undo steps back one slide change at a time', () => {
    series()
    get().setSlideOverride(1, 'spacing', true)
    get().updateSlideSpacing(1, { margin: 120 })
    get().updateSlideSpacing(1, { gap: 40 })
    get().undo()
    expect(get().slides[1].collageOverride?.spacing).toEqual({ gap: get().collage.gap, margin: 120 })
    get().undo()
    expect(get().slides[1].collageOverride?.spacing?.margin).toBe(get().collage.margin)
  })

  it('applies the exception to every other photo slide, or clears them', () => {
    series()
    get().addSeriesSlide('photos')
    get().setSlideOverride(1, 'spacing', true)
    get().applySlideOverrideToPhotoSlides(1)
    expect(get().slides[0].collageOverride?.spacing).toBeDefined()
    expect(get().slides[2].collageOverride?.spacing).toBeDefined()
    get().clearSlideOverride(1)
    get().applySlideOverrideToPhotoSlides(1)
    expect(get().slides[0].collageOverride).toBeUndefined()
  })

  it('does nothing in a panorama', () => {
    series()
    get().setCarouselKind('panorama')
    get().setSlideOverride(1, 'frame', true)
    expect(get().slides[1].collageOverride).toBeUndefined()
  })
})

describe('slide overrides and templates', () => {
  const papier = BUILT_IN_TEMPLATES.find((t) => t.id === 'papier')!
  const all = { fonts: true, route: true, frame: true, colors: true, layout: false, points: true, effects: true, photo: true }
  const withOverrides = () => {
    get().addSeriesSlide('photos')
    get().setSlideOverride(1, 'background', true)
    get().setSlideOverride(1, 'spacing', true)
    get().setSlideOverride(1, 'frame', true)
    vi.advanceTimersByTime(1000)
  }

  it('colours from a template clear the background and frame exceptions, but keep spacing', () => {
    withOverrides()
    get().applyTemplate(papier, { ...all, colors: true, frame: false, layout: false })
    expect(get().slides[1].collageOverride?.spacing).toBeDefined()
    expect(get().slides[1].collageOverride?.background).toBeUndefined()
    expect(get().slides[1].collageOverride?.frame).toBeDefined()
    get().undo()
    expect(get().slides[1].collageOverride?.background).toBeDefined()
  })

})

describe('export format opacity', () => {
  it('a transparent slide in a series makes the export PNG; a coloured one makes it opaque', () => {
    get().addSeriesSlide('photos')
    expect(get().carouselKind).toBe('slides')
    expect(allSlidesOpaque(get())).toBe(false)
    get().setSlideOverride(0, 'background', true)
    get().updateSlideBackground(0, { bgKind: 'color' })
    expect(allSlidesOpaque(get())).toBe(false)
    get().setSlideOverride(1, 'background', true)
    get().updateSlideBackground(1, { bgKind: 'color' })
    expect(allSlidesOpaque(get())).toBe(true)
  })

  it('a skipped slide does not count', () => {
    get().addSeriesSlide('photos')
    get().setSlideOverride(0, 'background', true)
    get().updateSlideBackground(0, { bgKind: 'color' })
    get().toggleSkipSlide(1)
    expect(allSlidesOpaque(get())).toBe(true)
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

describe('travel journal style', () => {
  it('puts a country-shaped journal map sticker under the framed photo, which alone has a thin white frame', () => {
    const journal = BUILT_IN_TEMPLATES.find((t) => t.id === 'dziennik')!
    get().applyTemplate(journal, { fonts: true, route: true, frame: true, colors: true, layout: true, points: true, effects: true, photo: true })
    const [sticker] = get().mapStickers
    expect(sticker).toMatchObject({ look: 'journal', shape: 'country', edge: 'none', shadow: 'soft', labels: true, route: '#ea5a1c' })
    expect(get().collage.frame).toMatchObject({ enabled: false, color: '#ffffff', thickness: 14, style: 'equal' })
    const order = get().layerOrder
    expect(order.indexOf(`element:mapSticker:${sticker.id}`)).toBeLessThan(order.indexOf('slot:0:1'))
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

describe('marker', () => {
  const line = (x: number, y: number): [number, number, number][] => Array.from({ length: 10 }, (_, i) => [x + i * 10, y, 0.5])
  const stroke = (x = 100, y = 100) => ({ pen: 'felt' as const, color: '#e2452f', size: 1, points: line(x, y) })

  it('adds strokes to one drawing per slide, each its own undo step', () => {
    const id = get().addMarkerStroke(0, stroke())
    get().addMarkerStroke(0, stroke(200, 300))
    expect(get().markers).toHaveLength(1)
    expect(get().markers[0]).toMatchObject({ id, font: 'Kalam', linked: true })
    expect(get().markers[0].strokes.map((s) => s.id)).toEqual([1, 2])
    get().undo()
    expect(get().markers[0].strokes).toHaveLength(1)
    get().undo()
    expect(get().markers).toHaveLength(0)
  })

  it("starts a drawing in the slide's handwritten font", () => {
    useAppStore.setState({ texts: [{ ...makeText(1, 1080, 1350), fontFamily: 'Caveat' }] })
    get().addMarkerStroke(0, stroke())
    expect(get().markers[0].font).toBe('Caveat')
    expect(get().markers[0].strokes[0].font).toBe('Caveat')
  })

  it('moves, reorders, duplicates and recolours a stroke, one step each', () => {
    const d = get().addMarkerStroke(0, stroke())
    get().addMarkerStroke(0, stroke(100, 400))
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
    const d = get().addMarkerStroke(0, stroke())
    get().selectMarkerStroke(d, 1)
    get().removeMarkerStroke(d, 1)
    expect(get().markers).toHaveLength(0)
    expect(get().selection).toBeNull()
    expect(get().markerStroke).toBeNull()
  })

  it("changes the slide's handwritten texts with the font, not the title, in one step", () => {
    useAppStore.setState({
      texts: [
        { ...makeText(1, 1080, 1350), fontFamily: 'Kalam', role: 'title' },
        { ...makeText(2, 1080, 1350), fontFamily: 'Kalam' },
        { ...makeText(3, 1080, 1350), fontFamily: 'Inter' },
      ],
    })
    const d = get().addMarkerStroke(0, stroke())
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
    const w = FORMATS[get().aspectKey].w
    // Crosses the border a little, its middle on slide 1: the whole drawing moves by the same shift.
    get().addMarkerStroke(1, stroke(2 * w - 60, 200))
    get().moveSlide(1, 2)
    const xs = get().markers[0].strokes[0].points.map((p) => p[0])
    expect(xs[0]).toBe(3 * w - 60)
    expect(xs[9]).toBe(3 * w + 30)
    get().removeSlide(2)
    expect(get().markers).toHaveLength(0)
  })

  it('forgets a picked stroke an undo took away, and deleting it then leaves no step', () => {
    const d = get().addMarkerStroke(0, stroke())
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
    const d = get().addMarkerStroke(0, stroke(100, 100))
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
    get().setPlacement(kind, { x: 100, y: 200 })
    get().updateChatSticker(id, { theme: 'dark', replyLabel: null })
    get().duplicateChatSticker(id)
    const copy = get().chatStickers[1]
    expect(copy).toMatchObject({ theme: 'dark', replyLabel: null })
    expect(get().placements[`chatSticker:${copy.id}`]).toEqual({ x: 140, y: 240 })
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

describe('story templates', () => {
  it('replaces the slides after the frame in one undo step and drops texts on the replaced slides', () => {
    const w = 1080
    const before = [{ layoutKey: 'g1' as const, slots: {} }, { layoutKey: 'g1' as const, slots: {}, kind: 'summary' as const }]
    useAppStore.setState({
      mode: 'map',
      aspectKey: '4:5',
      photos: Array.from({ length: 12 }, (_, i) => fakePhoto(i + 1)),
      slides: before,
      texts: [makeText(1, 0, 0), { ...makeText(2, 0, 0), x: w + 50 }],
    })
    const left = get().applyStoryTemplate('activity')
    // No route here: the profile and numbers are left out.
    expect(get().slides.map((s) => s.kind ?? 'photos')).toEqual(['photos', 'photos', 'photos', 'photos', 'photos'])
    expect(get().slides[0]).toBe(before[0])
    expect(get().texts.map((t) => t.id)).toEqual([1])
    expect(get().carouselKind).toBe('slides')
    expect(left).toBe(0)
    get().undo()
    expect(get().slides).toBe(before)
    expect(get().texts.map((t) => t.id)).toEqual([1, 2])
  })
})

describe('place look', () => {
  const three = () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2), fakePhoto(3)] })
    const ids = [10, 40, 70].map((pos) => get().addWaypoint(pos))
    ids.forEach((id, i) => get().updateWaypoint(id, { photoId: i + 1 }))
    vi.advanceTimersByTime(1000)
    return ids
  }
  const place = (id: number) => get().waypoints.find((w) => w.id === id)!

  it('changes one place only, and undo takes the exception back', () => {
    const [a, b] = three()
    get().updatePointLook(a, { marker: 'circle', size: 'S' })
    expect(place(a).look).toEqual({ marker: 'circle', size: 'S' })
    expect(place(b).look).toBeUndefined()
    expect(get().pointStyle).toEqual(initial.pointStyle)
    get().undo()
    expect(place(a).look).toBeUndefined()
  })

  it('a change of the shared look leaves an exception alone', () => {
    const [a] = three()
    get().updatePointLook(a, { size: 'L' })
    get().updatePointStyle({ marker: 'square' })
    expect(place(a).look).toEqual({ size: 'L' })
  })

  it('"set for all places" makes this look shared and clears every exception in one step', () => {
    const [a, b, c] = three()
    get().updatePointLook(a, { marker: 'polaroid', size: 'L', tilt: 8 })
    vi.advanceTimersByTime(1000)
    get().updatePointLook(b, { marker: 'film' })
    vi.advanceTimersByTime(1000)
    const steps = get().past.length
    get().setSharedPointLook(a)
    expect(get().pointStyle).toEqual({ marker: 'polaroid', size: 'L', tilt: 8 })
    expect([a, b, c].map((id) => place(id).look)).toEqual([undefined, undefined, undefined])
    expect(get().past).toHaveLength(steps + 1)
    get().undo()
    expect(place(b).look).toEqual({ marker: 'film' })
    expect(get().pointStyle).toEqual(initial.pointStyle)
  })

  it('"as the others" drops the exception', () => {
    const [a] = three()
    get().updatePointLook(a, { marker: 'film', tilt: 5 })
    get().resetPointLook(a)
    expect(place(a).look).toBeUndefined()
  })

  it('a template changes the shared look and keeps the exceptions, as a slide keeps its own style', () => {
    const [a] = three()
    get().updatePointLook(a, { marker: 'film' })
    const square = BUILT_IN_TEMPLATES.find((t) => t.pointStyle?.marker === 'square')!
    get().applyTemplate(square, { fonts: false, route: false, frame: false, colors: false, layout: false, points: true, effects: false, photo: false })
    expect(get().pointStyle.marker).toBe('square')
    expect(place(a).look).toEqual({ marker: 'film' })
  })

  it('scatters the leans of the places with a photo in one undo step', () => {
    const ids = three()
    const bare = get().addWaypoint(90)
    vi.advanceTimersByTime(1000)
    const steps = get().past.length
    get().scatterPointTilts()
    expect(get().past).toHaveLength(steps + 1)
    const leans = ids.map((id) => pointLookTilt(place(id)))
    for (const lean of leans) expect(Math.abs(lean)).toBeGreaterThanOrEqual(2)
    expect(Math.sign(leans[0])).toBe(-Math.sign(leans[1]))
    expect(Math.sign(leans[1])).toBe(-Math.sign(leans[2]))
    expect(place(bare).look).toBeUndefined()
    get().undo()
    expect(ids.map((id) => place(id).look)).toEqual([undefined, undefined, undefined])
  })

  // An unset lean is the polaroid's own -3°.
  const pointLookTilt = (w: { look?: { tilt?: number } }) => w.look?.tilt ?? -3

  it('a new place takes the shared look', () => {
    const [a] = three()
    get().updatePointLook(a, { marker: 'circle' })
    expect(place(get().addWaypoint(95)).look).toBeUndefined()
  })
})

describe('photos on the map', () => {
  it('adds a place with a photo, selected, in one undo step', () => {
    useAppStore.setState({ photos: [fakePhoto(3)] })
    const past = get().past.length
    const id = get().addPhotoWaypoint(12.5, 3)
    expect(get().waypoints.find((w) => w.id === id)).toMatchObject({ trackPos: 12.5, photoId: 3 })
    expect(get().selection).toEqual({ kind: 'waypoint', id })
    expect(get().past).toHaveLength(past + 1)
    get().undo()
    expect(get().waypoints).toHaveLength(0)
  })

  it('moves the labels of a spread in one undo step and leaves the dots where they are', () => {
    get().addWaypoint(1)
    get().addWaypoint(2)
    const before = get().waypoints
    const past = get().past.length
    get().spreadWaypointLabels((wps) => new Map(wps.map((w, i) => [w.id, { dx: i * 100, dy: -50 }])))
    expect(get().waypoints.map((w) => [w.trackPos, w.dx, w.dy])).toEqual([[1, 0, -50], [2, 100, -50]])
    expect(get().past).toHaveLength(past + 1)
    get().undo()
    expect(get().waypoints).toBe(before)
  })
})

describe('camera clocks and pinned photos', () => {
  // A point a minute from 08:00 UTC.
  const timedGpx = () =>
    new File(
      [
        `<gpx><trk><name>Gruzja</name><trkseg>${Array.from({ length: 60 }, (_, i) => `<trkpt lat="${42 + i * 0.001}" lon="44"><ele>10</ele><time>2026-05-03T08:${String(i).padStart(2, '0')}:00Z</time></trkpt>`).join('')}</trkseg></trk></gpx>`,
      ],
      'gruzja.gpx',
    )
  const at = (minute: number) => Date.UTC(2026, 4, 3, 8, minute)
  const H = 3_600_000

  it('moves places pinned by time with the camera clock, in one undo step, and leaves the others', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(timedGpx())
    // The camera wrote Polish time: two hours behind.
    useAppStore.setState({ photos: [{ ...fakePhoto(1), geo: { camera: 'X-T30', time: at(10) - 2 * H } }, { ...fakePhoto(2), geo: { camera: 'iPhone', time: at(30) } }] })
    get().pinPhotoWaypoints([
      { photoId: 1, trackPos: 20, pinnedBy: 'time' },
      { photoId: 2, trackPos: 30, pinnedBy: 'time' },
    ])
    expect(get().waypoints.map((w) => [w.photoId, w.pinnedBy])).toEqual([[1, 'time'], [2, 'time']])
    const past = get().past.length
    get().setCameraClock('X-T30', 2 * H)
    expect(get().cameraClocks).toEqual({ 'X-T30': 2 * H })
    expect(get().waypoints.map((w) => w.trackPos)).toEqual([10, 30])
    expect(get().past).toHaveLength(past + 1)
    get().undo()
    expect(get().cameraClocks).toEqual({})
    expect(get().waypoints[0].trackPos).toBe(20)
  })

  it('takes the pin off a place moved or given another photo by hand', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2)] })
    get().pinPhotoWaypoints([{ photoId: 1, trackPos: 5, pinnedBy: 'gps' }, { photoId: 2, trackPos: 6, pinnedBy: 'time' }])
    const [a, b] = get().waypoints
    get().updateWaypoint(a.id, { trackPos: 7 })
    get().updateWaypoint(b.id, { photoId: 1 })
    expect(get().waypoints.map((w) => w.pinnedBy)).toEqual([undefined, undefined])
  })

  it('pins and lays out the photos in a single step', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2)] })
    const past = get().past.length
    get().pinPhotoWaypoints([{ photoId: 1, trackPos: 5, pinnedBy: 'gps' }, { photoId: 2, trackPos: 6, pinnedBy: 'gps' }], (wps) => new Map(wps.map((w, i) => [w.id, { dx: i * 300, dy: -40 }])))
    expect(get().waypoints.map((w) => [w.dx, w.dy])).toEqual([[0, -40], [300, -40]])
    expect(get().past).toHaveLength(past + 1)
  })

  it('saves the clocks with the project and restores old projects without them', () => {
    get().setCameraClock('X-T30', 2 * H)
    const doc = pickDocument(get())
    expect(doc.cameraClocks).toEqual({ 'X-T30': 2 * H })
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
