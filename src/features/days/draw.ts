import i18n from '../../i18n'
import type { Units } from '../../core/units'
import { drawPattern } from '../../utils/backgroundPattern'
import { drawText, wrapText } from '../../utils/canvasText'
import { PAPER, gradientLine } from '../../utils/color'
import { backgroundPhoto } from '../../utils/series'
import type { DaysPoster, GradientStyle, Photo, Slide, SlideLook, SummarySlide } from '../../types'
import { drawBars, type BarsInput } from './bars'
import { boardColors, drawBoard } from './board'
import { drawBook } from './book'
import { dayRows, pageRows, showsPlaces, shownRows, tripTotals, type TripSource } from './model'
import { readable, rolesOf, rolesOn, withInks, type DayRoles } from './roles'
import { dayFaces } from './type'

type Ctx = CanvasRenderingContext2D

export interface DaysScene {
  w: number
  h: number
  look: SlideLook
  textFont: string
  dataFont: string
  titleUppercase: boolean
  units: Units
  photos: Map<number, Photo>
  // Where a photo behind the slide may come from.
  slides: Slide[]
  // The project's gradient; null when its background is something else.
  gradient: GradientStyle | null
  trip: TripSource
  fontsVersion: number
  mountains: { safeZone: BarsInput['safe'] }
}

type DaysSlide = Pick<SummarySlide, 'days' | 'background' | 'ownLook'>

// The colours follow the slide's background: the style's ground, a colour of its own, or a darkened photo under it all.
export function slideRoles(slide: DaysSlide, scene: Pick<DaysScene, 'look' | 'gradient' | 'photos' | 'slides'>): DayRoles {
  return withInks(groundRoles(slide, scene), slide.days?.inks?.[slide.days.layout ?? 'bars'])
}

function groundRoles(slide: DaysSlide, scene: Pick<DaysScene, 'look' | 'gradient' | 'photos' | 'slides'>): DayRoles {
  const { look } = scene
  const bg = slide.background
  if (bg?.source === 'color') return rolesOn(look, bg.color)
  if (backgroundPhoto(slide, scene)) return rolesOf({ ...look, paper: '#262626', ink: PAPER, preset: undefined })
  return rolesOf(look, slide.ownLook ? null : scene.gradient)
}

export const posterTitle = (poster: DaysPoster, trip: TripSource) => (poster.title ?? trip.title).replace(/\s+/g, ' ').trim()

function drawGround(ctx: Ctx, roles: DayRoles, w: number, h: number) {
  if (roles.from === roles.to) ctx.fillStyle = roles.from
  else {
    const { start, end } = gradientLine(roles.angle, w, h)
    const fill = ctx.createLinearGradient(start.x, start.y, end.x, end.y)
    fill.addColorStop(0, roles.from)
    fill.addColorStop(1, roles.to)
    ctx.fillStyle = fill
  }
  ctx.fillRect(0, 0, w, h)
  drawPattern(ctx, roles.pattern ?? 'none', w, h, w, roles.on)
}

function drawHint(ctx: Ctx, scene: DaysScene, color: string, title: string, hint: string) {
  const { w, h, look } = scene
  const u = Math.min(w, h)
  ctx.font = `700 ${u * 0.06}px "${look.font}"`
  drawText(ctx, title, w / 2, h / 2, color, 'center', 'middle')
  ctx.font = `400 ${u * 0.032}px "${scene.textFont}"`
  wrapText(ctx, hint, w * 0.8).forEach((line, i) => drawText(ctx, line, w / 2, h / 2 + u * (0.07 + i * 0.045), color, 'center', 'middle'))
}

export function barsInput(ctx: Ctx, slide: DaysSlide, scene: DaysScene): BarsInput {
  const poster = slide.days ?? {}
  const { w, h, look, trip } = scene
  const all = dayRows(trip, poster)
  const original = poster.fonts === 'poster'
  const title = posterTitle(poster, trip) || i18n.t('days.untitled')
  return {
    w,
    h,
    safe: scene.mountains.safeZone,
    poster,
    title: poster.layout !== 'stamps' && (original || scene.titleUppercase) ? title.toLocaleUpperCase('pl-PL') : title,
    rows: pageRows(all, poster.page),
    totals: tripTotals(trip, poster),
    units: scene.units,
    roles: slideRoles(slide, scene),
    faces: dayFaces(ctx, { title: look.font, text: scene.textFont, data: scene.dataFont }, original, scene.fontsVersion),
    photos: scene.photos,
    all: shownRows(all),
    preset: slide.ownLook?.preset,
    version: scene.fontsVersion,
  }
}

// A photo behind the slide is already drawn when this is called.
export function drawDays(ctx: Ctx, slide: DaysSlide, scene: DaysScene) {
  // The patterns and the band run past the frame's edges, where the next slides lie.
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, scene.w, scene.h)
  ctx.clip()
  drawLayout(ctx, slide, scene)
  ctx.restore()
}

function drawLayout(ctx: Ctx, slide: DaysSlide, scene: DaysScene) {
  const input = barsInput(ctx, slide, scene)
  const ownGround = !backgroundPhoto(slide, scene)
  if (input.poster.layout === 'board') {
    if (input.rows.length) return drawBoard(ctx, input, ownGround)
    const { ground, text } = boardColors(input.roles)
    input.roles = { ...input.roles, from: ground, to: ground, on: text, pattern: 'none' }
  }
  if (ownGround) drawGround(ctx, input.roles, scene.w, scene.h)
  if (!input.rows.length) {
    const places = showsPlaces(scene.trip, input.poster)
    return drawHint(ctx, scene, readable(input.roles.on, [input.roles.from, input.roles.to]), i18n.t(places ? 'days.placesTitle' : 'days.emptyTitle'), i18n.t(places ? 'days.placesHint' : 'days.emptyHint'))
  }
  if (input.poster.layout === 'stamps') return drawBook(ctx, input, ownGround)
  drawBars(ctx, input)
}
