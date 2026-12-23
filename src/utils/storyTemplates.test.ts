import { describe, expect, it } from 'vitest'
import { MAX_EXPORT_SLIDES, newSlide, seriesRoute } from './series'
import { groupByDay, layoutForCount, planStory, splitEven, storyOrder, storyTemplate, type StoryInput } from './storyTemplates'
import { layoutDef } from './layouts'
import type { GpxPoint, Photo, Slide } from '../types'

const T0 = Date.UTC(2026, 6, 14, 6)
const HOUR = 3_600_000
const points: GpxPoint[] = Array.from({ length: 11 }, (_, i) => ({ lat: 46 + i * 0.01, lon: 10, ele: 1000 + i * 50, time: T0 + i * 10 * 60_000 }))
const route = seriesRoute(points, [])
const photo = (id: number, time?: number): Photo => ({ id, name: `${id}.jpg`, image: null as unknown as HTMLCanvasElement, thumb: '', geo: time === undefined ? undefined : { time } })
// Uploaded in reverse, so chronology has to be read from the clock.
const photos = (n: number, timed = true) => Array.from({ length: n }, (_, i) => photo(n - i, timed ? T0 + (n - i) * 60_000 : undefined))
const mapFrame: Slide = { id: 'a', layoutKey: 'g1', slots: {} }
const input = (over: Partial<StoryInput> = {}): StoryInput => ({ photos: [], frame: mapFrame, mode: 'map', route, dayBreaks: [], dayCount: 0, w: 1080, h: 1350, ...over })
const kinds = (slides: Slide[]) => slides.map((s) => s.kind)
const ids = (slide: Slide) => Object.values(slide.slots).map((a) => a.photoId)

describe('story templates', () => {
  it('lays out 12 photos with a route as the activity story: 7 slides with the frame, in time order', () => {
    const plan = planStory(storyTemplate('activity'), input({ photos: photos(12) }))
    expect(plan.slides).toHaveLength(6)
    expect(kinds(plan.slides)).toEqual(['profile', 'photos', 'photos', 'photos', 'summary', 'photos'])
    expect(plan.slides.slice(1, 4).flatMap(ids)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    expect(ids(plan.slides[5])).toEqual([12])
    expect(plan.slides[4]).toMatchObject({ question: 'Gdzie jechać następnym razem?' })
    expect(plan.unused).toBe(0)
    expect(plan.frame).toBe(mapFrame)
  })

  it('makes no data slides without a route', () => {
    for (const id of ['activity', 'trip', 'short', 'photos'] as const) {
      const plan = planStory(storyTemplate(id), input({ photos: photos(5), route: null }))
      expect(kinds(plan.slides).every((k) => k === 'photos')).toBe(true)
    }
    expect(planStory(storyTemplate('short'), input({ route: null })).slides).toEqual([])
  })

  it('handles no photos, one photo and five', () => {
    expect(kinds(planStory(storyTemplate('activity'), input()).slides)).toEqual(['profile', 'summary'])
    const one = planStory(storyTemplate('activity'), input({ photos: photos(1) })).slides
    expect(kinds(one)).toEqual(['profile', 'summary', 'photos'])
    const five = planStory(storyTemplate('photos'), input({ photos: photos(5) })).slides
    expect(five.map(ids)).toEqual([[1, 2, 3, 4], [5]])
    expect(five[0].layoutKey).toBe('g22')
  })

  it('keeps the upload order without camera times, and puts undated photos after dated ones', () => {
    const plan = planStory(storyTemplate('photos'), input({ photos: photos(3, false) }))
    expect(plan.slides.flatMap(ids)).toEqual([3, 2, 1])
    expect(storyOrder([photo(1), photo(2, T0 + HOUR), photo(3, T0)]).map((p) => p.id)).toEqual([3, 2, 1])
  })

  it('stays within the export limit and leaves the rest in the pool', () => {
    const plan = planStory(storyTemplate('photos'), input({ photos: photos(100) }))
    expect(plan.slides.length + 1).toBeLessThanOrEqual(MAX_EXPORT_SLIDES)
    expect(plan.slides.every((s) => Object.keys(s.slots).length === layoutDef(s.layoutKey).cells.length)).toBe(true)
    expect(plan.unused).toBe(100 - plan.slides.flatMap(ids).length)
    expect(plan.unused).toBeGreaterThan(0)
    const forty = planStory(storyTemplate('activity'), input({ photos: photos(40) }))
    expect(forty.slides.length + 1).toBeLessThanOrEqual(MAX_EXPORT_SLIDES)
    expect(new Set(forty.slides.flatMap(ids)).size).toBe(forty.slides.flatMap(ids).length)
  })

  it('picks a layout that holds the slide photos and fits the format', () => {
    for (const n of [1, 2, 3, 4])
      for (const v of [0, 1, 2, 3]) {
        expect(layoutDef(layoutForCount(n, v, 1080, 1350)).cells).toHaveLength(n)
        const wide = layoutDef(layoutForCount(n, v, 1920, 1080))
        expect(wide.orientation).not.toBe('portrait')
      }
    expect(splitEven([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([[1, 2, 3], [4, 5], [6, 7]])
  })

  it('opens an empty collage frame with the first photos and leaves a filled one alone', () => {
    const plan = planStory(storyTemplate('photos'), input({ photos: photos(6), mode: 'collage' }))
    expect(ids(plan.frame)).toEqual([1])
    expect(plan.slides.flatMap(ids)).toEqual([2, 3, 4, 5, 6])
    const filled: Slide = { id: 'a', layoutKey: 'g1', slots: { 0: { photoId: 4, zoom: 1, offsetX: 0, offsetY: 0 } } }
    const kept = planStory(storyTemplate('photos'), input({ photos: photos(6), mode: 'collage', frame: filled }))
    expect(kept.frame).toBe(filled)
    expect(kept.slides.flatMap(ids)).not.toContain(4)
  })

  it('splits a trip by day: by route part where the photo was taken, else by date', () => {
    const at = (id: number, i: number): Photo => ({ ...photo(id, T0 + i), geo: { lat: points[i].lat, lon: 10, time: T0 + i } })
    const byPart = groupByDay([at(1, 1), at(2, 2), at(3, 7), at(4, 9)], route, [5])
    expect(byPart.map((d) => d.map((p) => p.id))).toEqual([[1, 2], [3, 4]])
    const byDate = groupByDay([photo(1, T0), photo(2, T0 + HOUR), photo(3), photo(4, T0 + 26 * HOUR)], null, [])
    expect(byDate.map((d) => d.map((p) => p.id))).toEqual([[1, 2, 3], [4]])
    const days = [0, 0, 0, 1, 2, 2].map((d, i) => photo(i + 1, T0 + d * 24 * HOUR + i * 60_000))
    const trip = planStory(storyTemplate('trip'), input({ photos: days }))
    expect(trip.slides.filter((s) => s.kind === 'photos').map(ids)).toEqual([[1, 2, 3], [4], [5], [6]])
    expect(trip.slides.find((s) => s.kind === 'summary')?.figures).toContain('days')
  })

  it('ends a trip of two days or more with the day by day slide', () => {
    const last = (dayBreaks: number[]) => planStory(storyTemplate('trip'), input({ photos: photos(5), dayBreaks })).slides.at(-1)
    expect(last([5])).toMatchObject({ kind: 'summary', summaryStyle: 'days', question: '' })
    expect(last([])?.kind).toBe('photos')
    const oneFile = planStory(storyTemplate('trip'), input({ photos: photos(5), dayCount: 3 })).slides
    expect(oneFile[oneFile.length - 1]).toMatchObject({ summaryStyle: 'days' })
  })

  it('builds slides the editor already knows', () => {
    const plan = planStory(storyTemplate('activity'), input({ photos: photos(4) }))
    expect(plan.slides[0]).toMatchObject({ ...newSlide('profile'), id: expect.any(String) })
    expect(plan.slides[1]).toMatchObject({ overlays: newSlide('photos').overlays })
  })
})
