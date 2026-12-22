import i18n, { currentLocale } from '../../i18n'
import { distanceIn, distanceUnit, heightIn, heightUnit } from '../../core/units'
import { drawText } from '../../utils/canvasText'
import { contrastRatio, mixHex, toneOf } from '../../utils/color'
import type { Box } from '../../utils/geometry'
import type { DaysPoster, OwnLook } from '../../types'
import { nameText, type BarsInput } from './bars'
import { dateLabel, tripSpan, yearSpan } from './dates'
import type { DayRow } from './model'
import { readable, type DayRoles } from './roles'
import { fitLine, measure, type Face, type FittedLine } from './type'

type Ctx = CanvasRenderingContext2D

export const BOARD_FONT = 'Barlow Condensed'
const face: Face = (size) => `700 ${size.toFixed(1)}px "${BOARD_FONT}"`
const CAP = 0.7

export const SHORT_TILES = 8
export const SHORT_MAX = 12
const YELLOW = '#ffcf33'

export const boardLook = (font?: string): OwnLook => ({ paper: '#1b1d22', ink: '#f6f3ea', accent: YELLOW, font, preset: 'board' })

export interface BoardColors {
  ground: string
  // The slit across a tile.
  seam: string
  // A tile's upper and lower half.
  high: string
  low: string
  title: string
  // The number of the day and its weekday.
  day: string
  accent: string
  text: string
  muted: string
}

// A board is dark in every style: the style only tints it. On a ground the user picked the tiles stay dark.
export function boardColors(roles: DayRoles): BoardColors {
  const byLight = [roles.from, roles.to, roles.on, roles.deep].sort((a, b) => contrastRatio(a, '#000000') - contrastRatio(b, '#000000'))
  const raw = byLight[0]
  const light = byLight[byLight.length - 1]
  const dark = contrastRatio(raw, '#000000') > 2 ? mixHex(raw, '#000000', 0.45) : raw
  const ground = roles.picked ? roles.from : mixHex(dark, '#000000', 0.45)
  const tile = roles.picked ? mixHex(ground, '#000000', toneOf(ground) === 'light' ? 0.8 : 0.3) : dark
  const high = mixHex(tile, '#ffffff', 0.1)
  const text = readable(mixHex(light, '#ffffff', 0.7), high)
  const own = [roles.deep, roles.accent].find((c) => contrastRatio(c, high) >= 3 && contrastRatio(c, text) > 1.25)
  const accent = readable(own ?? YELLOW, high)
  const picked = roles.inks ?? {}
  return {
    ground,
    seam: roles.picked ? mixHex(tile, '#000000', 0.45) : ground,
    high,
    low: mixHex(tile, '#ffffff', 0.045),
    title: picked.title ?? accent,
    day: picked.dates ?? accent,
    accent: picked.text ?? accent,
    text: picked.text ?? text,
    muted: picked.text ?? readable(mixHex(ground, light, 0.55), ground),
  }
}

const upper = (text: string) => text.replace(/\s+/g, ' ').trim().toLocaleUpperCase(currentLocale())

export const telling = (text: string) => {
  const words = text.trim().split(/[\s,–-]+/).filter(Boolean)
  return words.find((w) => w.length > 3) ?? words[0] ?? ''
}

// Where the day led: its end, or the first telling word of its name.
export function autoShort(row: Pick<DayRow, 'to' | 'name'>): string {
  const to = row.to.trim()
  return to && to.length <= SHORT_TILES ? to : telling(to || row.name)
}

export const shortName = (row: DayRow) => row.edit.short ?? autoShort(row)

// One row up to ten letters; a longer title breaks between words where the rows come out most even.
export const titleRows = (title: string, most = 2) => splitRows(upper(title), most)

export function splitRows(text: string, most: number): string[] {
  const longest = (rows: string[]) => Math.max(...rows.map((r) => r.length))
  const split = (words: string[], rows: number): string[] => {
    const whole = [words.join(' ')]
    if (rows < 2 || words.length < 2 || whole[0].length <= 10) return whole
    return words.slice(1).reduce((best, _, i) => {
      const next = [words.slice(0, i + 1).join(' '), ...split(words.slice(i + 1), rows - 1)]
      return longest(next) < longest(best) ? next : best
    }, whole)
  }
  return split(text.split(' '), most)
}

export interface Tiles {
  x: number
  y: number
  // Of one tile, with the gap after it.
  w: number
  h: number
  chars: string[]
  color: 'title' | 'day' | 'accent' | 'text'
}

interface PlacedText extends FittedLine {
  x: number
  y: number
  color: 'day' | 'accent' | 'text' | 'muted'
}

export interface BoardRow {
  // Null for a blank row, which fills the board of a short trip.
  row: DayRow | null
  box: Box
  tiles: Tiles[]
  texts: PlacedText[]
}

export interface BoardLayout {
  title: Tiles[]
  titleBox: Box
  subtitle: PlacedText | null
  heads: PlacedText[]
  rows: BoardRow[]
  totals: { tiles: Tiles[]; texts: PlacedText[] }
}

const TILE_GAP = 5
const NUM_W = 54
const ROWS = 5
// From this many days on, the names go when the rows get this low.
const CROWDED = 6
const CAPTION_ROW = 130

const left = (text: string, n: number) => Array.from({ length: n }, (_, i) => text[i] ?? ' ')
const right = (text: string, n: number) => [...text.slice(-n).padStart(n)]

export const boardSubtitle = (poster: DaysPoster, rows: DayRow[]) => poster.band ?? autoBoardSubtitle(poster, rows)

export function autoBoardSubtitle(poster: DaysPoster, rows: DayRow[]): string {
  const dates = rows.flatMap((r) => (r.date ? [r.date] : []))
  return poster.dateFormat === 'number' ? yearSpan(dates) : tripSpan(dates)
}

export function boardLayout(ctx: Ctx, input: BarsInput): BoardLayout {
  const { w, h, safe, poster, rows, totals, units } = input
  const wide = w > h * 1.2
  const square = !wide && h < w * 1.1
  const x0 = Math.max(50, safe?.left ?? 0)
  const x1 = w - Math.max(50, safe?.right ?? 0) + TILE_GAP
  const top = safe ? safe.top + 12 : square || wide ? 48 : 64
  const bottom = h - (safe ? safe.bottom + 16 : 36)
  const headW = wide ? (x1 - x0) * 0.43 : x1 - x0
  const tableX = wide ? x0 + headW + 70 : x0
  const tableW = x1 - tableX
  const k = square ? 0.75 : 1

  const lines = titleRows(input.title, wide ? 3 : 2)
  const cols = Math.max(10, ...lines.map((l) => l.length))
  const tw = headW / cols
  const th = Math.min(tw * 1.55, (lines.length > 1 ? 112 : 150) * (square ? 0.8 : 1))
  const title = lines.map((line, i): Tiles => ({ x: x0, y: top + i * (th + 8), w: tw, h: th, chars: left(line, cols), color: 'title' }))
  const titleBox = { x: x0, y: top, w: headW - TILE_GAP, h: lines.length * (th + 8) - 8 }
  const text = (value: string, x: number, y: number, size: number, color: PlacedText['color'], maxW: number, min = 24): PlacedText => ({ ...fitLine(ctx, value, face, size, min, maxW), x, y, color })

  const subY = titleBox.y + titleBox.h + 72 * k
  const sub = [totals.days ? i18n.t('days.count', { count: totals.days }) : '', boardSubtitle(poster, rows).trim()].filter(Boolean).join(' · ')
  const subtitle = sub ? text(sub, x0, subY, 42 * (square ? 0.9 : 1), 'text', headW) : null

  const whole = (value: number | null) => (value == null ? '' : String(Math.round(value)))
  const km = (value: number | null) => whole(value == null ? null : distanceIn(value, units))
  const gain = (value: number | null) => whole(value == null ? null : heightIn(value, units))
  const gainShown = totals.gain != null && !poster.hide?.includes('gain')
  const kmN = totals.km == null ? 0 : Math.max(2, ...rows.map((r) => km(r.km).length))
  const gainN = gainShown ? Math.max(4, gain(totals.gain).length) : 0
  const names = rows.map((r) => upper(shortName(r)).slice(0, SHORT_MAX))
  const dirN = Math.max(SHORT_TILES, ...names.map((n) => n.length))

  // The figures keep their tiles; the names take what is left, on more and narrower ones when they are long.
  const s = tableW / 985
  const nw = NUM_W * s
  const gap = 46 * s
  const columns = [kmN, gainN].filter(Boolean)
  const dirRoom = tableW - 2 * nw - gap - columns.reduce((sum, n) => sum + n * nw + gap, 0)
  const dw = Math.min(nw * 1.3, dirRoom / dirN)
  const dirX = tableX + 2 * nw + gap
  const gainX = x1 - gainN * nw
  const kmEnd = gainN ? gainX - gap : x1
  const kmX = kmEnd - kmN * nw

  const headY = wide ? top + 26 : subY + 86 * k
  const rowsTop = headY + 24 * k
  const slots = Math.max(ROWS, rows.length)
  const tallest = nw * 1.56
  const totalH = wide ? 0 : Math.min(tallest, square ? 72 : tallest)
  const pitch = (bottom - totalH - rowsTop) / slots
  const captions = rows.length < CROWDED || pitch >= CAPTION_ROW
  const caption = Math.min(36, Math.max(26, pitch * 0.2))
  const rowH = Math.min(tallest, pitch - (captions ? caption * 1.45 + 12 : 14))

  const headSize = square ? 28 : 33
  const head = (value: string, x: number, room: number) => text(value, x, headY, headSize, 'muted', room, 20)
  const climbed = i18n.t('days.climbed', { unit: heightUnit(units) })
  const heads = [
    head(i18n.t('days.boardDay'), tableX, 2 * nw + gap - 8),
    head(i18n.t('days.boardTo'), dirX, dirRoom),
    ...(kmN ? [head(distanceUnit(units), kmX, kmN * nw + gap - 8)] : []),
    ...(gainN ? [head(climbed, gainX, gainN * nw)] : []),
  ]

  const made = Array.from({ length: slots }, (_, i): BoardRow => {
    const row = rows[i] ?? null
    const y = rowsTop + i * pitch
    const dated = row?.date && poster.dateFormat !== 'number'
    const day = !row ? '' : dated ? String(Number(row.date!.slice(8, 10))) : String(row.n)
    const texts: PlacedText[] = []
    if (row && captions) {
      const at = y + rowH + caption * 1.2
      if (dated && poster.dateFormat === 'weekday') texts.push(text(dateLabel(row.date, row.n, 'weekday').small, tableX, at, caption, 'day', 2 * nw + gap - 8))
      texts.push(text(nameText(row), dirX, at, caption, 'accent', x1 - TILE_GAP - dirX))
    }
    return {
      row,
      box: { x: tableX, y, w: tableW - TILE_GAP, h: Math.min(pitch, rowH + (captions ? caption * 1.6 : 0)) },
      tiles: [
        { x: tableX, y, w: nw, h: rowH, chars: right(day, 2), color: 'day' },
        { x: dirX, y, w: dw, h: rowH, chars: left(names[i] ?? '', dirN), color: 'text' },
        ...(kmN ? [{ x: kmX, y, w: nw, h: rowH, chars: right(row ? km(row.km) : '', kmN), color: 'text' as const }] : []),
        ...(gainN ? [{ x: gainX, y, w: nw, h: rowH, chars: right(row ? gain(row.gain) : '', gainN), color: 'text' as const }] : []),
      ],
      texts,
    }
  })

  const sumN = kmN && Math.max(3, km(totals.km).length)
  const label = i18n.t('days.boardTotal')
  const sums: BoardLayout['totals'] = { tiles: [], texts: [] }
  if (kmN || gainN) {
    const sum = (x: number, y: number, tw: number, th: number, value: string, n: number) => sums.tiles.push({ x, y, w: tw, h: th, chars: right(value, n), color: 'accent' })
    if (wide) {
      const big = Math.min(nw * 1.35, (headW - gap) / (sumN + gainN))
      const y = bottom - big * 1.56
      const second = x0 + (sumN ? sumN * big + gap : 0)
      if (kmN) sum(x0, y, big, big * 1.56, km(totals.km), sumN)
      if (gainN) sum(second, y, big, big * 1.56, gain(totals.gain), gainN)
      sums.texts.push(text(label, x0, y - 70, 42, 'text', headW))
      if (kmN) sums.texts.push(text(distanceUnit(units), x0, y - 20, headSize, 'muted', sumN * big, 20))
      if (gainN) sums.texts.push(text(climbed, second, y - 20, headSize, 'muted', gainN * big, 20))
    } else {
      const y = bottom - totalH
      if (kmN) sum(kmEnd - sumN * nw, y, nw, totalH, km(totals.km), sumN)
      if (gainN) sum(gainX, y, nw, totalH, gain(totals.gain), gainN)
      sums.texts.push(text(label, x0, y + totalH / 2 + 21 * k * CAP, 42 * k, 'muted', dirX - x0 + dw * 3))
    }
  }
  return { title, titleBox, subtitle, heads, rows: made, totals: sums }
}

function drawTiles(ctx: Ctx, t: Tiles, colors: BoardColors) {
  const w = t.w - TILE_GAP
  const half = t.h / 2
  const r = Math.min(5, w / 6)
  // About the width of a digit fills the tile; wider letters are squeezed, as on a real flap.
  const size = Math.min(t.h * 0.82, w / 0.5)
  t.chars.forEach((char, i) => {
    const x = t.x + i * t.w
    ctx.beginPath()
    ctx.roundRect(x, t.y, w, t.h, r)
    ctx.fillStyle = colors.low
    ctx.fill()
    ctx.beginPath()
    ctx.roundRect(x, t.y, w, half, [r, r, 0, 0])
    ctx.fillStyle = colors.high
    ctx.fill()
    if (char !== ' ') {
      const wide = measure(ctx, char, face(size)).width
      ctx.save()
      ctx.translate(x + w / 2, t.y + half + (size * CAP) / 2)
      ctx.scale(Math.min(1, (w - 2) / wide), 1)
      drawText(ctx, char, 0, 0, colors[t.color], 'center')
      ctx.restore()
    }
    ctx.fillStyle = colors.seam
    ctx.fillRect(x, t.y + half - 1.5, w, 3)
  })
}

function put(ctx: Ctx, t: PlacedText | null, colors: BoardColors) {
  if (!t?.text) return
  ctx.font = face(t.size)
  drawText(ctx, t.text, t.x, t.y, readable(colors[t.color], colors.ground))
}

export function drawBoardRow(ctx: Ctx, { tiles, texts }: Pick<BoardRow, 'tiles' | 'texts'>, colors: BoardColors) {
  tiles.forEach((t) => drawTiles(ctx, t, colors))
  texts.forEach((t) => put(ctx, t, colors))
}

export function drawBoard(ctx: Ctx, input: BarsInput, ground: boolean) {
  const colors = boardColors(input.roles)
  if (ground) {
    ctx.fillStyle = colors.ground
    ctx.fillRect(0, 0, input.w, input.h)
  }
  const lay = boardLayout(ctx, input)
  drawBoardRow(ctx, { tiles: lay.title, texts: [] }, colors)
  put(ctx, lay.subtitle, colors)
  lay.heads.forEach((t) => put(ctx, t, colors))
  lay.rows.forEach((row) => drawBoardRow(ctx, row, colors))
  drawBoardRow(ctx, lay.totals, colors)
}
