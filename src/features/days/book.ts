import i18n from '../../i18n'
import { heightIn, heightUnit } from '../../core/units'
import { drawText, wrapText } from '../../utils/canvasText'
import { channels, contrastRatio, mixHex } from '../../utils/color'
import type { Box } from '../../utils/geometry'
import { seededRandom } from '../../utils/math'
import type { OwnLook, StampShape } from '../../types'
import { kmText, nameText, wholeNumber, type BarsInput } from './bars'
import { splitRows, telling } from './board'
import { dateLine, yearSpan } from './dates'
import { drawInked, inkStamp, seedOfText } from './ink'
import type { DayRow } from './model'
import { groundAt, readable, type DayRoles } from './roles'
import { STAMP_MAX, STAMP_MIN, planStamp, type StampPlan } from './stamps'
import { fitLine, measure, type Face, type FittedLine } from './type'

type Ctx = CanvasRenderingContext2D

const titleFace: Face = (size) => `400 ${size.toFixed(1)}px "Alfa Slab One"`
const yearFace: Face = (size) => `400 ${size.toFixed(1)}px "Special Elite"`
const penFace: Face = (size) => `700 ${size.toFixed(1)}px "Caveat"`
// Handwriting smaller than this can't be read on a phone.
const PEN_MIN = 36

export const STAMPS_LOOK = 'stamps'
export const stampsLook = (font?: string): OwnLook => ({ paper: '#cfe3d5', ink: '#1f4a39', accent: '#1f4fa8', font, preset: STAMPS_LOOK })

export interface BookColors {
  page: string
  frame: string
  waves: string
  pen: string
  inks: string[]
}

function hsl(hex: string): [number, number, number] {
  const [r, g, b] = channels(hex).map((v) => v / 255)
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  const l = max - d / 2
  if (!d) return [0, 0, l]
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l]
}

function fromHsl(h: number, s: number, l: number): string {
  const part = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12
    return Math.round((l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255)
  }
  return `#${[0, 8, 4].map((n) => part(n).toString(16).padStart(2, '0')).join('')}`
}

// An ink of the same strength, some way round the colour wheel.
const turned = (hex: string, by: number) => {
  const [h, s] = hsl(hex)
  return fromHsl(h + by, Math.max(s, 0.5), 0.34)
}

// The pages stay light in every style, or the ink wouldn't look like ink; a dark style colours the cover.
export function bookColors(roles: DayRoles, original = false): BookColors {
  const ground = mixHex(roles.from, roles.to)
  const dark = contrastRatio(ground, '#000000') < 5
  const page = mixHex(dark ? roles.on : ground, '#ffffff', 0.72)
  const ink = (c: string) => readable(c, page, 5)
  const route = roles.accent
  const inks = original
    ? ['#1f4fa8', '#b3202c', '#2a3138', '#6a2c91', '#12755a']
    : [turned(route, 0), turned(route, -32), mixHex(turned(route, 0), '#101018', 0.55), turned(route, 150), turned(route, 38)]
  const { text, stamps } = roles.inks ?? {}
  return { page, frame: roles.on, waves: mixHex(ground, roles.on, 0.22), pen: text ?? ink(mixHex(ground, '#101018', dark ? 0.3 : 0.8)), inks: inks.map((c) => stamps ?? ink(c)) }
}

// What the stamp says until the user types their own.
export function autoStampText(row: DayRow): string {
  const own = row.edit.short?.trim()
  if (own) return own
  const name = row.to.trim() || row.name.trim()
  const text = name.length <= STAMP_MAX ? name : telling(name)
  return text || nameText(row)
}

export const stampWords = (row: DayRow) => row.edit.stampText ?? autoStampText(row)

const WATER = /(^|[\s,–-])(jezior|jez\.|zalew|morz|rzek|staw(y|ie|em|u|ów)?(\s|$)|lake|sea(\s|$)|river|reservoir)/i

export function wantedShape(row: DayRow, i: number, days: DayRow[]): StampShape {
  const tops = days.flatMap((d) => (d.top == null ? [] : [d.top]))
  if (row.top != null && row.top === Math.max(...tops)) return 'triangle'
  if (row.water || WATER.test(`${row.name}, ${row.to}, ${stampWords(row)}`)) return 'oval'
  const walked = days.flatMap((d) => (d.km == null ? [] : [d.km]))
  if (row.km == null || (days.length > 2 && row.km === Math.min(...walked))) return 'rect'
  return i % 2 ? 'hexagon' : 'circle'
}

interface PlacedText extends FittedLine {
  x: number
  y: number
  face: Face
}

export interface BookStamp {
  row: DayRow
  box: Box
  plan: StampPlan
  x: number
  y: number
  scale: number
  angle: number
  seed: number
  // Its place among the five inks.
  ink: number
  figures: PlacedText[]
}

export interface BookLayout {
  title: PlacedText[]
  titleBox: Box
  year: PlacedText | null
  stamps: BookStamp[]
  empty: Box[]
  sum: { box: Box; label: PlacedText; lines: PlacedText[]; closing: PlacedText[] }
}

const date = (row: DayRow, kind: BarsInput['poster']['dateFormat']) => {
  if (!row.date || kind === 'number') return dateLine(row.date, row.n, 'number')
  const day = dateLine(row.date, row.n, 'date')
  return kind === 'weekday' ? `${dateLine(row.date, row.n, 'weekday').split(' ')[0]} ${day}` : `${day} ${row.date.slice(0, 4)}`
}

const GAP = 20
// The tallest and the widest a stamp gets when it leans.
const STAMP_H = 306
const STAMP_W = 384

export function bookLayout(ctx: Ctx, input: BarsInput): BookLayout {
  const { w, h, safe, poster, rows, totals, units } = input
  const wide = w > h * 1.2
  const square = !wide && h < w * 1.1
  const left = Math.max(60, safe?.left ?? 0)
  const right = w - Math.max(60, safe?.right ?? 0)
  const top = safe ? safe.top + 8 : square ? 40 : 58
  const bottom = h - (safe ? safe.bottom + 12 : square ? 40 : 58)
  const headH = square || wide ? 100 : 138

  const yearText = (poster.band ?? yearSpan(rows.flatMap((r) => (r.date ? [r.date] : [])))).trim()
  const yearLine = yearText ? fitLine(ctx, yearText, yearFace, headH * 0.51, 30, (right - left) * 0.32) : null
  const room = right - left - (yearLine ? yearLine.width + 36 : 0)
  const em = (text: string) => Math.max(0.01, measure(ctx, text, titleFace(100)).width / 100)
  const one = Math.min(headH * 0.76, room / em(input.title))
  const two = splitRows(input.title, 2)
  const pair = Math.min(headH * 0.42, ...two.map((t) => room / em(t)))
  const lines = two.length > 1 && pair > one ? two : [input.title]
  const size = lines.length > 1 ? pair : one
  const base = top + headH - 32 - (lines.length > 1 ? 0 : (headH * 0.76 - size) * 0.3)
  const title = lines.map((text, i) => ({ text, size, width: em(text) * size, x: left, y: base - (lines.length - 1 - i) * size * 1.05, face: titleFace }))
  const titleBox = { x: left, y: title[0].y - size * 0.75, w: Math.max(...title.map((t) => t.width)), h: base - title[0].y + size * 0.85 }

  const cells = rows.length > 5 ? 8 : 6
  const cols = wide ? cells / 2 : 2
  const lanes = cells / cols
  const y0 = top + headH
  const cw = (right - left - GAP * (cols - 1)) / cols
  const ch = (bottom - y0 - GAP * (lanes - 1)) / lanes
  const box = (i: number): Box => ({ x: left + (i % cols) * (cw + GAP), y: y0 + Math.floor(i / cols) * (ch + GAP), w: cw, h: ch })

  // In a low cell the figures stand beside the stamp instead of under it.
  const under = ch - 48 >= STAMP_H * 0.86
  const scale = Math.min(1.25, (ch - (under ? 46 : 10)) / STAMP_H, (cw - (under ? 12 : 128)) / STAMP_W)
  const least = STAMP_MIN / Math.min(1, scale)
  const gainShown = !poster.hide?.includes('gain')
  const metres = (m: number) => `${wholeNumber(heightIn(m, units))} ${heightUnit(units)}`
  const days = input.all ?? rows
  const taken: StampShape[] = []
  const stamps = rows.map((row, i): BookStamp => {
    const b = box(i)
    const text = { text: stampWords(row), date: date(row, poster.dateFormat), peak: row.top == null ? '' : wholeNumber(heightIn(row.top, units)) }
    let plan: StampPlan
    if (row.edit.stamp) plan = planStamp(ctx, row.edit.stamp, text, least)
    else {
      const near = [i % cols ? taken[i - 1] : null, taken[i - cols], (i + 1) % cols ? rows[i + 1]?.edit.stamp : null, rows[i + cols]?.edit.stamp]
      const wanted = wantedShape(row, i, days)
      const order: StampShape[] = [wanted, ...(['circle', 'hexagon', 'rect', 'oval'] as const).filter((s) => s !== wanted)]
      const plans = order.map((shape) => ({ shape, plan: planStamp(ctx, shape, text, least) }))
      plan = (plans.find((p) => p.plan.shape === p.shape && !near.includes(p.shape)) ?? plans[0]).plan
    }
    taken.push(plan.shape)
    const seed = seedOfText(row.key)
    const random = seededRandom(seed)
    const angle = ((2.5 + random() * 6.5) * (i % 2 ? 1 : -1) * Math.PI) / 180
    const figures = [row.km == null ? '' : kmText(row.km, units), row.gain == null || !gainShown ? '' : metres(row.gain)].filter(Boolean)
    const shown = under ? [figures.join(', ')].filter(Boolean) : figures
    const placed = shown.map((value, k): PlacedText => {
      const l = fitLine(ctx, value, penFace, under ? 42 : 38, PEN_MIN, under ? cw - 24 : 124)
      return { ...l, x: b.x + b.w - 12 - l.width, y: b.y + b.h - 14 - (shown.length - 1 - k) * 38, face: penFace }
    })
    const free = under ? b.w - STAMP_W * scale : 0
    return {
      row,
      box: b,
      plan,
      x: under ? b.x + b.w / 2 + (random() - 0.5) * Math.min(40, free * 0.4) : b.x + 6 + (STAMP_W * scale) / 2,
      y: b.y + (under ? 4 : 5) + (STAMP_H * scale) / 2 + (plan.shape === 'triangle' ? 12 * scale : 0),
      scale,
      angle,
      seed,
      ink: i % 5,
      figures: placed,
    }
  })

  const last = box(cells - 1)
  const k = Math.min(1.1, ch / 352)
  const inner = last.w - 52
  let y = last.y + 14
  const pen = (text: string, size: number, min = PEN_MIN): PlacedText => {
    const l = fitLine(ctx, text, penFace, Math.max(min, size), min, inner)
    y += l.size * 0.94
    return { ...l, x: last.x + 28, y, face: penFace }
  }
  const label = pen(i18n.t('days.boardTotal'), 58 * k)
  const figures = [totals.km == null ? '' : kmText(totals.km, units), totals.gain == null || !gainShown ? '' : `${wholeNumber(heightIn(totals.gain, units))} ${i18n.t('days.climbed', { unit: heightUnit(units) })}`].filter(Boolean)
  const main = (figures.length ? figures : [i18n.t('days.count', { count: totals.days })]).map((text, i) => pen(text, (i ? 62 : 96) * k))
  const said = poster.closing?.trim() ?? ''
  const closing: PlacedText[] = []
  if (said) {
    const sizes = [44 * k, PEN_MIN].map((s) => Math.max(PEN_MIN, s))
    const left = last.y + last.h - 12 - y
    let rowsOf: string[] = []
    let size = PEN_MIN
    for (size of sizes) {
      ctx.font = penFace(size)
      rowsOf = wrapText(ctx, said, inner)
      if (rowsOf.length * size * 0.94 <= left) break
    }
    const fits = Math.max(1, Math.floor(left / (size * 0.94)))
    if (rowsOf.length > fits) rowsOf = [...rowsOf.slice(0, fits - 1), rowsOf.slice(fits - 1).join(' ')]
    rowsOf.forEach((text) => closing.push(pen(text, size)))
  }
  return {
    title,
    titleBox,
    year: yearLine && { ...yearLine, x: right - yearLine.width, y: base, face: yearFace },
    stamps,
    empty: Array.from({ length: cells - 1 - rows.length }, (_, i) => box(rows.length + i)),
    sum: { box: last, label, lines: main, closing },
  }
}

function put(ctx: Ctx, t: PlacedText, color: string) {
  ctx.font = t.face(t.size)
  drawText(ctx, t.text, t.x, t.y, color)
}

function drawWaves(ctx: Ctx, w: number, h: number, color: string) {
  ctx.save()
  ctx.globalAlpha = 0.55
  ctx.strokeStyle = color
  ctx.lineWidth = 1.2
  ctx.beginPath()
  for (let y = 13, row = 0; y < h + 26; y += 13, row++) {
    ctx.moveTo(-46, y)
    for (let x = -46, up = row % 2 === 0; x < w; x += 23, up = !up) ctx.quadraticCurveTo(x + 11.5, y + (up ? -13 : 13) * 0.5, x + 23, y)
  }
  ctx.stroke()
  ctx.restore()
}

export function drawStampCell(ctx: Ctx, stamp: BookStamp, colors: BookColors, version: number) {
  const { box, plan } = stamp
  drawPage(ctx, box, colors)
  // The canvas's own scale, so an export twice as large gets a stamp as sharp.
  const m = ctx.getTransform()
  const canvas = inkStamp(plan, colors.inks[stamp.ink], stamp.seed, stamp.scale * Math.hypot(m.a, m.b), version)
  drawInked(ctx, canvas, stamp.x, stamp.y, stamp.angle, stamp.scale)
  stamp.figures.forEach((t) => put(ctx, t, colors.pen))
}

function drawPage(ctx: Ctx, box: Box, colors: BookColors) {
  ctx.fillStyle = colors.page
  ctx.fillRect(box.x, box.y, box.w, box.h)
  ctx.strokeStyle = colors.frame
  ctx.lineWidth = 3
  ctx.strokeRect(box.x, box.y, box.w, box.h)
}

export function drawBook(ctx: Ctx, input: BarsInput, ownGround: boolean) {
  const { roles, w, h } = input
  const colors = bookColors(roles, input.preset === STAMPS_LOOK)
  if (ownGround) drawWaves(ctx, w, h, colors.waves)
  const lay = bookLayout(ctx, input)
  const over = (t: PlacedText) => roles.inks?.title ?? readable(roles.on, [groundAt(roles, t.x, t.y, w, h), groundAt(roles, t.x + t.width, t.y, w, h)])
  lay.title.forEach((t) => put(ctx, t, over(t)))
  if (lay.year) put(ctx, lay.year, over(lay.year))
  lay.empty.forEach((box) => drawPage(ctx, box, colors))
  lay.stamps.forEach((s) => drawStampCell(ctx, s, colors, input.version ?? 0))
  drawPage(ctx, lay.sum.box, colors)
  ;[lay.sum.label, ...lay.sum.lines].forEach((t) => put(ctx, t, colors.pen))
  lay.sum.closing.forEach((t) => put(ctx, t, roles.inks?.text ?? colors.inks[1]))
}
