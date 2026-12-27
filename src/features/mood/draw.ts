import type { MoodPoint } from '../../core/model/mood'
import { DEFAULT_BACKGROUND, backgroundPhoto, type FigureSource, type SeriesRoute } from '../../utils/series'
import type { Photo, ProfileSlide, Slide, SlideLook } from '../../types'
import { distanceIn, distanceUnit } from '../../core/units'
import i18n from '../../i18n'
import { drawText } from '../../utils/canvasText'
import { PAPER, contrastRatio, mixHex } from '../../utils/color'
import { canvasFont } from '../../utils/fonts'
import { formatNumber } from '../../utils/format'
import { jitter, type Pt } from '../../utils/pen'
import { readable } from '../days/roles'
import type { MountainScene } from '../scenery/slide'
import { NOTE_FONT, NOTE_LEADING, axisTicks, curveOf, heightY, layNotes, moodLayout, noteLean, type MoodLayout, type PlacedNote } from './layout'
import { moodProfile, moodWords, pointsOf } from './model'

type Ctx = CanvasRenderingContext2D

export type MoodScene = FigureSource & {
  w: number
  h: number
  textFont: string
  titleUppercase: boolean
  fontsVersion: number
  look: SlideLook
  slides: Slide[]
  photos: Map<number, Photo>
  mountains: Pick<MountainScene, 'safeZone' | 'seed'>
}

export interface MoodDrawing {
  lay: MoodLayout
  points: MoodPoint[]
  curve: Pt[]
  notes: PlacedNote[]
}

// Finding room for the notes is the slow part, and the slide, its thumbnail and its click areas all ask for the same.
const laid = new WeakMap<MoodPoint[], { key: string; drawing: MoodDrawing }>()

export function moodDrawing(ctx: Ctx, slide: Pick<ProfileSlide, 'mood'>, scene: MoodScene & { route: SeriesRoute }): MoodDrawing {
  const { w, h, look, textFont, mountains, fontsVersion } = scene
  const words = moodWords(slide.mood, scene)
  const title = scene.titleUppercase ? words.title.toUpperCase() : words.title
  const points = pointsOf(slide.mood, scene.route)
  const key = JSON.stringify([w, h, mountains.safeZone?.top, title, words.caption, look.font, textFont, mountains.seed, fontsVersion])
  const known = laid.get(points)
  if (known?.key === key) return known.drawing
  const lay = moodLayout(ctx, { w, h, safeZone: mountains.safeZone }, { title, caption: words.caption }, { head: look.font, text: textFont })
  const curve = curveOf(lay, points)
  const drawing = { lay, points, curve, notes: layNotes(ctx, lay, points, curve, (id) => noteLean(mountains.seed, id)) }
  laid.set(points, { key, drawing })
  return drawing
}

const PHOTO_GROUND = '#1d1c1b'

function path(ctx: Ctx, pts: Pt[]) {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
}

export function drawMood(ctx: Ctx, slide: ProfileSlide, scene: MoodScene & { route: SeriesRoute }, ink: string) {
  const { look, textFont, route, units, mountains } = scene
  const { seed } = mountains
  const { lay, points, curve, notes } = moodDrawing(ctx, slide, scene)
  const { unit, left, right, base } = lay
  const background = slide.background ?? DEFAULT_BACKGROUND
  const photo = !!backgroundPhoto(slide, scene)?.image
  // A photo is any colour, so there the pen brings its own ground with it: whichever the accent stands out on.
  const photoGround = contrastRatio(look.accent, PAPER) >= 3 ? PAPER : PHOTO_GROUND
  const ground = background.source === 'color' ? background.color : photo ? photoGround : look.paper
  const pen = readable(look.accent, ground, 3.2)
  // A pen as dark as the hill would vanish in it.
  const hill = contrastRatio(pen, ink) < 1.7 ? mixHex(ink, ground, 0.5) : ink

  ctx.save()
  ctx.lineCap = ctx.lineJoin = 'round'
  if (photo) {
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = unit * 0.014 * Math.abs(ctx.getTransform().a)
  }
  const words = (text: string, x: number, y: number, family: string, size: number, color = ink, align: CanvasTextAlign = 'left') => {
    ctx.font = canvasFont(family, size)
    drawText(ctx, text, x, y, color, align)
  }
  lay.title.forEach((line) => words(line.text, left, line.y, look.font, line.size))
  lay.caption.forEach((line) => words(line.text, left, line.y, textFont, line.size))

  const axis = unit * 0.024
  ctx.font = canvasFont(textFont, axis)
  const label = (value: number, digits: number) => `${formatNumber(value, digits)} ${distanceUnit(units)}`
  axisTicks(distanceIn(route.totalKm, units), lay, [i18n.t('mood.start'), i18n.t('mood.finish')], label, (text) => ctx.measureText(text).width).forEach((tick) => words(tick.text, tick.x, base + unit * 0.042, textFont, axis, ink, tick.align))
  ctx.save()
  ctx.translate(left * 0.55, (lay.best + lay.worst) / 2)
  ctx.rotate(-Math.PI / 2)
  words(i18n.t('mood.axis'), 0, 0, textFont, unit * 0.021, photo ? ink : pen, 'center')
  ctx.restore()
  ctx.shadowColor = 'transparent'

  const { heights } = moodProfile(route)
  const ridge = heights.map((v, i): Pt => [left + ((right - left) * i) / (heights.length - 1), heightY(lay, v)])
  ctx.save()
  path(ctx, [...ridge, [right, base], [left, base]])
  ctx.closePath()
  ctx.fillStyle = hill
  ctx.fill()
  ctx.clip()
  ctx.strokeStyle = hill === ground ? PHOTO_GROUND : ground
  ctx.globalAlpha = 0.14
  ctx.lineWidth = unit * 0.0028
  const rise = base - lay.peak
  ctx.beginPath()
  for (let x = left - rise; x < right; x += unit * 0.014) {
    ctx.moveTo(x, base)
    ctx.lineTo(x + rise, lay.peak)
  }
  ctx.stroke()
  ctx.globalAlpha = 1
  const line = jitter(curve, seed + 4, unit * 0.0019, unit * 0.0056)
  // Only where the line crosses the hill; over a photo all along.
  if (photo) {
    ctx.restore()
    ctx.save()
  }
  path(ctx, line)
  ctx.strokeStyle = ground
  ctx.lineWidth = unit * (photo ? 0.02 : 0.024)
  ctx.stroke()
  ctx.restore()

  path(ctx, line)
  ctx.strokeStyle = pen
  ctx.lineWidth = unit * 0.011
  ctx.stroke()
  ctx.globalAlpha = 0.5
  ctx.lineWidth = unit * 0.0046
  path(ctx, jitter(curve, seed + 44, unit * 0.0046, unit * 0.0056))
  ctx.stroke()
  ctx.globalAlpha = 1

  for (const p of points) if (p.face) drawFace(ctx, lay.x(p.at), lay.y(p.mood), lay.face, p.mood, seed + p.id, pen, ground)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const note of notes) {
    ctx.save()
    ctx.translate(note.x, note.y)
    ctx.rotate(noteLean(seed, note.id))
    ctx.font = canvasFont(NOTE_FONT, note.size, { bold: true })
    const lineY = (i: number) => (i - (note.lines.length - 1) / 2) * note.size * NOTE_LEADING
    ctx.strokeStyle = ground
    ctx.lineWidth = unit * 0.011
    note.lines.forEach((text, i) => ctx.strokeText(text, 0, lineY(i)))
    ctx.fillStyle = pen
    note.lines.forEach((text, i) => ctx.fillText(text, 0, lineY(i)))
    ctx.restore()
  }
  ctx.restore()
}

function drawFace(ctx: Ctx, x: number, y: number, r: number, mood: number, seed: number, pen: string, ground: string) {
  const k = r / 31
  const smile = mood * 2 - 1
  path(ctx, jitter(Array.from({ length: 30 }, (_, i): Pt => [x + Math.cos(i / 4.6) * r, y + Math.sin(i / 4.6) * r]), seed, 1.6 * k, 4 * k))
  ctx.fillStyle = ground
  ctx.fill()
  ctx.strokeStyle = pen
  ctx.lineWidth = 6 * k
  ctx.stroke()
  ctx.fillStyle = pen
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.arc(x + side * 10 * k, y - 8 * k, 4 * k, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.beginPath()
  ctx.moveTo(x - 14 * k, y + (11 - smile * 4) * k)
  ctx.quadraticCurveTo(x, y + (11 + smile * 13) * k, x + 14 * k, y + (11 - smile * 4) * k)
  ctx.stroke()
}
