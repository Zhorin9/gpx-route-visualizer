import i18n, { type TKey } from '../i18n'
import { layoutDef, layoutFits } from './layouts'
import { clamp } from './math'
import { NO_CLOCKS, type CameraClocks } from './photoClock'
import { DEFAULT_FIGURES, MAX_EXPORT_SLIDES, kindBlocker, matchGeo, newSlide, type SeriesRoute } from './series'
import type { LayoutKey, Photo, ProjectMode, Slide, SlideKind, SummaryFigure, SummaryStyle } from '../types'

// A story template lays out the whole carousel: which slides, in what order, with which photos. It never
// touches the look (colours, fonts, frames), which is the style templates' job, and it never touches the
// first slide, the editor's own frame with the title: the beats are the slides that follow it.

export type StoryTemplateId = 'activity' | 'trip' | 'number' | 'short' | 'photos'

// chronological: the photos between the first and the last; last: the latest photo alone; none: a data slide.
export type BeatPhotos = 'chronological' | 'last' | 'none'

export interface StoryBeat {
  kind: SlideKind
  photos: BeatPhotos
  // How many slides the chronological photos may take; without it the beat is a single slide.
  repeat?: { min: number; max: number }
  // One run of one or two slides per day of the trip.
  byDay?: boolean
  // Only for a route of two days or more.
  manyDays?: boolean
  figures?: SummaryFigure[]
  summaryStyle?: SummaryStyle
  question?: TKey
}

export interface StoryTemplate {
  id: StoryTemplateId
  label: TKey
  hint: TKey
  beats: StoryBeat[]
}

export const STORY_TEMPLATES: StoryTemplate[] = [
  {
    id: 'activity',
    label: 'story.activity',
    hint: 'story.activityHint',
    beats: [
      { kind: 'profile', photos: 'none' },
      { kind: 'photos', photos: 'chronological', repeat: { min: 1, max: 8 } },
      { kind: 'summary', photos: 'none', question: 'story.question' },
      { kind: 'photos', photos: 'last' },
    ],
  },
  {
    id: 'trip',
    label: 'story.trip',
    hint: 'story.tripHint',
    beats: [
      { kind: 'photos', photos: 'chronological', repeat: { min: 1, max: 16 }, byDay: true },
      { kind: 'summary', photos: 'none', figures: ['distance', 'days', 'gain'], question: 'story.question' },
      { kind: 'photos', photos: 'last' },
      { kind: 'summary', summaryStyle: 'days', photos: 'none', manyDays: true },
    ],
  },
  {
    id: 'number',
    label: 'story.number',
    hint: 'story.numberHint',
    beats: [
      { kind: 'summary', photos: 'none', figures: ['distance', 'gain', 'moving'], summaryStyle: 'hero' },
      { kind: 'photos', photos: 'chronological', repeat: { min: 1, max: 17 } },
      { kind: 'photos', photos: 'last' },
    ],
  },
  {
    id: 'short',
    label: 'story.short',
    hint: 'story.shortHint',
    beats: [
      { kind: 'profile', photos: 'none' },
      { kind: 'summary', photos: 'none' },
    ],
  },
  {
    id: 'photos',
    label: 'story.photos',
    hint: 'story.photosHint',
    beats: [
      { kind: 'photos', photos: 'chronological', repeat: { min: 1, max: 17 } },
      { kind: 'photos', photos: 'last' },
    ],
  },
]

export const storyTemplate = (id: StoryTemplateId): StoryTemplate => STORY_TEMPLATES.find((t) => t.id === id) ?? STORY_TEMPLATES[0]

// More photos than this on one slide get too small to read in the feed.
const MAX_PER_SLIDE = 4
const MAX_DAY_SLIDES = 2

// Alternated slide by slide, so a run of collages doesn't repeat one shape; the format drops what doesn't fit.
const LAYOUTS_FOR: Record<number, LayoutKey[]> = {
  1: ['g1', 'c11'],
  2: ['g2v', 'c1', 'g2h'],
  3: ['g1b2s', 'c4', 'g3h', 'w1b2s'],
  4: ['g22', 'c7', 'g1b3s'],
}

export function layoutForCount(count: number, variant: number, w: number, h: number): LayoutKey {
  const options = (LAYOUTS_FOR[count] ?? ['g1']).filter((key) => layoutFits(layoutDef(key), w, h))
  return options.length ? options[variant % options.length] : 'g1'
}

// By the camera's clock; photos without one keep their upload order, after the dated ones.
export function storyOrder(photos: readonly Photo[]): Photo[] {
  return photos
    .map((photo, i) => ({ photo, i, time: photo.geo?.time ?? Infinity }))
    .sort((a, b) => a.time - b.time || a.i - b.i)
    .map((x) => x.photo)
}

// Even runs of at most MAX_PER_SLIDE; what doesn't fit stays in the pool.
export function splitEven<T>(items: readonly T[], slides: number): T[][] {
  if (slides < 1) return []
  const take = Math.min(items.length, slides * MAX_PER_SLIDE)
  const base = Math.floor(take / slides)
  const extra = take % slides
  const out: T[][] = []
  let at = 0
  for (let i = 0; i < slides; i++) {
    const size = base + (i < extra ? 1 : 0)
    if (size) out.push(items.slice(at, at + size))
    at += size
  }
  return out
}

const slidesFor = (count: number, min: number, max: number) => (count ? Math.min(count, clamp(Math.ceil(count / MAX_PER_SLIDE), min, max)) : 0)

function localDay(time: number): string {
  const d = new Date(time)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

// A day is a part of the route (one GPX file) where the photo was taken; without parts, its date.
// Photos with neither join the day before them.
export function groupByDay(photos: readonly Photo[], route: SeriesRoute | null, dayBreaks: readonly number[], clocks: CameraClocks = NO_CLOCKS): Photo[][] {
  const groups: { key: string; photos: Photo[] }[] = []
  for (const photo of photos) {
    let key: string | null = null
    if (route && dayBreaks.length) {
      const place = matchGeo(route.points, photo.geo, clocks)
      if (place) key = `part:${dayBreaks.filter((b) => b <= place.index).length}`
    }
    if (key === null && photo.geo?.time !== undefined) key = `date:${localDay(photo.geo.time)}`
    const last = groups[groups.length - 1]
    if (key === null || last?.key === key) {
      if (last) last.photos.push(photo)
      else groups.push({ key: key ?? 'none', photos: [photo] })
    } else {
      const known = groups.find((g) => g.key === key)
      if (known) known.photos.push(photo)
      else groups.push({ key, photos: [photo] })
    }
  }
  return groups.map((g) => g.photos)
}

function chronologicalRuns(beat: StoryBeat, photos: Photo[], room: number, input: StoryInput): Photo[][] {
  const { min, max } = beat.repeat ?? { min: 1, max: 1 }
  const limit = Math.min(max, room)
  if (beat.byDay) {
    const days = groupByDay(photos, input.route, input.dayBreaks, input.clocks)
    const counts = days.map((day) => slidesFor(day.length, 1, MAX_DAY_SLIDES))
    if (days.length > 1 && counts.reduce((a, b) => a + b, 0) <= limit) return days.flatMap((day, i) => splitEven(day, counts[i]))
  }
  return splitEven(photos, slidesFor(photos.length, min, limit))
}

export interface StoryInput {
  photos: readonly Photo[]
  // The editor's frame, slide 0.
  frame: Slide
  mode: ProjectMode | null
  route: SeriesRoute | null
  dayBreaks: readonly number[]
  // The calendar days in the route, which one file may have several of.
  dayCount: number
  // The cameras' clocks set right; unset: as the files say.
  clocks?: CameraClocks
  w: number
  h: number
}

export interface StoryPlan {
  frame: Slide
  // The slides after the frame.
  slides: Slide[]
  // Photos left in the pool: past the slide limit, or past what a slide holds.
  unused: number
}

export function planStory(template: StoryTemplate, input: StoryInput): StoryPlan {
  const { w, h } = input
  const onFrame = new Set(Object.values(input.frame.slots).map((a) => a.photoId))
  let pool = storyOrder(input.photos.filter((p) => !onFrame.has(p.id)))
  let variant = 0
  const photoSlide = (photos: Photo[]): Slide => ({
    ...newSlide('photos'),
    layoutKey: layoutForCount(photos.length, variant++, w, h),
    slots: Object.fromEntries(photos.map((p, i) => [i, { photoId: p.id, zoom: 1, offsetX: 0, offsetY: 0 }])),
  })

  // A collage frame still without photos opens with the first ones.
  let frame = input.frame
  const frameCells = layoutDef(frame.layoutKey).cells.length
  if (input.mode === 'collage' && onFrame.size === 0 && frameCells > 0 && pool.length) {
    const opening = pool.slice(0, frameCells)
    pool = pool.slice(opening.length)
    frame = { ...frame, slots: Object.fromEntries(opening.map((p, i) => [i, { photoId: p.id, zoom: 1, offsetX: 0, offsetY: 0 }])) }
  }

  // Data beats without a route are left out rather than made empty; the last photo is taken before the rest.
  const beats = template.beats.filter((beat) => beat.kind === 'photos' || (input.route && !kindBlocker(beat.kind, input.route) && (!beat.manyDays || input.dayBreaks.length > 0 || input.dayCount > 1)))
  const wantsLast = beats.some((b) => b.photos === 'last')
  const last = wantsLast && pool.length ? pool[pool.length - 1] : null
  const middle = last ? pool.slice(0, -1) : pool
  const fixed = beats.filter((b) => b.photos !== 'chronological' && (b.photos !== 'last' || last)).length
  const runs = beats.some((b) => b.photos === 'chronological') ? chronologicalRuns(beats.find((b) => b.photos === 'chronological')!, middle, MAX_EXPORT_SLIDES - 1 - fixed, input) : []

  const slides = beats.flatMap((beat): Slide[] => {
    if (beat.photos === 'chronological') return runs.map(photoSlide)
    if (beat.photos === 'last') return last ? [photoSlide([last])] : []
    const slide = newSlide(beat.kind)
    if (slide.kind !== 'summary') return [slide]
    return [{ ...slide, figures: beat.figures ?? DEFAULT_FIGURES, question: beat.question ? i18n.t(beat.question) : '', ...(beat.summaryStyle && { summaryStyle: beat.summaryStyle }) }]
  })

  const placed = runs.reduce((n, run) => n + run.length, 0) + (last ? 1 : 0)
  return { frame, slides, unused: middle.length + (last ? 1 : 0) - placed }
}
