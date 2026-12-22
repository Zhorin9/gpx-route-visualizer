import i18n, { currentLocale } from '../../i18n'
import { distanceIn, distanceUnit, formatHeight, heightIn, heightUnit, type Units } from '../../core/units'
import { drawText } from '../../utils/canvasText'
import { formatClock, formatNumber } from '../../utils/format'
import type { Box } from '../../utils/geometry'
import { coverLayout } from '../../utils/image'
import type { DaysPoster, Photo } from '../../types'
import { dateLabel, dateSpan, yearSpan } from './dates'
import type { DayRow, DayTotals, RouteShape } from './model'
import { groundAt, readable, type DayRoles } from './roles'
import { CAP, fitLine, measure, type DayFaces, type Face, type FittedLine } from './type'

type Ctx = CanvasRenderingContext2D

export interface BarsInput {
  w: number
  h: number
  safe: { top: number; bottom: number; left?: number; right?: number } | null
  poster: DaysPoster
  title: string
  rows: DayRow[]
  totals: DayTotals
  units: Units
  roles: DayRoles
  faces: DayFaces
  photos: Map<number, Photo>
  // Every day of the trip, on whichever slide.
  all?: DayRow[]
  // The ready-made set the colours come from.
  preset?: string
  // Rises with each font that finishes loading.
  version?: number
}

interface PlacedText extends FittedLine {
  x: number
  // Alphabetic baseline.
  y: number
  face: Face
}

export interface BarRow {
  row: DayRow
  box: Box
  date: Box
  // The picture's box; its left edge slants from the top corner moved in by `slant`.
  picture: Box | null
  slant: number
  big: PlacedText
  small: PlacedText | null
  name: PlacedText
  figures: PlacedText | null
  places: PlacedText | null
}

export interface BarsLayout {
  note: PlacedText | null
  span: PlacedText | null
  title: PlacedText & { box: Box }
  // How far each outlined copy stands above the last, and how many there are.
  echoStep: number
  echoes: number
  // Before it is turned about its middle.
  band: Box & { angle: number; clip: Box | null }
  year: PlacedText | null
  totals: PlacedText | null
  rows: BarRow[]
}

export const MIN_TEXT = 26
export const MIN_NAME = 36
const PAD = 48
const TILT = (-2.6 * Math.PI) / 180
const DATE_W = 132
const ROW_H = 129
const ROW_GAP = 13
const MAX_ROW = 300
const ECHOES = 4
const ECHO_STEP = 37
const KICK = 27

// Polish leaves 3340 unbroken; at this size "3 340" reads faster.
export const wholeNumber = (value: number) => new Intl.NumberFormat(currentLocale(), { useGrouping: true, maximumFractionDigits: 0 }).format(value)

export function kmText(km: number, units: Units): string {
  const value = distanceIn(km, units)
  const round = value >= 10 || Math.abs(value - Math.round(value)) < 0.05
  return `${round ? wholeNumber(value) : formatNumber(value, 1)} ${distanceUnit(units)}`
}

export const gainText = (m: number, units: Units) => `↑ ${wholeNumber(heightIn(m, units))} ${heightUnit(units)}`

export function figuresText(row: DayRow, units: Units, poster: DaysPoster): string {
  if (row.kind === 'place') return [row.km == null ? '' : kmText(row.km, units), row.ele == null ? '' : formatHeight(row.ele, units)].filter(Boolean).join(' · ')
  return [row.km == null ? '' : kmText(row.km, units), row.gain == null || poster.hide?.includes('gain') ? '' : gainText(row.gain, units)].filter(Boolean).join(' · ')
}

export const placesText = (row: DayRow, poster: DaysPoster) =>
  poster.hide?.includes('places') ? '' : [...new Set([row.from.trim(), row.to.trim()].filter(Boolean))].join(' – ')

export const nameText = (row: DayRow) => row.name.trim() || (row.kind === 'place' ? '' : i18n.t('days.unnamed', { n: row.n }))

export function totalsText(totals: DayTotals, units: Units, poster: DaysPoster): string {
  return [
    totals.days ? i18n.t('days.count', { count: totals.days }) : '',
    totals.km == null ? '' : kmText(totals.km, units),
    totals.gain == null || poster.hide?.includes('gain') ? '' : gainText(totals.gain, units),
  ]
    .filter(Boolean)
    .join(' · ')
}

function rowLayout(ctx: Ctx, row: DayRow, box: Box, input: BarsInput, nameSize = 47 * Math.min(1.5, Math.max(0.8, box.h / ROW_H))): BarRow {
  const { faces, units, poster } = input
  const s = box.h / ROW_H
  const dateW = Math.round(DATE_W * Math.min(1.35, Math.max(0.82, s)))
  const date = { x: box.x, y: box.y, w: dateW, h: box.h }
  const slant = Math.min(110, box.h * 0.45)
  const picW = Math.min(box.w * 0.38, Math.max(270, 336 * s))
  const picture = row.picture == null ? null : { x: box.x + box.w - picW, y: box.y, w: picW, h: box.h }

  const label = row.kind === 'place' ? (row.time != null ? { big: formatClock(row.time), small: '' } : { big: String(row.n), small: '' }) : dateLabel(row.date, row.n, poster.dateFormat)
  const inner = dateW - 18
  const bigLine = fitLine(ctx, label.big, faces.date, Math.min(66 * s, 96), 20, inner)
  const smallLine = label.small ? fitLine(ctx, label.small, faces.strong, Math.min(34, Math.max(MIN_TEXT, 25 * s)), 20, inner) : null
  const cx = box.x + dateW / 2
  const bigCap = bigLine.size * CAP
  const smallCap = smallLine ? smallLine.size * CAP : 0
  const dateGap = smallLine ? bigCap * 0.33 : 0
  const dateTop = box.y + (box.h - bigCap - dateGap - smallCap) / 2

  const x = box.x + dateW + 26
  const room = (picture ? picture.x - 12 : box.x + box.w - 24) - x
  const name = fitLine(ctx, nameText(row), faces.name, nameSize, MIN_NAME, room)
  const size = Math.min(36, Math.max(MIN_TEXT, 27 * s))
  const numbers = figuresText(row, units, poster)
  const places = placesText(row, poster)
  const fits = (value: string) => measure(ctx, value, faces.text(size)).width <= room
  const joined = [numbers, places].filter(Boolean).join(' · ')
  // The figures are never cut; the places leave first, or take their own line where the row is tall.
  const tall = s >= 1.4
  const together = joined && fits(joined)
  const line = (value: string, min: number) => (value ? fitLine(ctx, value, faces.text, size, min, room) : null)
  const figures = together ? line(joined, MIN_TEXT) : line(numbers || (places && !tall ? places : ''), numbers ? 14 : MIN_TEXT)
  const own = !together && tall && places ? line(places, MIN_TEXT) : null

  const nameCap = name.text ? name.size * CAP : 0
  const lineGap = Math.max(17, 19 * Math.min(1.5, s))
  const stack = nameCap + [figures, own].reduce((sum, l) => sum + (l ? lineGap + l.size * CAP : 0), 0)
  let y = box.y + (box.h - stack) / 2 + nameCap
  const placed = (l: FittedLine | null): PlacedText | null => {
    if (!l) return null
    y += lineGap + l.size * CAP
    return { ...l, x, y, face: faces.text }
  }
  const nameAt = { ...name, x, y, face: faces.name }
  return {
    row,
    box,
    date,
    picture,
    slant,
    big: { ...bigLine, x: cx - bigLine.width / 2, y: dateTop + bigCap, face: faces.date },
    small: smallLine && { ...smallLine, x: cx - smallLine.width / 2, y: dateTop + bigCap + dateGap + smallCap, face: faces.strong },
    name: nameAt,
    figures: placed(figures),
    places: placed(own),
  }
}

// The narrowest face whose letters, filling the line, are still no taller than allowed; else the widest at that height.
function fitTitle(ctx: Ctx, text: string, titleFaces: Face[], width: number, maxCap: number) {
  let best: { face: Face; size: number; cap: number; width: number; left: number } | null = null
  for (const face of titleFaces) {
    const m = measure(ctx, text, face(100))
    // By the ink, so the first letter stands on the margin.
    const ink = Math.max(1, m.left + m.right || m.width)
    const cap = Math.max(1, m.ascent)
    const k = Math.min(width / ink, maxCap / cap)
    best = { face, size: k * 100, cap: cap * k, width: ink * k, left: (m.left || 0) * k }
    if (cap * (width / ink) <= maxCap) break
  }
  return best!
}

export function barsLayout(ctx: Ctx, input: BarsInput): BarsLayout {
  const { w, h, safe, poster, rows, totals, units, faces } = input
  const wide = w > h * 1.2
  const square = !wide && h < w * 1.1
  const left = Math.max(PAD, safe?.left ?? 0)
  const right = w - Math.max(PAD, safe?.right ?? 0)
  const top = (safe?.top ?? 0) + (safe ? 12 : 46)
  const bottom = h - (safe?.bottom ?? 0) - (safe ? 16 : 47)
  const colR = wide ? left + (right - left) * 0.44 : right
  const headW = colR - left

  const dates = rows.flatMap((r) => (r.date ? [r.date] : []))
  const note = poster.note?.trim() ?? ''
  const span = poster.dateFormat === 'number' ? '' : dateSpan(dates)
  const kick = note || span
  const kickBase = top + KICK * CAP
  const strong = (value: string, max: number) => fitLine(ctx, value, faces.strong, KICK, 20, max)
  const spanLine = span ? strong(span, headW * 0.5) : null
  const noteLine = note ? strong(note, headW - (spanLine ? spanLine.width + 30 : 0)) : null

  const k = square ? 0.8 : 1
  const bandH = Math.round(112 * k)
  const reach = (wide ? headW + left : w) / 2
  const lean = Math.tan(-TILT) * reach
  // From the title's baseline down to the first row: the band, its edge, its lean and a breath.
  const below = 2 + bandH + 10 + lean * 1.4 + 22 * k
  const headTop = kick ? kickBase + 36 : top
  const count = Math.max(1, rows.length)
  const gap = count > 5 ? 10 : ROW_GAP
  const rowsAt = (rowH: number) => bottom - rowH * count - gap * (count - 1)
  const wanted = square ? 92 : count > 5 ? 106 : 116

  const maxCap = square ? 128 : 230
  // The lowest and the highest the baseline may stand with rows at their smallest and largest.
  const lowest = wide ? bottom - below : rowsAt(wanted) - below
  const highest = wide ? bottom - below - 120 : rowsAt(MAX_ROW) - below
  const text = input.title
  const title = fitTitle(ctx, text, faces.title, headW, Math.max(40, Math.min(maxCap, lowest - headTop)))
  let step = Math.min(ECHO_STEP, title.cap * 0.9)
  let echoes = square ? 0 : Math.max(0, Math.min(ECHOES, Math.floor((lowest - headTop - 27 - title.cap) / step)))
  let baseline = headTop + (square ? 12 : 27) + echoes * step + title.cap
  if (baseline < highest) {
    // Few rows leave room over: the copies spread out before any of it is left empty.
    if (echoes) step = Math.min(title.cap * 0.9, step + (highest - baseline) / echoes)
    baseline = highest
  }
  if (echoes && title.cap < 12) echoes = 0

  // The band's rising end may step on the letters' feet, but only by a share of their height.
  const bandTop = (base: number, cap: number) => base + lean - Math.min(22.5, cap * 0.15)
  const rowsTop = wide ? top : bandTop(baseline, title.cap) - 2 + below
  const area = bottom - rowsTop
  const rowH = Math.min(MAX_ROW, (area - gap * (count - 1)) / count)
  const x0 = wide ? colR + 60 : left
  const rowsY = wide ? rowsTop + Math.max(0, area - rowH * count - gap * (count - 1)) / 2 : rowsTop

  const band = { x: -30, y: bandTop(baseline, title.cap), w: (wide ? colR + 10 : w) + 60, h: bandH, angle: TILT, clip: wide ? { x: 0, y: 0, w: colR + 10, h } : null }
  const mid = band.y + bandH / 2
  const yearText = poster.band ?? yearSpan(dates)
  const yearSize = 84 * k
  const inset = 6
  const yearLine = yearText.trim() ? fitLine(ctx, yearText.trim(), faces.year, yearSize, 34, headW * 0.5) : null
  const sum = totalsText(totals, units, poster)
  const sumX = left + inset + (yearLine ? yearLine.width + 34 * k : 0)
  const sumLine = sum ? fitLine(ctx, sum, faces.strong, 37 * (square ? 0.9 : 1), 20, colR - inset - sumX) : null

  const boxes = rows.map((_, i) => ({ x: x0, y: rowsY + i * (rowH + gap), w: right - x0, h: rowH }))
  const first = rows.map((row, i) => rowLayout(ctx, row, boxes[i], input))
  // One size for every name: the list reads as a list.
  const nameSize = Math.min(...first.map((r) => r.name.size))

  return {
    note: noteLine && { ...noteLine, x: left, y: kickBase, face: faces.strong },
    span: spanLine && { ...spanLine, x: note ? colR - spanLine.width : left, y: kickBase, face: faces.strong },
    title: { text, size: title.size, width: title.width, x: left + title.left, y: baseline, face: title.face, box: { x: left, y: baseline - title.cap, w: title.width, h: title.cap } },
    echoStep: step,
    echoes,
    band,
    year: yearLine && { ...yearLine, x: left + inset, y: mid + (yearLine.size * CAP) / 2, face: faces.year },
    totals: sumLine && { ...sumLine, x: sumX, y: mid + (sumLine.size * CAP) / 2, face: faces.strong },
    rows: rows.map((row, i) => rowLayout(ctx, row, boxes[i], input, nameSize)),
  }
}

export function picturePath(ctx: Pick<Ctx, 'beginPath' | 'moveTo' | 'lineTo' | 'closePath'>, { picture: p, slant }: { picture: Box; slant: number }) {
  ctx.beginPath()
  ctx.moveTo(p.x + slant, p.y)
  ctx.lineTo(p.x + p.w, p.y)
  ctx.lineTo(p.x + p.w, p.y + p.h)
  ctx.lineTo(p.x, p.y + p.h)
  ctx.closePath()
}

function put(ctx: Ctx, t: PlacedText | null, color: string) {
  if (!t || !t.text) return
  ctx.font = t.face(t.size)
  drawText(ctx, t.text, t.x, t.y, color)
}

function drawProfile(ctx: Ctx, heights: number[], span: number, box: Box, color: string) {
  const reach = box.h * 0.84
  const y = (v: number) => box.y + box.h - box.h * 0.08 - (v / span) * (reach - box.h * 0.08)
  ctx.beginPath()
  ctx.moveTo(box.x, box.y + box.h)
  heights.forEach((v, i) => ctx.lineTo(box.x + (box.w * i) / (heights.length - 1), y(v)))
  ctx.lineTo(box.x + box.w, box.y + box.h)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

export function drawShape(ctx: Ctx, shape: RouteShape, box: Box, line: string, end: string, width: number) {
  const k = Math.min(box.w / (shape.w || 1e-6), box.h / (shape.h || 1e-6))
  const x0 = box.x + (box.w - shape.w * k) / 2
  const y0 = box.y + (box.h - shape.h * k) / 2
  const at = (i: number) => [x0 + shape.xy[i] * k, y0 + shape.xy[i + 1] * k] as const
  ctx.beginPath()
  for (let i = 0; i < shape.xy.length; i += 2) ctx.lineTo(...at(i))
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.lineWidth = width
  ctx.strokeStyle = line
  ctx.stroke()
  const dot = (i: number, fill: string, ring: boolean) => {
    ctx.beginPath()
    ctx.arc(...at(i), width * 1.2, 0, Math.PI * 2)
    ctx.fillStyle = fill
    ctx.fill()
    if (!ring) return
    ctx.lineWidth = width * 0.7
    ctx.stroke()
  }
  dot(0, line, false)
  dot(shape.xy.length - 2, end, true)
}

function drawPicture(ctx: Ctx, bar: BarRow, { roles, photos }: BarsInput) {
  const p = bar.picture
  if (!p) return
  ctx.save()
  picturePath(ctx, { picture: p, slant: bar.slant })
  ctx.clip()
  const photo = typeof bar.row.picture === 'number' ? photos.get(bar.row.picture) : undefined
  if (photo) {
    const crop = bar.row.edit.crop
    const c = coverLayout(photo.image.width, photo.image.height, p.w, p.h, crop?.zoom ?? 1, (crop?.offsetX ?? 0) * p.w, (crop?.offsetY ?? 0) * p.h)
    ctx.drawImage(photo.image, p.x + c.x, p.y + c.y, c.width, c.height)
  } else {
    ctx.fillStyle = roles.accent
    ctx.fillRect(p.x, p.y, p.w, p.h)
    const pad = Math.max(20, p.h * 0.2)
    if (bar.row.shape) drawShape(ctx, bar.row.shape, { x: p.x + bar.slant + pad * 0.6, y: p.y + pad, w: p.w - bar.slant - pad * 1.6, h: p.h - pad * 2 }, readable(roles.paper, roles.accent, 3), roles.deep, Math.max(6, p.h * 0.055))
  }
  ctx.restore()
}

export function drawBars(ctx: Ctx, input: BarsInput) {
  const { w, h, roles } = input
  const lay = barsLayout(ctx, input)
  const ground = (x: number, y: number) => groundAt(roles, x, y, w, h)
  const over = (t: { x: number; y: number; width: number }, min?: number) => roles.inks?.title ?? readable(roles.on, [ground(t.x, t.y), ground(t.x + t.width, t.y)], min)
  if (lay.note) put(ctx, lay.note, over(lay.note))
  if (lay.span) put(ctx, lay.span, over(lay.span))

  ctx.save()
  ctx.font = lay.title.face(lay.title.size)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.lineWidth = 2
  ctx.lineJoin = 'round'
  ctx.strokeStyle = roles.echo
  for (let i = lay.echoes; i > 0; i--) ctx.strokeText(lay.title.text, lay.title.x, lay.title.y - i * lay.echoStep)
  put(ctx, lay.title, over(lay.title))
  ctx.restore()

  const { band } = lay
  ctx.save()
  if (band.clip) {
    ctx.beginPath()
    ctx.rect(band.clip.x, band.clip.y, band.clip.w, band.clip.h)
    ctx.clip()
  }
  const cx = band.x + band.w / 2
  const cy = band.y + band.h / 2
  ctx.translate(cx, cy)
  ctx.rotate(band.angle)
  ctx.translate(-cx, -cy)
  ctx.fillStyle = roles.deep
  ctx.fillRect(band.x, band.y + band.h - 1, band.w, 11)
  ctx.fillStyle = roles.paper
  ctx.fillRect(band.x, band.y, band.w, band.h)
  put(ctx, lay.year, roles.inks?.text ?? readable(roles.accent, roles.paper))
  put(ctx, lay.totals, roles.ink)
  ctx.restore()

  const span = Math.max(1, ...lay.rows.flatMap((r) => r.row.profile ?? []))
  for (const bar of lay.rows) drawRow(ctx, bar, input, span)
}

export function drawRow(ctx: Ctx, bar: BarRow, input: BarsInput, span: number) {
  const { roles, poster } = input
  const { box, date } = bar
  ctx.fillStyle = roles.paper
  ctx.fillRect(box.x, box.y, box.w, box.h)
  if (bar.row.profile && !poster.hide?.includes('profile')) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(box.x, box.y, box.w, box.h)
    ctx.clip()
    drawProfile(ctx, bar.row.profile, span, { x: box.x + date.w, y: box.y, w: box.w - date.w, h: box.h }, roles.profile)
    ctx.restore()
  }
  ctx.fillStyle = roles.deep
  ctx.fillRect(date.x, date.y, date.w, date.h)
  put(ctx, bar.big, roles.onDeep)
  put(ctx, bar.small, roles.onDeep)
  put(ctx, bar.name, roles.ink)
  put(ctx, bar.figures, roles.ink)
  put(ctx, bar.places, roles.ink)
  drawPicture(ctx, bar, input)
}
