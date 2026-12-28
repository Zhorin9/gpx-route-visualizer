import type Konva from 'konva'
import { mixHex } from '../../utils/color'
import { newCanvas } from '../../utils/image'
import { clothPattern } from './cloth'
import { layStitch } from './stitches'

// How fine the canvas is that a title is counted out on: about this many crosses to the letters' size, but none
// smaller than can be seen, so a long title that had to shrink stays made of crosses.
const PER_SIZE = 16
const MIN_CELL = 3.5
const MAX_CELL = 9
// Each cell is read from this many points across.
const FINE = 4
// How much of a cell a letter has to cover to earn a cross.
const COVER = 0.42

export const cellSize = (fontSize: number) => Math.min(MAX_CELL, Math.max(MIN_CELL, fontSize / PER_SIZE))

// The cells covered enough, column and row in turn.
export function coveredCells(alpha: (x: number, y: number) => number, cols: number, rows: number): number[] {
  const cells: number[] = []
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      let sum = 0
      for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) sum += alpha(col * FINE + i, row * FINE + j)
      if (sum / (FINE * FINE * 255) > COVER) cells.push(col, row)
    }
  return cells
}

export interface CrossedLine {
  text: string
  x: number
  // Of the letters' feet.
  baseline: number
  width: number
}

export interface CrossedText {
  lines: CrossedLine[]
  font: string
  fontSize: number
  letterSpacing: number
  color: string
  // The cloth it is sewn on: a clean piece of it lies under the letters, so they read over a sewn forest.
  cloth: string
  // How far that piece reaches past them, to their size.
  reach: number
}

interface Drawn {
  canvas: HTMLCanvasElement
  x: number
  y: number
  width: number
  height: number
}

function countOut({ lines, font, fontSize, letterSpacing }: CrossedText, line: CrossedLine) {
  const cell = cellSize(fontSize)
  // Room for accents above capitals and tails below.
  const above = Math.ceil((fontSize * 1.25) / cell)
  const below = Math.ceil((fontSize * 0.45) / cell)
  const pad = Math.ceil((fontSize * 0.3) / cell)
  const cols = Math.ceil(line.width / cell) + pad * 2
  const rows = above + below
  const { ctx } = newCanvas(cols * FINE, rows * FINE, { willReadFrequently: true })
  if (!ctx || !lines.length) return { cell, cells: [], left: 0, top: 0 }
  ctx.setTransform(FINE / cell, 0, 0, FINE / cell, pad * FINE, above * FINE)
  ctx.font = font
  // A hairline is thickened until a cross can carry it.
  ctx.lineWidth = cell * 0.3
  ctx.lineJoin = 'round'
  // Each letter starts on a cell of its own, so the same one is always sewn the same.
  let before = ''
  let spaced = 0
  for (const letter of line.text) {
    const width = ctx.measureText(letter).width
    before += letter
    // Konva sets spaced letters one by one, without kerning.
    const x = Math.round((letterSpacing ? spaced : ctx.measureText(before).width - width) / cell) * cell
    ctx.fillText(letter, x, 0)
    ctx.strokeText(letter, x, 0)
    spaced += width + letterSpacing
  }
  const { data } = ctx.getImageData(0, 0, cols * FINE, rows * FINE)
  return { cell, cells: coveredCells((x, y) => data[(y * cols * FINE + x) * 4 + 3], cols, rows), left: line.x - pad * cell, top: line.baseline - above * cell }
}

function sew(text: CrossedText, scale: number): Drawn | null {
  const sewn = text.lines.map((line) => countOut(text, line)).filter((l) => l.cells.length)
  if (!sewn.length) return null
  const { cell } = sewn[0]
  const reach = Math.max(cell * 1.5, text.fontSize * text.reach)
  const margin = reach + cell
  const bounds = sewn.map(({ cells, left, top }) => {
    const across = cells.filter((_, i) => i % 2 === 0)
    return { x0: left + across.reduce((a, b) => Math.min(a, b)) * cell, x1: left + (across.reduce((a, b) => Math.max(a, b)) + 1) * cell, y0: top + cells[1] * cell, y1: top + (cells[cells.length - 1] + 1) * cell }
  })
  const x = Math.min(...bounds.map((b) => b.x0)) - margin
  const y = Math.min(...bounds.map((b) => b.y0)) - margin
  const width = Math.max(...bounds.map((b) => b.x1)) + margin - x
  const height = Math.max(...bounds.map((b) => b.y1)) + margin - y
  const { canvas, ctx } = newCanvas(Math.max(1, Math.ceil(width * scale)), Math.max(1, Math.ceil(height * scale)))
  if (!ctx) return null
  const each = (fn: (cx: number, cy: number, i: number) => void) => {
    for (const { cells, left, top } of sewn) for (let i = 0; i < cells.length; i += 2) fn(left + (cells[i] + 0.5) * cell - x, top + (cells[i + 1] + 0.5) * cell - y, cells[i] * 7 + cells[i + 1] * 13)
  }
  ctx.beginPath()
  each((cx, cy) => {
    ctx.moveTo((cx + reach) * scale, cy * scale)
    ctx.arc(cx * scale, cy * scale, reach * scale, 0, Math.PI * 2)
  })
  ctx.fillStyle = clothPattern(ctx, text.cloth, { a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 })
  ctx.fill()
  const m = { a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 }
  // One shadow under them all: each cross's own would grey the crosses beside it.
  ctx.beginPath()
  each((cx, cy) => ctx.rect((cx - cell * 0.35) * scale, (cy - cell * 0.2) * scale, cell * scale, cell * scale))
  ctx.fillStyle = 'rgba(40,24,8,.42)'
  ctx.fill()
  // Between fine threads the cloth would show through and dull their colour.
  ctx.beginPath()
  each((cx, cy) => ctx.rect((cx - cell / 2) * scale, (cy - cell / 2) * scale, cell * scale, cell * scale))
  ctx.fillStyle = mixHex(text.color, '#000000', 0.26)
  ctx.fill()
  const h = cell * 0.5
  const w = cell * 0.52
  each((cx, cy, i) => layStitch(ctx, m, cx - h, cy + h, cx + h, cy - h, w, text.color, i, false))
  each((cx, cy, i) => layStitch(ctx, m, cx - h, cy - h, cx + h, cy + h, w, text.color, i + 1, false))
  return { canvas, x, y, width: canvas.width / scale, height: canvas.height / scale }
}

const MAX_KEPT = 12
const kept = new Map<string, Drawn | null>()

function sewnOnce(text: CrossedText, scale: number, fonts: number): Drawn | null {
  const key = JSON.stringify([text, scale, fonts])
  const known = kept.get(key)
  if (known !== undefined) return known
  if (kept.size >= MAX_KEPT) kept.delete(kept.keys().next().value!)
  const drawn = sew(text, scale)
  kept.set(key, drawn)
  return drawn
}

// Draws a Konva text in cross stitch where its letters would stand; everything else about it (its box, dragging,
// editing) stays the text's own. `fonts` changes when a font arrives.
export function crossStitched(color: string, cloth: string, halo: number, fonts: number) {
  return (context: Konva.Context, shape: Konva.Shape) => {
    const text = shape as Konva.Text
    if (!text.text()) return
    const fontSize = text.fontSize()
    const lineHeight = text.lineHeight() * fontSize
    const letter = text.measureSize('M')
    const rise = letter.fontBoundingBoxAscent ?? letter.actualBoundingBoxAscent
    const fall = letter.fontBoundingBoxDescent ?? letter.actualBoundingBoxDescent
    const align = text.align()
    const lines = text.textArr.map(({ text: line, width }, i): CrossedLine => {
      const spare = text.width() - width
      return { text: line, width, x: align === 'center' ? spare / 2 : align === 'right' ? spare : 0, baseline: i * lineHeight + lineHeight / 2 + (rise - fall) / 2 }
    })
    const pixels = context.canvas.getPixelRatio() * Math.abs(text.getAbsoluteScale().x)
    const font = `${text.fontStyle()} ${text.fontVariant()} ${fontSize}px "${text.fontFamily()}"`
    const drawn = sewnOnce({ lines, font, fontSize, letterSpacing: text.letterSpacing(), color, cloth, reach: halo * 0.35 }, Math.round(pixels * 1000) / 1000, fonts)
    if (drawn) context._context.drawImage(drawn.canvas, drawn.x, drawn.y, drawn.width, drawn.height)
  }
}
