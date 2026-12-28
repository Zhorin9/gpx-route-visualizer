// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { FORMATS } from '../../core/formats/registry'
import { tornOpening } from '../../core/torn/edge'
import { photoCoversFrame, slideSlots, slotCount } from '../../utils/layouts'
import { fakePhoto, freshStore, get } from '../testing'
import { pickDocument } from '../document'
import { useAppStore } from '../useAppStore'
import { onTornPhoto, tornInk } from '../tornInk'
import { averageColor } from '../../utils/averageColor'
import { INK, PAPER, contrastRatio } from '../../utils/color'
import { BUILT_IN_TEMPLATES } from '../../utils/templates'
import { FONTS_AND_EFFECTS } from './templatesSlice'
import type { PhotoSlide } from '../../types'

freshStore()
vi.mock('../../utils/averageColor', () => ({ averageColor: vi.fn(() => null) }))
beforeEach(() => void vi.mocked(averageColor).mockReturnValue(null))

const slide = (i = 0) => get().slides[i] as PhotoSlide

it('is picked, filled and undone like any other layout', () => {
  useAppStore.setState({ photos: [1, 2, 3].map(fakePhoto) })
  const before = pickDocument(get())
  get().setLayout(0, 't3')
  expect(slide()).toEqual({ ...before.slides[0], layoutKey: 't3' })
  expect(get().texts).toEqual(before.texts)
  expect(slotCount(slide())).toBe(3)
  get().assignPhoto(0, 1, 2)
  expect(slide().slots[1].photoId).toBe(2)
  vi.advanceTimersByTime(2000)
  get().undo()
  get().undo()
  expect(pickDocument(get())).toEqual(before)
})

it('lets the background through, also when the photo spans the slide', () => {
  useAppStore.setState({ photos: [fakePhoto(1)] })
  const { w, h } = FORMATS['4:5']
  for (const key of ['t1', 't2'] as const) {
    get().setLayout(0, key)
    get().assignPhoto(0, 0, 1)
    expect(photoCoversFrame(get(), w, h, get().collage)).toBe(false)
  }
})

it('keeps each layout its own lines and tears again under one step each', () => {
  get().setLayout(0, 't2')
  const lines = [{ at: 0.4, tilt: 0 }, { at: 0.7, tilt: 0 }]
  get().updateTorn(0, { lines: { t2: lines } })
  get().updateTorn(0, { seed: 1 })
  expect(slide().torn).toEqual({ seed: 1, lines: { t2: lines } })
  const { w, h } = FORMATS['4:5']
  const opening = tornOpening(slide(), w, h)!
  expect(opening.top).toBeGreaterThan(h * 0.4)
  expect(opening.bottom).toBeLessThan(h * 0.7)
  get().setLayout(0, 't3')
  expect(slideSlots(get().collage, get(), 0, w, h).find((s) => s.index === 0)!.edges![0].y).toBeCloseTo(h / 3)
  expect(tornOpening(slide(), w, h)).toBeNull()
})

const photo = (id: number) => ({ ...fakePhoto(id), image: { width: 1600, height: 1200 } as HTMLCanvasElement })

function onDark() {
  vi.mocked(averageColor).mockReturnValue('#203050')
  const { statsStyle, titleStyle } = get()
  useAppStore.setState({ photos: [photo(1), photo(2)], statsStyle: { ...statsStyle, color: INK }, titleStyle: { ...titleStyle, color: INK } })
  get().assignPhoto(0, 0, 1)
}
const inks = () => [tornInk(get(), 'title', get().titleStyle.color, slide().id), tornInk(get(), 'stats', get().statsStyle.color, slide().id)]

it('makes the title and the stats readable on the photo and leaves their own colours be', () => {
  onDark()
  expect(inks()).toEqual([INK, INK])
  get().setLayout(0, 't1')
  expect(inks()).toEqual([PAPER, PAPER])
  expect([get().titleStyle.color, get().statsStyle.color]).toEqual([INK, INK])
  vi.mocked(averageColor).mockReturnValue('#e8e8e8')
  get().assignPhoto(0, 0, 2)
  expect(inks()).toEqual([INK, INK])
  vi.mocked(averageColor).mockReturnValue('#203050')
  get().assignPhoto(0, 0, 1)
  expect(inks()).toEqual([PAPER, PAPER])
  get().setLayout(0, 'g1')
  expect(inks()).toEqual([INK, INK])
  expect(slide().torn?.ink).toBeUndefined()
})

it('leaves a colour picked by hand, and all of them without auto contrast', () => {
  onDark()
  get().setLayout(0, 't1')
  useAppStore.setState({ statsStyle: { ...get().statsStyle, color: '#aa2200' } })
  get().assignPhoto(0, 0, 2)
  get().setLayout(0, 't2')
  expect(inks()).toEqual([PAPER, '#aa2200'])
  get().setLayout(0, 'g1')
  expect(inks()).toEqual([INK, '#aa2200'])
  get().updateBackground({ autoContrast: false })
  get().setLayout(0, 't1')
  expect(inks()).toEqual([INK, '#aa2200'])
})

it('keeps them readable when a style brings its own colours', () => {
  onDark()
  get().setLayout(0, 't1')
  const style = BUILT_IN_TEMPLATES.find((t) => contrastRatio(t.textColor, '#203050') < 4.5)!
  get().applyTemplate(style, { ...FONTS_AND_EFFECTS, colors: true })
  expect(inks()[1]).toBe(PAPER)
  get().setLayout(0, 'g1')
  expect(inks()[1]).toBe(style.textColor)
})

it('knows when the title stands on the photo and not on the ground of the map', () => {
  onDark()
  expect(onTornPhoto(get(), slide().id)).toBe(false)
  get().setLayout(0, 't1')
  expect(onTornPhoto(get(), slide().id)).toBe(true)
  get().setLayout(0, 'g1')
  expect(onTornPhoto(get(), slide().id)).toBe(false)
})
