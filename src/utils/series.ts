import { detectClimbs, type Climb } from './climbs'
import { percentile, perLeg, windowMean } from '../core/data/smoothing'
import { distanceIn, distanceUnit, heightIn, heightUnit, speedUnit, type Units } from '../core/units'
import { formatNumber } from './format'
import { INK, PAPER, contrastRatio, toneOf } from './color'
import { cumulativeDistanceKm, kmBetween, nearestIndex } from './gpx'
import { newSlideId } from '../core/model/place'
import { sceneryGround } from '../core/model/sceneryColors'
import { terrainGround } from '../core/model/terrainModel'
import { layoutDef } from './layouts'
import { memoOne } from './memo'
import { NO_CLOCKS, clockOffset, nearestTimeIndex, photoTime, type CameraClocks } from './photoClock'
import type { CarouselKind, CollageStyle, DaysPoster, GpxPoint, Photo, PhotoGeo, PhotoSlide, ProfileSlide, ProjectMode, RouteStyle, Slide, SlideBackground, SlideKind, SlideLook, SlideOverlays, StatKey, StatsStyle, SummaryFigure, SummarySlide, TitleStyle } from '../types'
import { clamp } from './math'
import i18n, { type TKey } from '../i18n'

// Instagram's limit per post.
export const MAX_EXPORT_SLIDES = 20
export const LIMIT_MESSAGE: TKey = 'series.limit'

export const DEFAULT_OVERLAYS: SlideOverlays = { miniMap: 'off', marker: false }
export const DEFAULT_BACKGROUND: SlideBackground = { source: 'style', color: '#2b3a30', fromSlide: null, blur: 0, dim: 45 }
export const DEFAULT_FIGURES: SummaryFigure[] = ['distance', 'moving', 'gain']

// In the order they are offered and drawn.
export const FIGURE_LABELS: Record<SummaryFigure, TKey> = {
  distance: 'series.distance',
  moving: 'series.moving',
  duration: 'series.duration',
  gain: 'series.gain',
  avgSpeed: 'series.avgSpeed',
  highest: 'series.highest',
  climb: 'series.climb',
  days: 'series.days',
}

export const SUMMARY_FIGURES = Object.keys(FIGURE_LABELS) as SummaryFigure[]

// The stats header's keys that have a summary figure; the day label has none.
const FIGURE_OF_STAT: Partial<Record<StatKey, SummaryFigure>> = {
  distance: 'distance',
  time: 'duration',
  movingTime: 'moving',
  avgSpeed: 'avgSpeed',
  elevation: 'gain',
  maxElevation: 'highest',
}

// Keeps the order given; keys without a figure are skipped.
export function figuresFromStats(statKeys: readonly StatKey[]): SummaryFigure[] {
  return statKeys.flatMap((key) => {
    const figure = FIGURE_OF_STAT[key]
    return figure ? [figure] : []
  })
}

// What a figure is computed from: the route and the numbers of the whole track.
export interface FigureSource {
  route: SeriesRoute | null
  units: Units
  movingMs: number | null
  durationMs: number | null
  gainM: number | null
  days: number
}

// A figure split into its number and its unit, so the unit can be drawn smaller; unit is '' when it has none.
export interface FigureParts {
  value: string
  unit: string
}

const NONE: FigureParts = { value: '—', unit: '' }

function durationParts(ms: number | null): FigureParts {
  if (!ms || ms <= 0) return NONE
  const minutes = Math.round(ms / 60000)
  const h = Math.floor(minutes / 60)
  return { value: h > 0 ? `${h} h ${minutes % 60}` : String(minutes), unit: 'min' }
}

export function figureParts(figure: SummaryFigure, source: FigureSource): FigureParts {
  const { route, units } = source
  if (!route && figure !== 'days') return NONE
  switch (figure) {
    case 'distance':
      return { value: formatNumber(distanceIn(route!.totalKm, units), 0), unit: distanceUnit(units) }
    case 'moving':
      return durationParts(source.movingMs)
    case 'duration':
      return durationParts(source.durationMs)
    case 'gain':
      return source.gainM != null && route!.hasElevation ? { value: `+${formatNumber(Math.round(heightIn(source.gainM, units)))}`, unit: heightUnit(units) } : NONE
    case 'avgSpeed':
      return source.movingMs ? { value: formatNumber(distanceIn(route!.totalKm / (source.movingMs / 3_600_000), units), 1), unit: speedUnit(units) } : NONE
    case 'highest':
      return route!.hasElevation ? { value: formatNumber(Math.round(heightIn(percentile(route!.ele, 100), units))), unit: heightUnit(units) } : NONE
    case 'climb':
      return route!.hardestClimb ? { value: formatNumber(route!.hardestClimb.avgGrade, 1), unit: '%' } : NONE
    case 'days':
      return { value: String(Math.max(1, source.days)), unit: '' }
  }
}

// The one-line form the figures and the receipt show: "18 km", "2 h 17 min", "6,2%".
export function joinParts({ value, unit }: FigureParts): string {
  if (!unit) return value
  return unit === '%' ? `${value}${unit}` : `${value} ${unit}`
}

export const figureValue = (figure: SummaryFigure, source: FigureSource): string => joinParts(figureParts(figure, source))

export const slideKind = (slide: Slide): SlideKind => slide.kind ?? 'photos'

export const isPhotoSlide = (slide: Slide): slide is PhotoSlide => slideKind(slide) === 'photos'

export const isMountainSlide = (slide: Slide): slide is ProfileSlide & { profileStyle: 'scenery' } => slide.kind === 'profile' && slide.profileStyle === 'scenery'

export const isMoodSlide = (slide: Slide): slide is ProfileSlide & { profileStyle: 'mood' } => slide.kind === 'profile' && slide.profileStyle === 'mood'

export const isTerrainSlide = (slide: Slide): slide is ProfileSlide & { profileStyle: 'terrain' } => slide.kind === 'profile' && slide.profileStyle === 'terrain'

export const isDaysSlide = (slide: Slide): slide is SummarySlide & { summaryStyle: 'days' } => slide.kind === 'summary' && slide.summaryStyle === 'days'

export const daysOf = (slide: Slide | undefined): DaysPoster | undefined => (slide?.kind === 'summary' ? slide.days : undefined)

export const overlaysOf = (slide: Slide): SlideOverlays => (isPhotoSlide(slide) && slide.overlays) || DEFAULT_OVERLAYS

export const showsDaysTab = ({ slides, activeSlide, carouselKind }: { slides: Slide[]; activeSlide: number; carouselKind: CarouselKind }): boolean => {
  const slide = slides[Math.min(activeSlide, slides.length - 1)]
  return carouselKind === 'slides' && activeSlide > 0 && !!slide && isDaysSlide(slide)
}

// The slides one trip takes, wherever they stand in the series.
export function tripSlides(slides: Slide[], index: number): number[] {
  const trip = daysOf(slides[index])?.trip
  if (trip == null || !isDaysSlide(slides[index])) return [index]
  return slides.flatMap((s, i) => (isDaysSlide(s) && s.days?.trip === trip ? [i] : []))
}

export const nextTrip = (slides: Slide[]) => 1 + Math.max(0, ...slides.map((s) => daysOf(s)?.trip ?? 0))

export function slideLabel(slide: Slide, index: number, mode: ProjectMode | null): string {
  if (index === 0) return i18n.t(mode === 'collage' ? 'series.collage' : 'series.map')
  const kind = slideKind(slide)
  if (kind === 'profile') return i18n.t(isMountainSlide(slide) ? 'scenery.label' : isMoodSlide(slide) ? 'mood.label' : isTerrainSlide(slide) ? 'terrainModel.addLabel' : 'series.profile')
  if (kind === 'summary') return i18n.t('series.summary')
  return i18n.t(layoutDef(slide.layoutKey).cells.length > 1 ? 'series.collage' : 'series.photo')
}

export const isExported = (slide: Slide) => !slide.skipped && !slide.blank

export function slideNumbers(slides: Slide[]): (number | null)[] {
  let n = 0
  return slides.map((slide) => (isExported(slide) ? ++n : null))
}

export const exportedSlides = (slides: Slide[]): number[] => slides.flatMap((slide, i) => (isExported(slide) ? [i] : []))

export const roomForSlide = (slides: Slide[]) => exportedSlides(slides).length < MAX_EXPORT_SLIDES

// The mood and the land need the way alone: without heights the mood runs over flat ground, the land has its own.
export function kindBlocker(kind: SlideKind | 'mood' | 'terrain', route: SeriesRoute | null): string | null {
  if ((kind === 'profile' || kind === 'mood' || kind === 'terrain') && !route) return i18n.t('series.addGpx')
  if (kind === 'profile' && !route?.hasElevation) return i18n.t('series.addGpxElevation')
  return null
}

export function newSlide(kind: 'summary'): SummarySlide
export function newSlide(kind: 'profile'): ProfileSlide
export function newSlide(kind: 'photos' | 'collage'): PhotoSlide
export function newSlide(kind: SlideKind | 'collage'): Slide
export function newSlide(kind: SlideKind | 'collage'): Slide {
  if (kind === 'collage') return { id: newSlideId(), layoutKey: 'g2v', slots: {}, kind: 'photos', overlays: DEFAULT_OVERLAYS }
  if (kind === 'photos') return { id: newSlideId(), layoutKey: 'g1', slots: {}, kind, overlays: DEFAULT_OVERLAYS }
  if (kind === 'profile') return { id: newSlideId(), layoutKey: 'g1', slots: {}, kind, climb: true, background: DEFAULT_BACKGROUND }
  return { id: newSlideId(), layoutKey: 'g1', slots: {}, kind, figures: DEFAULT_FIGURES, question: '', background: DEFAULT_BACKGROUND }
}

// A summary that ends the series stays last.
export function insertIndex(slides: Slide[], selected: number, kind: SlideKind): number {
  const at = selected + 1
  const last = slides[slides.length - 1]
  if (at >= slides.length && slides.length > 1 && kind !== 'summary' && slideKind(last) === 'summary') return slides.length - 1
  return Math.min(at, slides.length)
}

// The first slide stays first; null when nothing would change.
export function moved(slides: Slide[], from: number, to: number): Slide[] | null {
  const target = clamp(to, 1, slides.length - 1)
  if (from < 1 || from === target) return null
  const order = slides.filter((_, i) => i !== from)
  order.splice(target, 0, slides[from])
  return order
}

export interface SeriesRoute {
  points: GpxPoint[]
  cumKm: Float64Array
  totalKm: number
  // Smoothed, so single noisy points don't show in the profile.
  ele: Float32Array
  hasElevation: boolean
  // The steepest climb worth naming; null on a flat route or without heights.
  hardestClimb: Climb | null
}

const SMOOTH_KM = 0.15

export const seriesRoute = memoOne((points: GpxPoint[] | null, breaks: readonly number[]): SeriesRoute | null => {
  if (!points || points.length < 2) return null
  const cumKm = cumulativeDistanceKm(points, breaks)
  const raw = Float32Array.from(points, (p) => (Number.isFinite(p.ele) ? p.ele : NaN))
  const hasElevation = points.some((p) => Number.isFinite(p.ele) && p.ele !== 0)
  const ele = perLeg(raw, cumKm, breaks, (v, km) => windowMean(v, km, SMOOTH_KM))
  const climbs = hasElevation ? detectClimbs(ele, cumKm, 0, points.length - 1, breaks) : []
  // A climb is as hard as it is steep, but a 200 m ramp isn't the day's hardest.
  const named = climbs.filter((c) => c.lengthKm >= 0.5)
  const hardestClimb = (named.length ? named : climbs).reduce<Climb | null>((best, c) => (!best || c.avgGrade > best.avgGrade ? c : best), null)
  return { points, cumKm, totalKm: cumKm[cumKm.length - 1], ele, hasElevation, hardestClimb }
})

// A photo further than this from the route wasn't taken on it.
const MAX_GPS_KM = 2
// A clock this far outside the recording doesn't belong to it.
export const TIME_SLACK_MS = 15 * 60_000

export type PlaceSource = 'gps' | 'time' | 'manual'

export interface SlidePlace {
  index: number
  source: PlaceSource
}

// The place first, then the time, by the camera's clock set right (clocks).
export function matchGeo(points: GpxPoint[] | null, geo: PhotoGeo | undefined, clocks: CameraClocks = NO_CLOCKS): SlidePlace | null {
  if (!points?.length || !geo) return null
  if (geo.lat !== undefined && geo.lon !== undefined) {
    const at = { lat: geo.lat, lon: geo.lon }
    const index = nearestIndex(points, (p) => kmBetween(p, at), MAX_GPS_KM)
    if (index !== null) return { index, source: 'gps' }
  }
  const time = photoTime(geo, clocks)
  if (time !== undefined) {
    const index = nearestTimeIndex(points, time, TIME_SLACK_MS)
    if (index !== null) return { index, source: 'time' }
  }
  return null
}

// The clock offset is part of the key: once a camera's clock is set, its photos move to their new places.
const matches = new WeakMap<PhotoGeo, { points: GpxPoint[]; offset: number; place: SlidePlace | null }>()

// Matching walks the whole track, so results are kept until the route or the camera's clock changes.
export function photoPlace(points: GpxPoint[], geo: PhotoGeo | undefined, clocks: CameraClocks = NO_CLOCKS): SlidePlace | null {
  if (!geo) return null
  const offset = clockOffset(geo, clocks)
  const cached = matches.get(geo)
  if (cached?.points === points && cached.offset === offset) return cached.place
  const place = matchGeo(points, geo, clocks)
  matches.set(geo, { points, offset, place })
  return place
}

// The photo a data slide has behind it; null when it asks for none or there is none.
export function backgroundPhoto(slide: Pick<Slide, 'background'>, scene: { slides: Slide[]; photos: Map<number, Photo> }): Photo | null {
  if (slide.background?.source !== 'photo') return null
  const from = slide.background.fromSlide
  const owners = from != null && scene.slides[from] ? [scene.slides[from]] : scene.slides
  for (const owner of owners) {
    for (const a of Object.values(owner.slots)) {
      const photo = scene.photos.get(a.photoId)
      if (photo) return photo
    }
  }
  return null
}

export function slidePlace(slide: Slide, photos: Map<number, Photo>, points: GpxPoint[] | null, clocks: CameraClocks = NO_CLOCKS): SlidePlace | null {
  if (!points?.length || !isPhotoSlide(slide)) return null
  if (slide.place != null) return { index: Math.min(slide.place, points.length - 1), source: 'manual' }
  for (const assignment of Object.values(slide.slots)) {
    const place = photoPlace(points, photos.get(assignment.photoId)?.geo, clocks)
    if (place) return place
  }
  return null
}

export function mapDots(slides: Slide[], photos: Map<number, Photo>, points: GpxPoint[] | null, clocks: CameraClocks = NO_CLOCKS): { index: number; n: number }[] {
  const numbers = slideNumbers(slides)
  return slides.flatMap((slide, i) => {
    const n = numbers[i]
    const place = i > 0 && n != null ? slidePlace(slide, photos, points, clocks) : null
    return place && n != null ? [{ index: place.index, n }] : []
  })
}

// White stats made for photos don't read on paper, so the ink falls back.
export const slideLook = (slide: Pick<Slide, 'ownLook'>, project: SlideLook): SlideLook =>
  slide.ownLook ? { ...slide.ownLook, font: slide.ownLook.font ?? project.font } : project

export function projectLook(s: { collage: CollageStyle; titleStyle: TitleStyle; routeStyle: RouteStyle; statsStyle: Pick<StatsStyle, 'color'> }): SlideLook {
  const { collage } = s
  const paper = collage.bgKind === 'color' ? collage.bgColor : collage.bgKind === 'gradient' ? collage.gradient.from : collage.bgKind === 'scenery' ? sceneryGround(collage) : collage.bgKind === 'terrain' ? terrainGround(collage.terrain) : '#ede6d6'
  const ink = contrastRatio(s.statsStyle.color, paper) >= 4.5 ? s.statsStyle.color : toneOf(paper) === 'dark' ? PAPER : INK
  return { paper, ink, accent: s.routeStyle.color, font: s.titleStyle.fontFamily }
}

export function seriesWarnings(slides: Slide[], photos: Map<number, Photo>, points: GpxPoint[] | null, clocks: CameraClocks = NO_CLOCKS, noDays: (slide: Slide) => boolean = () => false): string[] {
  const numbers = slideNumbers(slides)
  return slides.flatMap((slide, i) => {
    const n = numbers[i]
    if (i === 0 || n == null) return []
    if (noDays(slide)) return [i18n.t('series.noDays', { n })]
    // Without a route a hero summary shows the number typed in, and the days are typed in too.
    const typedIn = isDaysSlide(slide) || (slide.kind === 'summary' && slide.summaryStyle === 'hero' && (slide.heroFigure ?? 'custom') === 'custom')
    if (!isPhotoSlide(slide)) return points || typedIn ? [] : [i18n.t(isMountainSlide(slide) ? 'scenery.slideNoRoute' : isMoodSlide(slide) ? 'mood.slideNoRoute' : isTerrainSlide(slide) ? 'terrainModel.slideNoRoute' : slide.kind === 'profile' ? 'series.profileNoRoute' : 'series.summaryNoRoute', { n })]
    const out: string[] = []
    if (Object.keys(slide.slots).length < layoutDef(slide.layoutKey).cells.length) out.push(i18n.t('series.emptySlot', { n }))
    const overlays = overlaysOf(slide)
    if ((overlays.marker || overlays.miniMap !== 'off') && !slidePlace(slide, photos, points, clocks)) out.push(i18n.t('series.overlayNoPlace', { n }))
    return out
  })
}

export interface ApplyChoice {
  miniMap: boolean
  marker: boolean
  crop: boolean
}

// Style exceptions keep their own settings.
export const applyTargets = (slides: Slide[], from: number): number[] =>
  slides.flatMap((slide, i) => (i > 0 && i !== from && isPhotoSlide(slide) && !slide.ownLook ? [i] : []))

export function applyToPhotoSlides(slides: Slide[], from: number, choice: ApplyChoice): Slide[] {
  const source = slides[from]
  const overlays = overlaysOf(source)
  const crop = source.slots[0]?.crop
  const targets = new Set(applyTargets(slides, from))
  return slides.map((slide, i) => {
    if (!targets.has(i)) return slide
    const own = overlaysOf(slide)
    return {
      ...slide,
      overlays: { miniMap: choice.miniMap ? overlays.miniMap : own.miniMap, marker: choice.marker ? overlays.marker : own.marker },
      slots: choice.crop ? Object.fromEntries(Object.entries(slide.slots).map(([k, a]) => [k, { ...a, crop }])) : slide.slots,
    }
  })
}
