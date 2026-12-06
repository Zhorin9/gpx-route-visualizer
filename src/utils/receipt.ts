import type { Box } from './geometry'
import { drawText } from './canvasText'
import { canvasFont } from './fonts'
import { noShadow, shadow } from './wrappers/paint'
import type { ReceiptLine } from '../types'

// The thermal paper of a till receipt; the same colour as the project's print paper.
export const RECEIPT_PAPER = '#fbf8f1'
// The receipt sits a little askew, as if dropped on the table.
const TILT = (-2 * Math.PI) / 180
// Most extra lines (receiptLines) a receipt takes under its own numbers.
export const RECEIPT_MAX_LINES = 6
// The default receipt font, whatever the project's look.
export const RECEIPT_MONO = 'JetBrains Mono'

// Positions in line heights, from the paper's top edge.
const TITLE_AT = 0.9
const HEAD_AT = 1.9
const RULE_AT = 2.75
const ITEMS_AT = 3.1
const TOTAL_GAP = 0.7
const BARCODE_GAP = 1.5
const THANKS_GAP = 1.6
const BOTTOM_PAD = 1.4
const LINE = 1.7

export interface ReceiptLayout {
  fontSize: number
  lineH: number
  // Tops of the lines, in pixels from the paper's top edge.
  title: number
  head: number
  rule: number
  items: number[]
  total: number
  barcode: number
  thanks: number
  height: number
  // False when the lines don't fit even at the smallest size.
  fits: boolean
}

// The font shrinks until the receipt fits the height it is given, down to minFont.
export function receiptLayout(itemCount: number, maxHeight: number, startFont: number, minFont: number): ReceiptLayout {
  const heightAt = (size: number) => (ITEMS_AT + itemCount + TOTAL_GAP + BARCODE_GAP + THANKS_GAP + BOTTOM_PAD) * size * LINE
  let fontSize = startFont
  while (heightAt(fontSize) > maxHeight && fontSize > minFont) fontSize = Math.max(minFont, fontSize * 0.94)
  const lineH = fontSize * LINE
  const at = (k: number) => k * lineH
  const total = at(ITEMS_AT + itemCount + TOTAL_GAP)
  return {
    fontSize,
    lineH,
    title: at(TITLE_AT),
    head: at(HEAD_AT),
    rule: at(RULE_AT),
    items: Array.from({ length: itemCount }, (_, i) => at(ITEMS_AT + i)),
    total,
    barcode: total + at(BARCODE_GAP),
    thanks: total + at(BARCODE_GAP + THANKS_GAP),
    height: heightAt(fontSize),
    fits: heightAt(fontSize) <= maxHeight,
  }
}

// Unit widths of the bars and gaps, alternating from a bar. The same name always gives the same code.
export function barcodeWidths(seed: string, count: number): number[] {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0
  const out: number[] = []
  for (let i = 0; i < count; i++) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0
    out.push(1 + ((h >>> 16) % 3))
  }
  return out
}

export interface ReceiptContent {
  title: string
  // The route or place, the date and the start time.
  head: string
  rows: ReceiptLine[]
  total: string
  totalLabel: string
  thanks: string
  // Seeds the barcode.
  seed: string
}

export interface ReceiptStyle {
  family: string
  ink: string
  unit: number
}

// Drawn into the box: the paper is centred in it, tilted, with a zigzag top and bottom edge.
export function drawReceipt(ctx: CanvasRenderingContext2D, content: ReceiptContent, box: Box, style: ReceiptStyle) {
  const { unit: u, ink, family } = style
  const lay = receiptLayout(content.rows.length, box.h, u * 0.034, u * 0.02)
  const pw = box.w
  const ph = Math.min(lay.height, box.h)
  const pad = lay.lineH * 0.9
  const tooth = lay.lineH * 0.22
  const x0 = -pw / 2
  const y0 = -ph / 2
  const size = lay.fontSize
  const font = (s: number) => canvasFont(family, s)

  ctx.save()
  ctx.translate(box.x + pw / 2, box.y + box.h / 2)
  ctx.rotate(TILT)

  // Paper: a sawtooth top and bottom, straight sides.
  const teeth = Math.max(8, Math.round(pw / (lay.lineH * 0.9)))
  ctx.beginPath()
  ctx.moveTo(x0, y0 + tooth)
  for (let i = 1; i <= teeth; i++) ctx.lineTo(x0 + (pw * i) / teeth, y0 + (i % 2 ? 0 : tooth))
  for (let i = teeth; i >= 0; i--) ctx.lineTo(x0 + (pw * i) / teeth, y0 + ph - (i % 2 ? 0 : tooth))
  ctx.closePath()
  shadow(ctx, u)
  ctx.fillStyle = RECEIPT_PAPER
  ctx.fill()
  noShadow(ctx)

  ctx.fillStyle = ink
  const line = (y: number, value: string, align: CanvasTextAlign, x: number) => {
    ctx.font = font(size)
    drawText(ctx, value, x, y0 + y, ink, align, 'top')
  }
  const dashed = (y: number) => {
    ctx.save()
    ctx.globalAlpha = 0.55
    ctx.setLineDash([u * 0.004, u * 0.004])
    ctx.lineWidth = Math.max(1, u * 0.002)
    ctx.strokeStyle = ink
    ctx.beginPath()
    ctx.moveTo(x0 + pad, y0 + y)
    ctx.lineTo(x0 + pw - pad, y0 + y)
    ctx.stroke()
    ctx.restore()
  }

  line(lay.title, content.title, 'center', 0)
  line(lay.head, content.head, 'center', 0)
  dashed(lay.rule)
  content.rows.forEach((row, i) => {
    const y = lay.items[i]
    ctx.font = font(size)
    line(y, row.label, 'left', x0 + pad)
    line(y, row.value, 'right', x0 + pw - pad)
    // Dots fill the space between the label and the value.
    const labelEnd = x0 + pad + ctx.measureText(row.label).width
    const valueStart = x0 + pw - pad - ctx.measureText(row.value).width
    const dot = ctx.measureText('.').width
    const count = Math.floor((valueStart - labelEnd - dot * 3) / dot)
    if (count > 0) line(y, '.'.repeat(count), 'left', labelEnd + dot)
  })
  dashed(lay.total - lay.lineH * 0.35)
  line(lay.total, content.totalLabel, 'left', x0 + pad)
  line(lay.total, content.total, 'right', x0 + pw - pad)

  // Barcode: a decoration that is the same for the same route.
  const widths = barcodeWidths(content.seed, 40)
  const sum = widths.reduce((a, b) => a + b, 0)
  const bw = pw - pad * 2
  let bx = x0 + pad
  widths.forEach((w, i) => {
    const wpx = (w / sum) * bw
    if (i % 2 === 0) ctx.fillRect(bx, y0 + lay.barcode, wpx, lay.lineH * 0.9)
    bx += wpx
  })
  line(lay.thanks, content.thanks, 'center', 0)
  ctx.restore()
}
