import { drawText, wrapText } from './canvasText'
import { canvasFont } from './fonts'
import { DEFAULT_FIGURES, FIGURE_LABELS, SUMMARY_FIGURES, figureParts, type FigureParts, type FigureSource } from './series'
import type { HeroAlign, SummaryFigure, SummarySlide } from '../types'
import i18n from '../i18n'

// The number takes this much of the width, and its digits at most this much of the free height.
const NUMBER_WIDTH = 0.8
const NUMBER_HEIGHT = 0.45
// The unit's size against the number's.
const UNIT_SCALE = 0.3
// Sizes in fractions of the shorter side.
const LABEL_SIZE = 0.03
const CAPTION_SIZE = 0.046
const MIN_NUMBER = 0.06
// The label's tracking, in ems.
const TRACKING = 0.16

export interface Ink {
  width: number
  ascent: number
  descent: number
}

export type Measure = (text: string, font: string) => Ink

export interface HeroFonts {
  number: (size: number) => string
  unit: (size: number) => string
  label: (size: number) => string
  caption: (size: number) => string
}

export interface HeroInput {
  w: number
  // The free band between the safe zones (and above the question, when there is one).
  top: number
  bottom: number
  pad: number
  unit: number
  align: HeroAlign
  label: string
  parts: FigureParts
  captionLines: string[]
}

export interface HeroText {
  x: number
  // Alphabetic baseline.
  y: number
  size: number
}

export interface HeroLayout {
  align: CanvasTextAlign
  label: (HeroText & { tracking: number }) | null
  number: HeroText
  unit: HeroText | null
  caption: (HeroText & { lineH: number }) | null
  // The ink's own top and bottom, for checks.
  inkTop: number
  inkBottom: number
}

const REF = 100

// The number is sized from its measured ink, not the font size: a lone "7" would otherwise run into the caption.
export function heroLayout(input: HeroInput, fonts: HeroFonts, measure: Measure): HeroLayout {
  const { w, top, bottom, pad, unit: u, align, parts, captionLines } = input
  const inner = w - pad * 2
  const free = Math.max(1, bottom - top)

  let labelSize = u * LABEL_SIZE
  const label = input.label.trim()
  let labelInk: Ink | null = null
  if (label) {
    const at = measure(label, fonts.label(labelSize))
    const width = at.width + labelSize * TRACKING * label.length
    if (width > inner) labelSize *= inner / width
    labelInk = measure(label, fonts.label(labelSize))
  }
  const labelGap = labelInk ? u * 0.04 : 0
  const labelH = labelInk ? labelInk.ascent : 0

  const captionSize = u * CAPTION_SIZE
  const captionLineH = captionSize * 1.3
  const captionInk = captionLines.length ? measure(captionLines[0], fonts.caption(captionSize)) : null
  const captionGap = captionInk ? u * 0.06 : 0
  const captionH = captionInk ? captionInk.ascent + (captionLines.length - 1) * captionLineH + captionSize * 0.25 : 0

  const num = measure(parts.value, fonts.number(REF))
  const unitInk = parts.unit ? measure(parts.unit, fonts.unit(REF * UNIT_SCALE)) : null
  const unitGap = unitInk ? 0.08 : 0
  const perSize = (num.width + (unitInk?.width ?? 0)) / REF + unitGap
  const inkH = (num.ascent + num.descent) / REF
  const room = free - labelH - labelGap - captionGap - captionH
  const size = Math.max(
    u * MIN_NUMBER,
    Math.min((inner * NUMBER_WIDTH * REF) / Math.max(1, num.width), inner / perSize, (free * NUMBER_HEIGHT * REF) / Math.max(1, num.ascent), room / inkH),
  )
  const k = size / REF
  const ascent = num.ascent * k
  const descent = num.descent * k
  const groupW = num.width * k + (unitInk ? unitInk.width * k + unitGap * size : 0)

  const stack = labelH + labelGap + ascent + descent + captionGap + captionH
  const inkTop = top + Math.max(0, (free - stack) / 2)
  const baseline = inkTop + labelH + labelGap + ascent
  const centered = align === 'center'
  const textX = centered ? w / 2 : pad
  const numberX = centered ? (w - groupW) / 2 : pad
  const captionTop = baseline + descent + captionGap

  return {
    align: centered ? 'center' : 'left',
    label: labelInk ? { x: textX, y: inkTop + labelH, size: labelSize, tracking: labelSize * TRACKING } : null,
    number: { x: numberX, y: baseline, size },
    unit: unitInk ? { x: numberX + num.width * k + unitGap * size, y: baseline, size: size * UNIT_SCALE } : null,
    caption: captionInk ? { x: textX, y: captionTop + captionInk.ascent, size: captionSize, lineH: captionLineH } : null,
    inkTop,
    inkBottom: captionInk ? captionTop + captionH : baseline + descent,
  }
}

// A figure from the route, or the number typed in; without a route it is the typed one.
// A number typed in stays when a route comes later, unless a figure was picked.
export function heroFigure(slide: SummarySlide, hasRoute: boolean): SummaryFigure | 'custom' {
  if (slide.heroFigure) return slide.heroFigure
  if (slide.heroValue?.trim()) return 'custom'
  return hasRoute ? (slide.figures?.[0] ?? DEFAULT_FIGURES[0]) : 'custom'
}

// What the panel offers: every figure with a route; without one the typed number, and the figure in use so
// a slide whose route is gone still shows it and can be switched.
export function heroChoices(slide: SummarySlide, hasRoute: boolean): (SummaryFigure | 'custom')[] {
  if (hasRoute) return [...SUMMARY_FIGURES, 'custom']
  const figure = heroFigure(slide, false)
  return figure === 'custom' ? ['custom'] : [figure, 'custom']
}

export function heroContent(slide: SummarySlide, source: FigureSource): { label: string; parts: FigureParts } {
  const figure = heroFigure(slide, !!source.route)
  const own = slide.heroLabel?.trim()
  if (figure === 'custom') return { label: own ?? '', parts: { value: slide.heroValue?.trim() || '—', unit: slide.heroUnit?.trim() ?? '' } }
  const parts = figureParts(figure, source)
  // The gain's plus sign is noise at this size: the label already says it is a climb.
  return { label: own || i18n.t(FIGURE_LABELS[figure]), parts: { ...parts, value: parts.value.replace(/^\+/, '') } }
}

export interface HeroStyle {
  headFont: string
  textFont: string
  ink: string
  unit: number
  pad: number
}

export function drawHero(ctx: CanvasRenderingContext2D, slide: SummarySlide, source: FigureSource, frame: { w: number; top: number; bottom: number }, style: HeroStyle) {
  const { headFont, textFont, ink, unit: u, pad } = style
  const fonts: HeroFonts = {
    number: (s) => canvasFont(headFont, s, { bold: true }),
    unit: (s) => canvasFont(textFont, s),
    label: (s) => canvasFont(textFont, s, { bold: true }),
    caption: (s) => canvasFont(textFont, s),
  }
  const measure: Measure = (value, font) => {
    ctx.font = font
    ctx.textBaseline = 'alphabetic'
    const m = ctx.measureText(value)
    return { width: m.width, ascent: m.actualBoundingBoxAscent, descent: m.actualBoundingBoxDescent }
  }
  const { label, parts } = heroContent(slide, source)
  const caption = slide.heroCaption?.trim()
  ctx.font = fonts.caption(u * CAPTION_SIZE)
  const captionLines = caption ? wrapText(ctx, caption, frame.w - pad * 2) : []
  const lay = heroLayout({ ...frame, pad, unit: u, align: slide.heroAlign ?? 'center', label: label.toUpperCase(), parts, captionLines }, fonts, measure)

  ctx.save()
  if (lay.label) {
    ctx.font = fonts.label(lay.label.size)
    // Tracking also trails the last letter; centred text is moved back by half of it.
    ctx.letterSpacing = `${lay.label.tracking}px`
    const x = lay.align === 'center' ? lay.label.x + lay.label.tracking / 2 : lay.label.x
    drawText(ctx, label.toUpperCase(), x, lay.label.y, ink, lay.align)
    ctx.letterSpacing = '0px'
  }
  ctx.font = fonts.number(lay.number.size)
  drawText(ctx, parts.value, lay.number.x, lay.number.y, ink, 'left')
  if (lay.unit) {
    ctx.font = fonts.unit(lay.unit.size)
    drawText(ctx, parts.unit, lay.unit.x, lay.unit.y, ink, 'left')
  }
  if (lay.caption) {
    const { x, y, size, lineH } = lay.caption
    ctx.font = fonts.caption(size)
    captionLines.forEach((line, i) => drawText(ctx, line, x, y + i * lineH, ink, lay.align))
  }
  ctx.restore()
}
