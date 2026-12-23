// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { useAppStore } from '../useAppStore'
import { allSlidesOpaque } from '../selectors'
import { isPanorama, isRibbon, layoutDef, slotCount } from '../../utils/layouts'
import { freshStore, get, override, fakePhoto } from '../testing'

freshStore()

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
    useAppStore.setState((s) => ({ slides: [s.slides[0], { id: 'b', layoutKey: 'g1', slots: {}, kind: 'profile' }] }))
    get().setCarouselKind('ribbon')
    expect(get().slides[1]).toEqual({ id: 'b', layoutKey: 'c10', slots: {} })
  })

  it('keeps an unknown layout on one full photo', () => {
    expect(layoutDef('zz' as never).key).toBe('g1')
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
    get().setActiveSlide(1)
    get().addText()
    const { slide } = get().texts[0]
    expect(slide).toBe(get().slides[1].id)
    get().moveSlide(1, 2)
    expect(get().slides.map((s) => s.kind)).toEqual([undefined, 'profile', 'photos'])
    expect(get().slides[2].id).toBe(slide)
    get().removeSlide(0)
    expect(get().slides).toHaveLength(3)
    get().duplicateSlide(2)
    get().removeSlide(2)
    expect(get().slides).toHaveLength(3)
    expect(get().texts).toHaveLength(0)
    get().undo()
    expect(get().texts[0].slide).toBe(slide)
  })

  it('hands a text or an arrow dragged over the border to the next slide, at the same spot', () => {
    get().addSeriesSlide('photos')
    const [first, second] = get().slides.map((sl) => sl.id)
    get().setActiveSlide(0)
    const text = get().addText()
    get().updateText(text, { x: 1080 + 50 })
    expect(get().texts[0]).toMatchObject({ slide: second, x: 50 })
    get().updateText(text, { x: -30 })
    expect(get().texts[0]).toMatchObject({ slide: first, x: 1050 })
    get().addArrow()
    get().updateArrow(get().arrows[0].id, { x1: 1100, x2: 1300 })
    expect(get().arrows[0]).toMatchObject({ slide: second, x1: 20, x2: 220 })
    get().updateArrow(get().arrows[0].id, { x1: -80 })
    expect(get().arrows[0]).toMatchObject({ slide: first, x1: 1000, x2: 1300 })
    get().setPlacement('stats', { slide: first, x: 1100, y: 5 })
    expect(get().placements.stats).toEqual({ slide: second, x: 20, y: 5 })
  })

  it('takes stickers and placed elements along with their slide, and away with it', () => {
    get().addSeriesSlide('photos')
    const [first, second] = get().slides.map((sl) => sl.id)
    const chat = get().addChatSticker()
    const pass = get().addBoardingPass()
    get().setPlacement(chat, { slide: first, x: 10, y: 10 })
    get().setPlacement('stats', { slide: second, x: 10, y: 10 })
    get().setPlacement('profile', { slide: first, x: 10, y: 10 })
    get().removeSlide(1)
    expect(Object.keys(get().placements)).toEqual([chat, 'profile'])
    // Made on the slide that went, but moved off it by hand before.
    expect(get().chatStickers[0].slide).toBe(first)
    expect(get().boardingPasses).toEqual([])
    get().undo()
    expect(pass).toBe(`boardingPass:${get().boardingPasses[0].id}`)
  })

  it('undoes removing a slide and clamps texts when the ribbon shrinks', () => {
    get().setCarousel(true)
    get().setSlideCount(3)
    get().setActiveSlide(2)
    get().addText()
    get().setSlideCount(2)
    expect(get().texts[0]).toMatchObject({ slide: get().slides[1].id, x: 1020 })
    get().undo()
    expect(get().slides).toHaveLength(3)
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
    expect(override(1)?.frame).toEqual(projectFrame)
    get().updateSlideFrame(1, { enabled: !projectFrame.enabled })
    expect(override(1)?.frame?.enabled).toBe(!projectFrame.enabled)
    expect(get().collage.frame).toEqual(projectFrame)
    expect(override(0)).toBeUndefined()
  })

  it('removes the whole exception once its last part is switched off', () => {
    series()
    get().setSlideOverride(1, 'frame', true)
    get().setSlideOverride(1, 'spacing', true)
    get().setSlideOverride(1, 'frame', false)
    expect(override(1)?.spacing).toBeDefined()
    expect(override(1)?.frame).toBeUndefined()
    get().clearSlideOverride(1)
    expect(override(1)).toBeUndefined()
  })

  it('undo steps back one slide change at a time', () => {
    series()
    get().setSlideOverride(1, 'spacing', true)
    get().updateSlideSpacing(1, { margin: 120 })
    get().updateSlideSpacing(1, { gap: 40 })
    get().undo()
    expect(override(1)?.spacing).toEqual({ gap: get().collage.gap, margin: 120 })
    get().undo()
    expect(override(1)?.spacing?.margin).toBe(get().collage.margin)
  })

  it('applies the exception to every other photo slide, or clears them', () => {
    series()
    get().addSeriesSlide('photos')
    get().setSlideOverride(1, 'spacing', true)
    get().applySlideOverrideToPhotoSlides(1)
    expect(override(0)?.spacing).toBeDefined()
    expect(override(2)?.spacing).toBeDefined()
    get().clearSlideOverride(1)
    get().applySlideOverrideToPhotoSlides(1)
    expect(override(0)).toBeUndefined()
  })

  it('does nothing in a panorama', () => {
    series()
    get().setCarouselKind('panorama')
    get().setSlideOverride(1, 'frame', true)
    expect(override(1)).toBeUndefined()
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
