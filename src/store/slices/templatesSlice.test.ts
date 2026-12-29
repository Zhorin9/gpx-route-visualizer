// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { registerMapSticker } from '../../features/map-sticker'
import { BUILT_IN_TEMPLATES } from '../../utils/templates'
import { pickDocument } from '../document'
import { hasOwnFonts, lookChanged } from './templatesSlice'
import { deleteTemplate, setPreferences, usePreferences } from '../preferences'
import { setPending } from '../pendingChange'
import { useAppStore } from '../useAppStore'
import { makeText } from '../defaults'
import { freshStore, initial, get, override, fakePhoto } from '../testing'

freshStore()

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
    expect(usePreferences.getState().editorPlacement).toBe('auto')
    setPreferences({ editorPlacement: 'inline' })
    expect(usePreferences.getState().editorPlacement).toBe('inline')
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

  it('counts in a preview still waiting to be drawn, so it cannot come back later', () => {
    const before = pickDocument(get())
    setPending(() => get().previewTemplate(papier))
    get().endPreview()
    expect(pickDocument(get())).toEqual(before)
    setPending(() => get().previewTemplate(papier))
    get().setActiveTab('media')
    expect(get().templatePreview).toBeNull()
    expect(get().templateId).toBe('papier')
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
      useAppStore.setState({ slides: [{ id: 'first', layoutKey: 'g2h', slots }] })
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
      get().setTemplateParts({ ...usePreferences.getState().templateParts, layout: false, photo: false })
      expect(get().photoOnlyParts).toEqual({ layout: false, photo: false })
      expect(usePreferences.getState().templateParts).toEqual(usePreferences.getInitialState().templateParts)
      get().previewTemplate(papier)
      expect(get().slides[0].layoutKey).toBe('g2h')
    })

    it('restyles as before once the collage has a text', () => {
      withPhotos(1)
      useAppStore.setState({ texts: [makeText(1, 'first', 1080, 1920)] })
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
    setPreferences({ styleNewElements: false })
    const textId = get().addText()
    expect(get().texts.find((t) => t.id === textId)).toMatchObject({ outlineEnabled: false })
    expect(get().texts.find((t) => t.id === textId)?.fontFamily).not.toBe(naklejka.fonts.title)
    get().applyStyleEverywhere()
    expect(get().texts.find((t) => t.id === textId)).toMatchObject({ fontFamily: naklejka.fonts.data, outlineEnabled: true })
  })

  it('sets headings and body texts in their own fonts, from a style and from a pair', () => {
    useAppStore.setState({ texts: [{ ...makeText(1, 'first', 0, 0), role: 'title' }, makeText(2, 'first', 0, 0), { ...makeText(3, 'first', 0, 0), level: 'text' }] })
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
    useAppStore.setState({ texts: [{ ...makeText(1, 'first', 0, 0), role: 'title' }, { ...makeText(2, 'first', 0, 0), level: 'text' }] })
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
    get().applyTemplate(retro, usePreferences.getState().templateParts)
    expect(get().photoLook.grade).toBe('none')
    get().applyTemplate(retro, all)
    expect(get().photoLook).toEqual({ grade: 'warm', fade: 0, grain: 28 })
    get().applyTemplate(papier, all)
    expect(get().photoLook.grade).toBe('none')
  })

  it('bends only the title of a wave style, types every text of a typing style, and clears both after', () => {
    useAppStore.setState({ texts: [{ ...makeText(1, 'first', 0, 0), role: 'title' }, makeText(2, 'first', 0, 0)] })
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
    get().setPlacement(kind, { slide: 'first', x: 100, y: 200 })
    get().duplicateMapSticker(id)
    const [original, copy] = get().mapStickers
    expect(copy).toEqual({ ...original, id: copy.id })
    expect(copy.id).not.toBe(original.id)
    expect(get().placements[`mapSticker:${copy.id}`]).toEqual({ slide: 'first', x: 140, y: 240 })
    expect(get().selection).toEqual({ kind: 'element', element: `mapSticker:${copy.id}` })
  })

  it('leaves no place or layer behind when a map sticker is removed, so a new one starts fresh', () => {
    const kind = get().addMapSticker()
    const id = get().mapStickers[0].id
    get().setPlacement(kind, { slide: 'first', x: 10, y: 20 })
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
    deleteTemplate(usePreferences.getState().customTemplates[0].id)
    get().saveTemplate('Drugi')
    expect(get().past).toHaveLength(steps)
    get().undo()
    expect(get().routeStyle.color).not.toBe('#ff0000')
    expect(usePreferences.getState().customTemplates.map((t) => t.name)).toEqual(['Drugi'])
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
    expect(override(1)?.spacing).toBeDefined()
    expect(override(1)?.background).toBeUndefined()
    expect(override(1)?.frame).toBeDefined()
    get().undo()
    expect(override(1)?.background).toBeDefined()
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

describe('story templates', () => {
  it('replaces the slides after the frame in one undo step and drops texts on the replaced slides', () => {
    const before = [{ id: 'first', layoutKey: 'g1' as const, slots: {} }, { id: 'b', layoutKey: 'g1' as const, slots: {}, kind: 'summary' as const }]
    useAppStore.setState({
      mode: 'map',
      aspectKey: '4:5',
      photos: Array.from({ length: 12 }, (_, i) => fakePhoto(i + 1)),
      slides: before,
      texts: [makeText(1, 'first', 0, 0), makeText(2, 'b', 0, 0)],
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
