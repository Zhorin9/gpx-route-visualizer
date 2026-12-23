// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { useAppStore } from '../../store/useAppStore'
import { presetLook } from './roles'
import i18n from '../../i18n'
import { contrastRatio } from '../../utils/color'
import { boardColors } from './board'
import { bookColors } from './book'
import { slideRoles } from './draw'
import { exportedSlides, projectLook, seriesWarnings, slideLook, daysOf } from '../../utils/series'
import { showsDaysTab, tripSlides } from '../../utils/series'
import { isBlank, withDayEdit } from './model'
import { selectTripSource } from './source'
import { makeWaypoint } from '../../store/defaults'
import type { Photo } from '../../types'

const initial = useAppStore.getState()
const get = () => useAppStore.getState()
const days = (i = 1) => daysOf(get().slides[i])

describe('the tab of the days', () => {
  beforeEach(() => {
    useAppStore.setState(initial, true)
    get().startProject('map')
    get().addSeriesSlide('photos')
    get().addSeriesSlide('summary')
    get().updateSlide(2, { summaryStyle: 'days' })
    get().setActiveSlide(0)
    get().setActiveTab('texts')
  })

  it('opens with its slide and gives the tab before it back', () => {
    get().setActiveSlide(2)
    expect(get().activeTab).toBe('days')
    get().setActiveSlide(1)
    expect(get().activeTab).toBe('texts')
    expect(showsDaysTab(get())).toBe(false)
  })

  it('works without a route', () => {
    expect(get().routeSource).toBeNull()
    get().setActiveSlide(2)
    expect(showsDaysTab(get())).toBe(true)
  })

  it('stays closed once another tab was chosen on the slide, until it is opened again', () => {
    get().setActiveSlide(2)
    get().setActiveTab('style')
    get().setActiveSlide(0)
    get().setActiveSlide(2)
    expect(get().activeTab).toBe('style')
    get().setActiveTab('days')
    get().setActiveSlide(0)
    expect(get().activeTab).toBe('style')
    get().setActiveSlide(2)
    expect(get().activeTab).toBe('days')
  })

  it('stays in Zdjęcia while the style is being picked, and goes when it is undone', () => {
    get().addSeriesSlide('summary')
    const at = get().activeSlide
    get().setActiveTab('media')
    get().updateSlide(at, { summaryStyle: 'days' })
    expect(get().activeTab).toBe('media')
    get().setActiveTab('days')
    get().undo()
    expect(showsDaysTab(get())).toBe(false)
    expect(get().activeTab).toBe('media')
  })

  it('goes with a removed slide', () => {
    get().setActiveSlide(2)
    get().removeSlide(2)
    expect(get().activeTab).toBe('texts')
  })

  it('opens a day from the slide and closes it when the slide is left', () => {
    get().showDay(2, 'x1')
    expect(get()).toMatchObject({ activeSlide: 2, activeTab: 'days', openDay: 'x1' })
    get().setActiveSlide(0)
    expect(get().openDay).toBeNull()
  })
})

describe('the slides of one trip', () => {
  beforeEach(() => {
    useAppStore.setState(initial, true)
    get().startProject('map')
    get().addSeriesSlide('summary')
    get().updateSlide(1, { summaryStyle: 'days', days: { title: 'Bieszczady', extra: Array.from({ length: 12 }, (_, i) => ({ key: `x${i + 1}` })) } })
  })

  it('adds the rest once and changes them together', () => {
    get().addRestOfDays(1, 2)
    expect(get().slides.map((s) => daysOf(s)?.page)).toEqual([undefined, undefined, 1])
    get().addRestOfDays(1, 2)
    expect(get().slides).toHaveLength(3)
    get().updateDays(2, 'name', (s) => ({ days: withDayEdit(s.days ?? {}, 'x1', { name: 'Prom' }) }))
    expect(days(1)?.edits?.x1.name).toBe('Prom')
    expect(days(1)?.page).toBeUndefined()
    expect(days(2)).toMatchObject({ page: 1, edits: { x1: { name: 'Prom' } } })
    get().updateDays(1, 'colors', () => ({ ownLook: presetLook('sea', 'Inter') }))
    expect(get().slides[2].ownLook?.preset).toBe('sea')
    expect(days(2)?.page).toBe(1)
  })

  it('changes the layout of the whole trip and loses nothing on the way', () => {
    get().addRestOfDays(1, 2)
    const edit = { name: 'Prom', short: 'PROM', picture: 'route' as const, crop: { zoom: 2, offsetX: 0, offsetY: 0 } }
    get().updateDays(1, 'edit', (s) => ({ days: withDayEdit({ ...s.days, note: 'Pieszo', fonts: 'poster', hide: ['places'] }, 'x1', edit) }))
    const before = get().slides
    get().updateDays(1, 'layout', (s) => ({ days: { ...s.days, layout: 'board' } }))
    expect(get().slides.slice(1).map((s) => daysOf(s)?.layout)).toEqual(['board', 'board'])
    get().updateDays(1, 'layout', (s) => ({ days: { ...s.days, layout: undefined } }))
    expect(get().slides).toEqual(before)
  })

  it('leaves another trip alone', () => {
    get().addRestOfDays(1, 2)
    get().duplicateSlide(1)
    expect(tripSlides(get().slides, 1)).toEqual([1, 3])
    expect(tripSlides(get().slides, 2)).toEqual([2])
    get().addRestOfDays(2, 2)
    expect(tripSlides(get().slides, 2)).toEqual([2, 3])
    get().updateDays(2, 'title', (s) => ({ days: { ...s.days, title: 'Kopia' } }))
    expect(get().slides.map((s) => daysOf(s)?.title)).toEqual([undefined, 'Bieszczady', 'Kopia', 'Kopia', 'Bieszczady'])
  })

  it('keeps the trip together when its second page goes first', () => {
    get().addRestOfDays(1, 2)
    get().moveSlide(2, 1)
    expect(get().slides.map((s) => daysOf(s)?.page)).toEqual([undefined, 1, undefined])
    expect(tripSlides(get().slides, 1)).toEqual([1, 2])
    get().updateDays(1, 'title', () => ({ days: { title: 'Tatry' } }))
    get().updateDays(2, 'note', (s) => ({ days: { ...s.days, note: 'Pieszo' } }))
    expect(days(1)).toMatchObject({ title: 'Tatry', note: 'Pieszo', page: 1 })
    get().addRestOfDays(1, 2)
    expect(get().slides).toHaveLength(3)
  })

  it('leaves a page without days out of the export until they are back', () => {
    get().addRestOfDays(1, 2)
    const hide = (hidden?: boolean) =>
      get().updateDays(1, 'hide', (s) => ({ days: Array.from({ length: 5 }, (_, i) => `x${i + 1}`).reduce((p, key) => withDayEdit(p, key, { hidden }), s.days ?? {}) }))
    expect(exportedSlides(get().slides)).toEqual([0, 1, 2])
    hide(true)
    expect(exportedSlides(get().slides)).toEqual([0, 1])
    hide()
    expect(exportedSlides(get().slides)).toEqual([0, 1, 2])
    hide(true)
    get().undo()
    expect(exportedSlides(get().slides)).toEqual([0, 1, 2])
  })

  it('brings a page back skipped when the export is full', () => {
    get().addRestOfDays(1, 2)
    const hide = (hidden?: boolean) =>
      get().updateDays(1, 'hide', (s) => ({ days: Array.from({ length: 5 }, (_, i) => `x${i + 1}`).reduce((p, key) => withDayEdit(p, key, { hidden }), s.days ?? {}) }))
    hide(true)
    while (exportedSlides(get().slides).length < 20) get().addSeriesSlide('summary')
    hide()
    expect(exportedSlides(get().slides)).toHaveLength(20)
    expect(get().slides.find((s) => daysOf(s)?.page)).toMatchObject({ skipped: true, blank: undefined })
    expect(get().toast?.message).toBe(i18n.t('series.limit'))
  })

  it('keeps to the project font under a colour set until it has its own', () => {
    get().updateDays(1, 'colors', () => ({ ownLook: presetLook('sea') }))
    const font = () => slideLook(get().slides[1], projectLook(get())).font
    useAppStore.setState((s) => ({ titleStyle: { ...s.titleStyle, fontFamily: 'Lora' } }))
    expect(font()).toBe('Lora')
    get().updateSlide(1, { ownLook: presetLook('sea', 'Inter') })
    expect(font()).toBe('Inter')
  })

  it('warns about a slide with no days', () => {
    get().updateDays(1, 'empty', () => ({ days: {} }))
    expect(seriesWarnings(get().slides, new Map(), null, {}, (s) => isBlank(s, selectTripSource(get())))).toEqual(['Slajd 2: brak dni do pokazania'])
  })

  it('changes only the background of a colour set', () => {
    const look = { ...presetLook('brick'), font: 'Inter' }
    const scene = { look, gradient: null, slides: [], photos: new Map() }
    const set = slideRoles({ ownLook: look }, scene)
    const roles = slideRoles({ ownLook: look, background: { source: 'color', color: '#ffe8f0', fromSlide: null, blur: 0, dim: 45 } }, scene)
    expect(roles).toMatchObject({ from: '#ffe8f0', to: '#ffe8f0', paper: set.paper, deep: set.deep, accent: set.accent })
    expect(contrastRatio(roles.on, '#ffe8f0')).toBeGreaterThanOrEqual(4.5)
  })

  it('draws the lettering in the picked colours, exactly', () => {
    const look = { ...presetLook('brick'), font: 'Inter' }
    const scene = { look, gradient: null, slides: [], photos: new Map() }
    const inks = { title: '#ff00aa', text: '#00aaff', dates: '#ffee00', stamps: '#112233' }
    const set = slideRoles({ ownLook: look }, scene)
    const roles = slideRoles({ ownLook: look, days: { inks: { bars: inks } } }, scene)
    expect(slideRoles({ ownLook: look, days: { layout: 'board', inks: { bars: inks } } }, scene)).toEqual(set)
    expect(roles).toMatchObject({ from: set.from, paper: set.paper, ink: inks.text, onDeep: inks.dates })
    expect(boardColors(roles)).toMatchObject({ title: inks.title, day: inks.dates, text: inks.text, ground: boardColors(set).ground })
    expect(bookColors(roles)).toMatchObject({ pen: inks.text, inks: Array(5).fill(inks.stamps), page: bookColors(set).page })
    expect(slideRoles({ ownLook: look, days: { inks: { bars: { text: '#00aaff' } } } }, scene)).toMatchObject({ onDeep: set.onDeep, echo: set.echo })
  })

  it('takes light text for a photo behind it only when there is one', () => {
    const behind = { source: 'photo' as const, color: '#000000', fromSlide: null, blur: 0, dim: 45 }
    const look = { ...presetLook('sun'), font: 'Inter' }
    const slot = { ...get().slides[0], slots: { 0: { photoId: 1, zoom: 1, offsetX: 0, offsetY: 0 } } }
    const roles = (photos: number[]) => slideRoles({ background: behind, ownLook: look }, { look, gradient: null, slides: [slot], photos: new Map(photos.map((id) => [id, { id } as Photo])) })
    expect(roles([1]).from).toBe('#262626')
    expect(roles([])).toEqual(slideRoles({ ownLook: look }, { look, gradient: null, slides: [], photos: new Map() }))
  })

  it('undoes typing in a field as one step', () => {
    for (const title of ['T', 'Ta', 'Tatry']) get().updateDays(1, 'title', (s) => ({ days: { ...s.days, title } }))
    get().undo()
    expect(days()?.title).toBe('Bieszczady')
  })

  it('follows the project style unless the slide has its own', () => {
    const roles = (i: number) => slideRoles(get().slides[i], { look: slideLook(get().slides[i], projectLook(get())), gradient: null, slides: get().slides, photos: new Map() })
    const before = roles(1)
    get().applyPhotoTheme({ bg: '#102030', text: '#ffffff', route: '#ffcc00', accent: '#00ccff' })
    expect(roles(1)).not.toEqual(before)
    get().updateDays(1, 'colors', () => ({ ownLook: presetLook('brick', 'Inter') }))
    const own = roles(1)
    get().applyPhotoTheme({ bg: '#fafafa', text: '#111111', route: '#aa0000', accent: '#00ccff' })
    expect(roles(1)).toEqual(own)
  })
})

describe('names of removed places', () => {
  const edits = { w1: { name: 'Prom' }, w2: { hidden: true } }
  beforeEach(() => {
    useAppStore.setState(initial, true)
    get().startProject('map')
    get().addSeriesSlide('summary')
    get().updateSlide(1, { summaryStyle: 'days', days: { edits } })
    useAppStore.setState({ waypoints: [makeWaypoint(1, 0), makeWaypoint(2, 5)] })
  })

  it('go with the place and come back with undo', () => {
    get().deleteWaypoint(2)
    expect(days()?.edits).toEqual({ w1: { name: 'Prom' } })
    get().undo()
    expect(days()?.edits).toEqual(edits)
  })

  it('go when the project becomes a collage, also from parked slides', () => {
    get().setAspectKey('16:9')
    get().changeMode('collage')
    expect([...get().slides, ...get().parkedSlides].flatMap((s) => Object.keys(daysOf(s)?.edits ?? {}))).toEqual([])
  })
})
