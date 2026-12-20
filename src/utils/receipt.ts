import type { Box } from './geometry'
import { drawText, fitText } from './canvasText'
import { INK, contrastRatio } from './color'
import { canvasFont } from './fonts'
import { noShadow, shadow } from './wrappers/paint'
import type { ReceiptLine } from '../types'

// The thermal paper of a till receipt; the same colour as the project's print paper.
export const RECEIPT_PAPER = '#fbf8f1'
// The receipt sits a little askew, as if dropped on the table.
const TILT = (-1.5 * Math.PI) / 180
// Most extra lines (receiptLines) a receipt takes under its own numbers.
export const RECEIPT_MAX_LINES = 6
// The default receipt font, whatever the project's look.
export const RECEIPT_MONO = 'JetBrains Mono'

// The receipt's own ink: the look's ink when it reads on the paper, else the default dark ink. The slide's
// background never decides it: a dark photo behind the receipt doesn't make the paper dark.
export function receiptInk(lookInk: string): string {
  return contrastRatio(lookInk, RECEIPT_PAPER) >= 4.5 ? lookInk : INK
}

// Positions in line heights, from the paper's top edge. The title and the total print at double height.
const TITLE_AT = 0.9
const HEAD_AT = 2.75
const META_AT = 3.8
const RULE_AT = 4.85
const ITEMS_AT = 5.3
const TOTAL_GAP = 0.85
const TOTAL_RULE = 1.95
const BARCODE_GAP = 2.6
const BARCODE_H = 1.5
const DIGITS_GAP = 1.75
const THANKS_GAP = 1.45
const BOTTOM_PAD = 2.2
const LINE = 1.7
export const DOUBLE = 1.5

export interface ReceiptLayout {
  fontSize: number
  lineH: number
  // Tops of the lines, in pixels from the paper's top edge.
  title: number
  head: number
  meta: number
  rule: number
  items: number[]
  total: number
  totalRule: number
  barcode: number
  barcodeH: number
  digits: number
  thanks: number
  height: number
  // False when some items were left off: they don't fit even at the smallest size.
  fits: boolean
}

// The font shrinks until the receipt fits the height it is given, down to minFont; at that size the
// items that still don't fit are left off (items holds only the ones laid out), never drawn past the paper.
export function receiptLayout(itemCount: number, maxHeight: number, startFont: number, minFont: number): ReceiptLayout {
  const fixed = ITEMS_AT + TOTAL_GAP + BARCODE_GAP + DIGITS_GAP + THANKS_GAP + BOTTOM_PAD
  const heightAt = (size: number, items: number) => (fixed + items) * size * LINE
  let fontSize = startFont
  while (heightAt(fontSize, itemCount) > maxHeight && fontSize > minFont) fontSize = Math.max(minFont, fontSize * 0.94)
  const room = Math.floor(maxHeight / (fontSize * LINE) - fixed + 1e-9)
  const shown = Math.max(0, Math.min(itemCount, room))
  const lineH = fontSize * LINE
  const at = (k: number) => k * lineH
  const total = at(ITEMS_AT + shown + TOTAL_GAP)
  const barcode = total + at(BARCODE_GAP)
  const digits = barcode + at(DIGITS_GAP)
  return {
    fontSize,
    lineH,
    title: at(TITLE_AT),
    head: at(HEAD_AT),
    meta: at(META_AT),
    rule: at(RULE_AT),
    items: Array.from({ length: shown }, (_, i) => at(ITEMS_AT + i)),
    total,
    totalRule: total + at(TOTAL_RULE),
    barcode,
    barcodeH: at(BARCODE_H),
    digits,
    thanks: digits + at(THANKS_GAP),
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

// Digits for the receipt number and under the barcode; the same name always gives the same ones.
export function seedDigits(seed: string, count: number): string {
  const w = barcodeWidths(`${seed}#`, count * 3)
  return Array.from({ length: count }, (_, i) => (w[i * 3] * 9 + w[i * 3 + 1] * 3 + w[i * 3 + 2]) % 10).join('')
}

export interface ReceiptContent {
  title: string
  // The route or place, the date and the start time.
  head: string
  // The till's line under the heading: a receipt number on the left, the till on the right.
  number: string
  till: string
  rows: ReceiptLine[]
  total: string
  totalLabel: string
  thanks: string
  // Seeds the barcode, its digits and the torn edges.
  seed: string
}

export interface ReceiptStyle {
  family: string
  ink: string
  unit: number
}

// Thermal print is never quite black.
const PRINT_ALPHA = 0.9

// Drawn into the box: the paper is centred in it, tilted, with torn top and bottom edges.
export function drawReceipt(ctx: CanvasRenderingContext2D, content: ReceiptContent, box: Box, style: ReceiptStyle) {
  const { unit: u, ink, family } = style
  const lay = receiptLayout(content.rows.length, box.h, u * 0.034, u * 0.02)
  const pw = box.w
  const ph = Math.min(lay.height, box.h)
  const pad = lay.lineH * 1.05
  const x0 = -pw / 2
  const y0 = -ph / 2
  const size = lay.fontSize
  const font = (s: number, bold = false) => canvasFont(family, s, { bold })

  ctx.save()
  ctx.translate(box.x + pw / 2, box.y + box.h / 2)
  ctx.rotate(TILT)

  // Paper: torn top and bottom edges, uneven teeth that stay the same for the same route.
  const teeth = Math.max(12, Math.round(pw / (lay.lineH * 0.55)))
  const tear = barcodeWidths(`${content.seed}~`, teeth * 2 + 2)
  const tooth = lay.lineH * 0.12
  ctx.beginPath()
  ctx.moveTo(x0, y0 + tooth * 2)
  for (let i = 1; i <= teeth; i++) ctx.lineTo(x0 + (pw * i) / teeth, y0 + (i % 2 ? 0 : tooth * tear[i]))
  for (let i = teeth; i >= 0; i--) ctx.lineTo(x0 + (pw * i) / teeth, y0 + ph - (i % 2 ? 0 : tooth * tear[teeth + 1 + i]))
  ctx.closePath()
  shadow(ctx, u)
  ctx.fillStyle = RECEIPT_PAPER
  ctx.fill()
  noShadow(ctx)
  // The roll's curl: the long edges catch a little less light than the middle.
  const curl = ctx.createLinearGradient(x0, 0, x0 + pw, 0)
  curl.addColorStop(0, 'rgba(60,50,30,0.07)')
  curl.addColorStop(0.18, 'rgba(60,50,30,0)')
  curl.addColorStop(0.82, 'rgba(60,50,30,0)')
  curl.addColorStop(1, 'rgba(60,50,30,0.09)')
  ctx.fillStyle = curl
  ctx.fill()

  ctx.globalAlpha = PRINT_ALPHA
  const inner = pw - pad * 2
  // Every line is fitted to the paper and returns its width. A heading shrinks a little before it is cut with
  // an ellipsis; a row keeps the size of the others and is only cut.
  const line = (y: number, value: string, align: CanvasTextAlign, x: number, opts: { maxW?: number; shrink?: boolean; scale?: number; bold?: boolean } = {}) => {
    const { maxW = inner, shrink = true, scale = 1, bold = false } = opts
    const s = size * scale
    const fits = (text: string) => ctx.measureText(text).width <= maxW
    let fitted = value
    if (shrink) fitted = fitText(ctx, value, Math.max(1, maxW), family, s, { bold })
    else {
      ctx.font = font(s, bold)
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
  const row = (y: number, label: string, value: string, opts: { scale?: number; bold?: boolean; dots?: boolean } = {}) => {
    const { scale = 1, bold = false, dots = true } = opts
    ctx.font = font(size * scale, bold)
    const dot = ctx.measureText('.').width
    const valueW = line(y, value, 'right', x0 + pw - pad, { maxW: inner * 0.5, shrink: false, scale, bold })
    const labelW = line(y, label, 'left', x0 + pad, { maxW: inner - valueW - dot * 3, shrink: false, scale, bold })
    if (!dots) return
    ctx.font = font(size * scale, bold)
    const count = Math.floor((inner - labelW - valueW - dot * 3) / dot)
    if (count > 0) drawText(ctx, '.'.repeat(count), x0 + pad + labelW + dot, y0 + y, ink, 'left', 'top')
  }
  const rule = (y: number, double = false) => {
    ctx.save()
    ctx.setLineDash([u * 0.006, u * 0.004])
    ctx.lineWidth = Math.max(1, u * 0.0022)
    ctx.strokeStyle = ink
    ctx.beginPath()
    for (const dy of double ? [-u * 0.004, u * 0.004] : [0]) {
      ctx.moveTo(x0 + pad, y0 + y + dy)
      ctx.lineTo(x0 + pw - pad, y0 + y + dy)
    }
    ctx.stroke()
    ctx.restore()
  }

  // The shop's name prints wide and bold, as tills print their header.
  ctx.letterSpacing = `${size * 0.45}px`
  line(lay.title, content.title, 'center', size * 0.225, { scale: DOUBLE, bold: true })
  ctx.letterSpacing = '0px'
  line(lay.head, content.head, 'center', 0)
  row(lay.meta, content.number, content.till, { dots: false })
  rule(lay.rule, true)
  lay.items.forEach((y, i) => row(y, `${i + 1} ${content.rows[i].label}`, content.rows[i].value))
  rule(lay.total - lay.lineH * 0.45)
  row(lay.total, content.totalLabel, content.total, { scale: DOUBLE, bold: true, dots: false })
  rule(lay.totalRule, true)

  // Barcode: a decoration that is the same for the same route, with its digits under it.
  const widths = barcodeWidths(content.seed, 48)
  const sum = widths.reduce((a, b) => a + b, 0)
  const bw = inner * 0.86
  let bx = -bw / 2
  ctx.fillStyle = ink
  widths.forEach((w, i) => {
    const wpx = (w / sum) * bw
    if (i % 2 === 0) ctx.fillRect(bx, y0 + lay.barcode, wpx, lay.barcodeH)
    bx += wpx
  })
  ctx.letterSpacing = `${size * 0.3}px`
  line(lay.digits, seedDigits(content.seed, 13), 'center', size * 0.15, { scale: 0.8 })
  ctx.letterSpacing = '0px'
  line(lay.thanks, content.thanks, 'center', 0)
  ctx.restore()
}
