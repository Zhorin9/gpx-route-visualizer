import type { Box } from '../utils/geometry'
import { INK, PAPER, toneOf } from '../utils/color'
import { formatNumber } from '../utils/format'
import { canvasFont } from '../utils/fonts'
import { drawText, wrapText } from '../utils/canvasText'
import { fitMercator, projectWithFit } from '../utils/gpx'
import { coverLayout } from '../utils/image'
import { percentile } from '../core/data/smoothing'
import { distanceIn, distanceUnit, formatDistance, formatGain, formatHeight, type Units } from '../core/units'
import { DEFAULT_BACKGROUND, DEFAULT_FIGURES, backgroundPhoto, FIGURE_LABELS, figureValue, figuresFromStats, isDaysSlide, isMoodSlide, isMountainSlide, type SeriesRoute } from '../utils/series'
import { drawMountainSlide, type MountainScene } from '../features/scenery/slide'
import { drawMood } from '../features/mood/draw'
import { drawHero, heroFigure } from '../utils/heroFigure'
import { drawDays, type DaysScene } from '../features/days/draw'
import { RECEIPT_MAX_LINES, RECEIPT_MONO, drawReceipt, receiptInk, seedDigits, type ReceiptContent } from '../utils/receipt'
import type { FigureSize, Photo, Slide, SlideLook, StatKey, DataSlide, PhotoSlide, ProfileSlide, SummarySlide } from '../types'
import i18n from '../i18n'

// Instagram's own interface covers about this much of the top and bottom of a post.
const SAFE_BAND = 0.08

// Sizes in frame pixels; the caller scales the context.
export interface SlideScene extends Pick<DaysScene, 'dataFont' | 'titleUppercase' | 'gradient' | 'trip' | 'fontsVersion'> {
  w: number
  h: number
  look: SlideLook
  // The project's body-text font; the look's own font is the heading one.
  textFont: string
  route: SeriesRoute | null
  units: Units
  movingMs: number | null
  durationMs: number | null
  gainM: number | null
  days: number
  // The stats header's visible keys, in its order.
  statKeys: StatKey[]
  // The receipt's heading: route or place, then the date and start time.
  receiptHead: string
  slides: Slide[]
  photos: Map<number, Photo>
  mountains: MountainScene
}


const font = (family: string, size: number, bold = false) => canvasFont(family, size, { bold })

// Sized off the shorter side, so a landscape frame doesn't get giant type.
const unit = (scene: Pick<SlideScene, 'w' | 'h'>) => Math.min(scene.w, scene.h)

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, f: string, color: string, align?: CanvasTextAlign, baseline?: CanvasTextBaseline) {
  ctx.font = f
  drawText(ctx, value, x, y, color, align, baseline)
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, r: Box) {
  const c = coverLayout(img.width, img.height, r.w, r.h, 1, 0, 0)
  ctx.drawImage(img, r.x + c.x, r.y + c.y, c.width, c.height)
}

function drawBackgroundAndPickInk(ctx: CanvasRenderingContext2D, slide: Slide, scene: SlideScene): string {
  const { look } = scene
  const bg = slide.background ?? DEFAULT_BACKGROUND
  if (bg.source === 'color') {
    ctx.fillStyle = bg.color
    ctx.fillRect(0, 0, scene.w, scene.h)
    return toneOf(bg.color) === 'dark' ? PAPER : INK
  }
  const img = backgroundPhoto(slide, scene)?.image
  if (!img) {
    ctx.fillStyle = look.paper
    ctx.fillRect(0, 0, scene.w, scene.h)
    return look.ink
  }
  const blur = (bg.blur / 100) * unit(scene) * 0.04
  ctx.save()
  // Drawn larger so the blur doesn't fade the edges; the filter works in canvas pixels, not frame pixels.
  if (blur > 0) ctx.filter = `blur(${blur * Math.abs(ctx.getTransform().a)}px)`
  drawCover(ctx, img, { x: -blur * 2, y: -blur * 2, w: scene.w + blur * 4, h: scene.h + blur * 4 })
  ctx.restore()
  ctx.fillStyle = `rgba(0,0,0,${bg.dim / 100})`
  ctx.fillRect(0, 0, scene.w, scene.h)
  return PAPER
}

function noRoute(ctx: CanvasRenderingContext2D, scene: SlideScene, ink: string) {
  const u = unit(scene)
  text(ctx, i18n.t('drawSlide.noRoute'), scene.w / 2, scene.h / 2, font(scene.look.font, u * 0.06), ink, 'center', 'middle')
  text(ctx, i18n.t('drawSlide.addGpx'), scene.w / 2, scene.h / 2 + u * 0.06, font(scene.look.font, u * 0.03), ink, 'center', 'middle')
}

function drawProfile(ctx: CanvasRenderingContext2D, slide: ProfileSlide, scene: SlideScene, ink: string, accent: string) {
  const { w, h, look } = scene
  const u = unit(scene)
  const pad = u * 0.08
  const route = scene.route
  if (!route) return noRoute(ctx, scene, ink)
  text(ctx, i18n.t('drawSlide.profile'), pad, h * SAFE_BAND + pad * 0.4, font(look.font, u * 0.06), ink, 'left', 'top')
  if (!route.hasElevation) {
    text(ctx, 'Trasa nie ma wysokości', w / 2, h / 2, font(look.font, u * 0.035), ink, 'center', 'middle')
    return
  }
  const chart = { x: pad, y: h * 0.34, w: w - pad * 2, h: h * 0.4 }
  const lo = percentile(route.ele, 0)
  const hi = percentile(route.ele, 100)
  const span = hi - lo || 1
  const end = route.points.length - 1
  const px = (i: number) => chart.x + (route.cumKm[i] / (route.totalKm || 1)) * chart.w
  const py = (i: number) => chart.y + chart.h - ((route.ele[i] - lo) / span) * chart.h
  const line = (from: number, to: number) => {
    ctx.beginPath()
    ctx.moveTo(px(from), py(from))
    for (let i = from + 1; i <= to; i++) ctx.lineTo(px(i), py(i))
  }
  line(0, end)
  ctx.lineTo(px(end), chart.y + chart.h)
  ctx.lineTo(px(0), chart.y + chart.h)
  ctx.closePath()
  ctx.globalAlpha = 0.16
  ctx.fillStyle = accent
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.lineJoin = 'round'
  line(0, end)
  ctx.strokeStyle = accent
  ctx.lineWidth = u * 0.005
  ctx.stroke()

  const climb = route.hardestClimb
  if (climb && slide.climb !== false) {
    line(climb.startIdx, climb.endIdx)
    ctx.strokeStyle = ink
    ctx.lineWidth = u * 0.01
    ctx.stroke()
    const size = u * 0.034
    text(ctx, i18n.t('drawSlide.hardestClimb', { grade: formatNumber(climb.avgGrade, 1) }), pad, chart.y - size * 3.2, font(look.font, size, true), ink)
    const from = Math.round(distanceIn(route.cumKm[climb.startIdx], scene.units))
    const to = Math.round(distanceIn(route.cumKm[climb.endIdx], scene.units))
    text(ctx, `${distanceUnit(scene.units)} ${from}–${to} · ${formatDistance(climb.lengthKm, scene.units, 1)} · ${formatGain(climb.gainM, scene.units)}`, pad, chart.y - size * 1.8, font(look.font, size * 0.85), ink)
  }
  const small = font(look.font, u * 0.026)
  text(ctx, formatHeight(hi, scene.units), chart.x, chart.y - u * 0.01, small, ink, 'left', 'bottom')
  text(ctx, formatHeight(lo, scene.units), chart.x, chart.y + chart.h + u * 0.012, small, ink, 'left', 'top')
  text(ctx, formatDistance(route.totalKm, scene.units, 0), chart.x + chart.w, chart.y + chart.h + u * 0.012, small, ink, 'right', 'top')
}

// Value heights in fractions of the shorter side.
const FIGURE_SIZES: Record<FigureSize, number> = { small: 0.065, medium: 0.09, large: 0.12 }

// The receipt's paper takes this much of the frame's width.
const RECEIPT_WIDTH = 0.76

function receiptContent(slide: SummarySlide, scene: SlideScene): ReceiptContent {
  // A stats header with no numbers in it (only the day, or every chip hidden) falls back to the slide's own.
  const fromStats = slide.receiptFromStats ? figuresFromStats(scene.statKeys) : []
  const figures = fromStats.length ? fromStats : (slide.figures ?? DEFAULT_FIGURES)
  const own = (slide.receiptLines ?? []).slice(0, RECEIPT_MAX_LINES).filter((line) => line.label.trim() || line.value.trim())
  const rows = [
    ...figures.map((figure) => ({ label: i18n.t(FIGURE_LABELS[figure]).toUpperCase(), value: figureValue(figure, scene) })),
    ...own.map((line) => ({ label: line.label.toUpperCase(), value: line.value })),
  ]
  // From the route, not the edited heading: the code doesn't change while the heading is typed.
  const seed = scene.receiptHead || 'receipt'
  return {
    title: i18n.t('receipt.title'),
    head: slide.receiptHead?.trim() || scene.receiptHead,
    number: i18n.t('receipt.number', { n: seedDigits(seed, 4) }),
    till: i18n.t('receipt.till'),
    rows,
    total: slide.receiptTotal?.trim() || i18n.t('receipt.totalDefault'),
    totalLabel: i18n.t('receipt.sum'),
    thanks: i18n.t('receipt.thanks'),
    seed,
  }
}

function drawSummary(ctx: CanvasRenderingContext2D, slide: SummarySlide, scene: SlideScene, ink: string) {
  const { w, h, look } = scene
  const u = unit(scene)
  const pad = u * 0.08
  const hero = slide.summaryStyle === 'hero'
  // A number typed in needs no route; a figure from the route does.
  if (!scene.route && !(hero && heroFigure(slide, false) === 'custom')) return noRoute(ctx, scene, ink)

  const question = slide.question?.trim()
  const lh = u * 0.055
  ctx.font = font(look.font, u * 0.042)
  const lines = question ? wrapText(ctx, question, w - pad * 2) : []
  const questionTop = h * (1 - SAFE_BAND) - pad * 0.6 - lines.length * lh
  const top = h * SAFE_BAND + pad
  const bottom = lines.length ? questionTop - u * 0.08 : h * (1 - SAFE_BAND) - pad

  if (hero) {
    drawHero(ctx, slide, scene, { w, top, bottom }, { headFont: look.font, textFont: scene.textFont, ink, unit: u, pad })
    return questionBlock(ctx, lines, questionTop, scene, ink)
  }

  if (slide.summaryStyle === 'receipt') {
    const pw = w * RECEIPT_WIDTH
    const family = slide.receiptFont === 'project' ? look.font : RECEIPT_MONO
    drawReceipt(ctx, receiptContent(slide, scene), { x: (w - pw) / 2, y: top, w: pw, h: bottom - top }, { family, ink: receiptInk(look.ink), unit: u })
    return questionBlock(ctx, lines, questionTop, scene, ink)
  }

  // More than four figures go in two columns; together they shrink until they fit.
  const figures = slide.figures ?? DEFAULT_FIGURES
  const cols = figures.length > 4 ? 2 : 1
  const rows = Math.ceil(figures.length / cols)
  const gap = pad * 0.6
  const colW = (w - pad * 2 - gap * (cols - 1)) / cols
  const wanted = u * FIGURE_SIZES[slide.figureSize ?? 'medium']
  const rowH = (s: number) => s * 2.05
  const size = Math.min(wanted, (bottom - top) / Math.max(1, rows) / rowH(1))
  figures.forEach((figure, i) => {
    const x = pad + (i % cols) * (colW + gap)
    const y = top + Math.floor(i / cols) * rowH(size)
    const value = figureValue(figure, scene)
    ctx.font = font(look.font, size)
    // A long value in a narrow column gets smaller rather than running into the next one.
    const fitted = Math.min(size, (size * colW) / Math.max(1, ctx.measureText(value).width))
    text(ctx, i18n.t(FIGURE_LABELS[figure]).toUpperCase(), x, y, font(look.font, Math.max(u * 0.02, size * 0.26)), ink, 'left', 'top')
    text(ctx, value, x, y + size * 0.36, font(look.font, fitted), ink, 'left', 'top')
  })

  questionBlock(ctx, lines, questionTop, scene, ink)
}

// The question under the figures or the receipt: a rule, then the lines.
function questionBlock(ctx: CanvasRenderingContext2D, lines: string[], questionTop: number, scene: SlideScene, ink: string) {
  if (!lines.length) return
  const { w, look } = scene
  const u = unit(scene)
  const pad = u * 0.08
  ctx.fillStyle = ink
  ctx.fillRect(pad, questionTop - u * 0.03, w - pad * 2, Math.max(2, u * 0.002))
  lines.forEach((line, i) => text(ctx, line, pad, questionTop + i * u * 0.055, font(look.font, u * 0.042), ink, 'left', 'top'))
}

export function drawDataSlide(ctx: CanvasRenderingContext2D, slide: DataSlide, scene: SlideScene) {
  if (isMountainSlide(slide)) return drawMountainSlide(ctx, slide, scene)
  ctx.save()
  const ink = drawBackgroundAndPickInk(ctx, slide, scene)
  // On a photo or a colour the look's accent may vanish; the ink always reads.
  const accent = (slide.background ?? DEFAULT_BACKGROUND).source === 'style' ? scene.look.accent : ink
  if (isDaysSlide(slide)) drawDays(ctx, slide, scene)
  else if (isMoodSlide(slide)) {
    const { route } = scene
    if (route) drawMood(ctx, slide, { ...scene, route }, ink)
    else noRoute(ctx, scene, ink)
  } else if (slide.kind === 'profile') drawProfile(ctx, slide, scene, ink, accent)
  else drawSummary(ctx, slide, scene, ink)
  ctx.restore()
}

export function markerText(route: SeriesRoute, index: number, units: Units): string {
  const km = Math.round(distanceIn(route.cumKm[index], units))
  return `${distanceUnit(units)} ${formatNumber(km)} · ${formatHeight(route.points[index].ele, units)}`
}

function drawMiniMap(ctx: CanvasRenderingContext2D, scene: SlideScene, box: Box, index: number) {
  const route = scene.route!
  const u = unit(scene)
  // Light with an outline, so it reads on a dark photo and a light one.
  ctx.fillStyle = 'rgba(243,242,242,0.92)'
  ctx.fillRect(box.x, box.y, box.w, box.h)
  ctx.strokeStyle = '#3a2a1c'
  ctx.lineWidth = Math.max(2, u * 0.002)
  ctx.strokeRect(box.x, box.y, box.w, box.h)
  const xy = projectWithFit(route.points, fitMercator(route.points, box.w, box.h, box.w * 0.12))
  ctx.save()
  ctx.translate(box.x, box.y)
  ctx.beginPath()
  for (let i = 0; i < xy.length; i += 2) (i ? ctx.lineTo : ctx.moveTo).call(ctx, xy[i], xy[i + 1])
  ctx.lineJoin = 'round'
  ctx.lineWidth = u * 0.004
  ctx.strokeStyle = scene.look.accent
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(xy[index * 2], xy[index * 2 + 1], u * 0.011, 0, Math.PI * 2)
  ctx.fillStyle = scene.look.accent
  ctx.fill()
  ctx.lineWidth = u * 0.004
  ctx.strokeStyle = PAPER
  ctx.stroke()
  ctx.restore()
}

export function drawOverlays(ctx: CanvasRenderingContext2D, slide: PhotoSlide, scene: SlideScene, index: number) {
  const overlays = slide.overlays
  if (!scene.route || !overlays) return
  const { w, h } = scene
  const u = unit(scene)
  const pad = u * 0.05
  let y = h * (1 - SAFE_BAND) - u * 0.03

  if (overlays.marker) {
    const size = u * 0.03
    ctx.font = font(scene.look.font, size)
    const label = markerText(scene.route, index, scene.units)
    const tw = ctx.measureText(label).width
    ctx.fillStyle = 'rgba(32,31,29,0.78)'
    ctx.fillRect(pad, y - size * 1.6, tw + size, size * 1.6)
    text(ctx, label, pad + size / 2, y - size * 0.8, font(scene.look.font, size), PAPER, 'left', 'middle')
    y -= size * 1.6 + size * 0.6
  }

  if (overlays.miniMap === 'corner') {
    const bw = u * 0.26
    drawMiniMap(ctx, scene, { x: w - pad - bw, y: h * SAFE_BAND + pad * 0.4, w: bw, h: bw * 0.76 }, index)
  } else if (overlays.miniMap === 'large') {
    const bw = u * 0.5
    const bh = bw * 0.76
    drawMiniMap(ctx, scene, { x: pad, y: y - bh, w: bw, h: bh }, index)
  }
}
