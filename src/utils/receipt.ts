import type { Box } from './geometry'
import { drawText, fitText } from './canvasText'
import { INK, contrastRatio } from './color'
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

// The receipt's own ink: the look's ink when it reads on the paper, else the default dark ink. The slide's
// background never decides it: a dark photo behind the receipt doesn't make the paper dark.
export function receiptInk(lookInk: string): string {
  return contrastRatio(lookInk, RECEIPT_PAPER) >= 4.5 ? lookInk : INK
}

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
  // False when some items were left off: they don't fit even at the smallest size.
  fits: boolean
}

// The font shrinks until the receipt fits the height it is given, down to minFont; at that size the
// items that still don't fit are left off (items holds only the ones laid out), never drawn past the paper.
export function receiptLayout(itemCount: number, maxHeight: number, startFont: number, minFont: number): ReceiptLayout {
  const fixed = ITEMS_AT + TOTAL_GAP + BARCODE_GAP + THANKS_GAP + BOTTOM_PAD
  const heightAt = (size: number, items: number) => (fixed + items) * size * LINE
  let fontSize = startFont
  while (heightAt(fontSize, itemCount) > maxHeight && fontSize > minFont) fontSize = Math.max(minFont, fontSize * 0.94)
  const room = Math.floor(maxHeight / (fontSize * LINE) - fixed + 1e-9)
  const shown = Math.max(0, Math.min(itemCount, room))
  const lineH = fontSize * LINE
  const at = (k: number) => k * lineH
  const total = at(ITEMS_AT + shown + TOTAL_GAP)
  return {
    fontSize,
    lineH,
    title: at(TITLE_AT),
    head: at(HEAD_AT),
    rule: at(RULE_AT),
    items: Array.from({ length: shown }, (_, i) => at(ITEMS_AT + i)),
    total,
    barcode: total + at(BARCODE_GAP),
    thanks: total + at(BARCODE_GAP + THANKS_GAP),
    height: heightAt(fontSize, shown),
    fits: shown === itemCount,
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

  const inner = pw - pad * 2
  // Every line is fitted to the paper and returns its width. A heading shrinks a little before it is cut with
  // an ellipsis; a row keeps the size of the others and is only cut.
  const line = (y: number, value: string, align: CanvasTextAlign, x: number, maxW = inner, shrink = true) => {
    const fits = (text: string) => ctx.measureText(text).width <= maxW
    let fitted = value
    if (shrink) fitted = fitText(ctx, value, Math.max(1, maxW), family, size)
    else {
      ctx.font = font(size)
      if (!fits(value)) {
        let cut = value
        while (cut.length > 1 && !fits(`${cut}…`)) cut = cut.slice(0, -1)
        fitted = `${cut.trimEnd()}…`
      }
    }
    drawText(ctx, fitted, x, y0 + y, ink, align, 'top')
    return ctx.measureText(fitted).width
  }
  // The value keeps its room first, the label takes the rest; dots fill what is left between them.
  const row = (y: number, label: string, value: string) => {
    ctx.font = font(size)
    const dot = ctx.measureText('.').width
    const valueW = line(y, value, 'right', x0 + pw - pad, inner * 0.5, false)
    const labelW = line(y, label, 'left', x0 + pad, inner - valueW - dot * 3, false)
    ctx.font = font(size)
    const count = Math.floor((inner - labelW - valueW - dot * 3) / dot)
    if (count > 0) drawText(ctx, '.'.repeat(count), x0 + pad + labelW + dot, y0 + y, ink, 'left', 'top')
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
  lay.items.forEach((y, i) => row(y, content.rows[i].label, content.rows[i].value))
  dashed(lay.total - lay.lineH * 0.35)
  row(lay.total, content.totalLabel, content.total)

  // Barcode: a decoration that is the same for the same route.
  const widths = barcodeWidths(content.seed, 40)
  const sum = widths.reduce((a, b) => a + b, 0)
  const bw = pw - pad * 2
  let bx = x0 + pad
  widths.forEach((w, i) => {
    const wpx = (w / sum) * bw
    ctx.fillStyle = ink
    if (i % 2 === 0) ctx.fillRect(bx, y0 + lay.barcode, wpx, lay.lineH * 0.9)
    bx += wpx
  })
  line(lay.thanks, content.thanks, 'center', 0)
  ctx.restore()
}
