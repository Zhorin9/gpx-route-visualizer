import { iconById, ICON_GRID, ICON_STROKE, type IconId } from '../../components/place/icons'
import { mixHex } from '../../utils/color'
import { canvasFont } from '../../utils/fonts'
import { drawText, fitText, shrinkFontUntilFits } from '../../utils/canvasText'
import { barcodeWidths, RECEIPT_MONO } from '../../utils/receipt'
import { noShadow } from '../../utils/wrappers/paint'
import type { GpxPoint, TravelModeId } from '../../types'
import { ASPECT, type BoardingFields, type BoardingPass } from './model'

// Drawn in a 1000-wide frame and scaled to the pass's width.
const FRAME = 1000
const VALIDATOR_INK = '#5b3f8c'

export interface CardLabels {
  header: string
  rail: string
  passenger: string
  seat: string
  gate: string
  carriage: string
  klass: string
  distance: string
  date: string
  boarding: string
  route: string
  checked: string
  validator: string
}

export interface PassPaint {
  paper: string
  ink: string
  accent: string
  dark: boolean
  font: string
  labels: CardLabels
  mode: TravelModeId | null
  route: GpxPoint[]
  // The leg's start, "07:42", for the validator's print; empty when not known.
  time: string
}

const MODE_ICONS: Partial<Record<TravelModeId, IconId>> = { plane: 'plane', train: 'train', ferry: 'ferry', car: 'camper', bike: 'bike' }

export function passIcon(variant: BoardingPass['variant'], mode: TravelModeId | null): IconId {
  return (mode && MODE_ICONS[mode]) || (variant === 'rail' ? 'train' : 'plane')
}

function icon(ctx: CanvasRenderingContext2D, id: IconId, cx: number, cy: number, size: number, color: string) {
  const def = iconById(id)
  if (!def) return
  ctx.save()
  ctx.translate(cx - size / 2, cy - size / 2)
  ctx.scale(size / ICON_GRID, size / ICON_GRID)
  ctx.fillStyle = color
  ctx.strokeStyle = color
  ctx.lineWidth = ICON_STROKE
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (def.fill) ctx.fill(new Path2D(def.fill))
  if (def.line) ctx.stroke(new Path2D(def.line))
  ctx.restore()
}

// The leg's own shape squeezed into a box, so every pass carries a different line.
function routeLine(ctx: CanvasRenderingContext2D, points: GpxPoint[], box: { x: number; y: number; w: number; h: number }, accent: string, ink: string) {
  const step = Math.max(1, Math.floor(points.length / 200))
  const pts = points.filter((_, i) => i % step === 0 || i === points.length - 1)
  let xy: [number, number][]
  if (pts.length >= 2) {
    const cos = Math.cos((pts[0].lat * Math.PI) / 180)
    const raw = pts.map((p) => [p.lon * cos, -p.lat] as [number, number])
    const xs = raw.map((p) => p[0])
    const ys = raw.map((p) => p[1])
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const s = Math.min(box.w / Math.max(x1 - x0, 1e-9), box.h / Math.max(y1 - y0, 1e-9))
    const ox = box.x + (box.w - (x1 - x0) * s) / 2
    const oy = box.y + (box.h - (y1 - y0) * s) / 2
    xy = raw.map(([x, y]) => [ox + (x - x0) * s, oy + (y - y0) * s])
  } else {
    xy = Array.from({ length: 21 }, (_, i) => {
      const t = i / 20
      return [box.x + t * box.w, box.y + box.h - Math.sin(t * Math.PI * 0.8) * box.h * 0.9 - t * box.h * 0.1]
    })
  }
  ctx.save()
  ctx.strokeStyle = accent
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.setLineDash([12, 9])
  ctx.beginPath()
  xy.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.stroke()
  ctx.restore()
  ctx.fillStyle = ink
  for (const [x, y] of [xy[0], xy[xy.length - 1]]) {
    ctx.beginPath()
    ctx.arc(x, y, 8, 0, Math.PI * 2)
    ctx.fill()
  }
}

export function drawBoardingPass(ctx: CanvasRenderingContext2D, pass: Pick<BoardingPass, 'variant' | 'stamp' | 'width'>, f: BoardingFields, p: PassPaint) {
  const k = pass.width / FRAME
  const H = FRAME * ASPECT[pass.variant]
  ctx.save()
  ctx.scale(k, k)
  const text = (value: string, x: number, y: number, size: number, o: { bold?: boolean; color?: string; align?: CanvasTextAlign; alpha?: number; spacing?: number; maxW?: number; family?: string } = {}) => {
    if (!value) return 0
    const family = o.family ?? p.font
    ctx.letterSpacing = `${o.spacing ?? 0}px`
    ctx.font = canvasFont(family, size, { bold: o.bold })
    const fitted = o.maxW ? fitText(ctx, value, o.maxW, family, size, { bold: o.bold }) : value
    ctx.globalAlpha = o.alpha ?? 1
    drawText(ctx, fitted, x, y, o.color ?? p.ink, o.align ?? 'left', 'top')
    ctx.globalAlpha = 1
    const width = ctx.measureText(fitted).width
    ctx.letterSpacing = '0px'
    return width
  }
  const columns = (items: [string, string][], x0: number, width: number, y: number) => {
    const shown = items.filter(([, value]) => value)
    const col = width / Math.max(1, shown.length)
    shown.forEach(([label, value], i) => {
      text(label, x0 + i * col, y, 16, { alpha: 0.6, spacing: 2, maxW: col - 12 })
      text(value, x0 + i * col, y + 26, 30, { bold: true, maxW: col - 12 })
    })
  }
  const shadowed = (paint: () => void) => {
    ctx.shadowColor = 'rgba(30,25,20,0.28)'
    ctx.shadowBlur = 24 * k
    ctx.shadowOffsetY = 8 * k
    paint()
    noShadow(ctx)
  }

  if (pass.variant === 'rail') {
    const card = p.dark ? p.paper : mixHex(p.paper, '#d8c49a', 0.35)
    const r = 10
    ctx.beginPath()
    ctx.moveTo(r, 0)
    ctx.lineTo(FRAME - r, 0)
    ctx.arcTo(FRAME, 0, FRAME, r, r)
    ctx.lineTo(FRAME, H / 2 - 20)
    ctx.arc(FRAME, H / 2, 20, -Math.PI / 2, Math.PI / 2, true)
    ctx.lineTo(FRAME, H - r)
    ctx.arcTo(FRAME, H, FRAME - r, H, r)
    ctx.lineTo(r, H)
    ctx.arcTo(0, H, 0, H - r, r)
    ctx.lineTo(0, r)
    ctx.arcTo(0, 0, r, 0, r)
    ctx.closePath()
    // Punched by the conductor: three holes through the card.
    for (const x of [470, 500, 530]) {
      ctx.moveTo(x + 9, 24)
      ctx.arc(x, 24, 9, 0, Math.PI * 2)
    }
    ctx.fillStyle = card
    shadowed(() => ctx.fill('evenodd'))

    icon(ctx, passIcon('rail', p.mode), 58, 52, 36, p.accent)
    text(p.labels.rail, 92, 40, 22, { bold: true, spacing: 4, maxW: 330 })
    const seatLine = [f.gate && `${p.labels.carriage} ${f.gate}`, f.seat && `${p.labels.seat} ${f.seat}`].filter(Boolean).join('  ·  ')
    text(seatLine, 950, 42, 18, { alpha: 0.65, spacing: 2, align: 'right', maxW: 380 })

    // Full names: a train runs between towns nobody knows by a code.
    const names = [f.from, f.to].filter(Boolean)
    const arrow = '  →  '
    const size = shrinkFontUntilFits(ctx, p.font, 64, () => ctx.measureText(names.join(arrow)).width <= 900, { bold: true })
    let x = 50
    names.forEach((name, i) => {
      if (i) x += text(arrow, x, 104, size, { bold: true, color: p.accent })
      x += text(name, x, 104, size, { bold: true, maxW: 900 / names.length })
    })
    columns([[p.labels.klass, f.klass], [p.labels.distance, f.distance], [p.labels.passenger, f.passenger], [p.labels.date, f.date]], 50, 560, 226)

    // The validator's slightly crooked violet print, in the till's mono face (loaded with the pass).
    const digits = barcodeWidths(`${f.from}~${f.to}`, 4).join('')
    ctx.save()
    ctx.translate(800, 270)
    ctx.rotate((-4 * Math.PI) / 180)
    ctx.globalAlpha = 0.85
    ctx.strokeStyle = VALIDATOR_INK
    ctx.lineWidth = 3
    ctx.strokeRect(-130, -44, 260, 88)
    ctx.restore()
    ctx.save()
    ctx.translate(800, 270)
    ctx.rotate((-4 * Math.PI) / 180)
    text([f.date, p.time].filter(Boolean).join(' ') || '—', -114, -32, 24, { color: VALIDATOR_INK, family: RECEIPT_MONO, alpha: 0.85, maxW: 228 })
    text(`${p.labels.validator} ${digits}`, -114, 4, 22, { color: VALIDATOR_INK, family: RECEIPT_MONO, alpha: 0.85, maxW: 228 })
    ctx.restore()
    ctx.restore()
    return
  }

  // The pass: a main part and a stub at the right with a torn edge, two notches on the tear line.
  const cut = 750
  const r = 14
  const tear = barcodeWidths(`${f.fromCode}${f.toCode}~tear`, 24)
  ctx.beginPath()
  ctx.moveTo(r, 0)
  ctx.lineTo(cut - 18, 0)
  ctx.arc(cut, 0, 18, Math.PI, 0, true)
  ctx.lineTo(FRAME, 0)
  tear.forEach((t, i) => ctx.lineTo(FRAME - (i % 2 ? 4 + t * 4 : 0), ((i + 1) * H) / tear.length))
  ctx.lineTo(cut + 18, H)
  ctx.arc(cut, H, 18, 0, -Math.PI, true)
  ctx.lineTo(r, H)
  ctx.arcTo(0, H, 0, H - r, r)
  ctx.lineTo(0, r)
  ctx.arcTo(0, 0, r, 0, r)
  ctx.closePath()
  ctx.fillStyle = p.paper
  shadowed(() => ctx.fill())

  ctx.save()
  ctx.globalAlpha = 0.3
  ctx.strokeStyle = p.ink
  ctx.lineWidth = 3
  ctx.setLineDash([12, 10])
  ctx.beginPath()
  ctx.moveTo(cut, 30)
  ctx.lineTo(cut, H - 30)
  ctx.stroke()
  ctx.restore()

  text(p.labels.header, 40, 32, 22, { bold: true, spacing: 4, color: p.accent, maxW: 380 })
  if (f.gate) text(`${p.labels.gate}: ${f.gate.toUpperCase()}`, 710, 34, 18, { alpha: 0.6, spacing: 2, align: 'right', maxW: 280 })

  // The codes on split-flap tiles, as a departures board shows them.
  const TW = 64
  const TH = 88
  const GAP = 6
  const tiles = (code: string, x0: number) => {
    ;[...code.slice(0, 4)].forEach((ch, i) => {
      const x = x0 + i * (TW + GAP)
      ctx.fillStyle = p.ink
      ctx.beginPath()
      ctx.roundRect(x, 78, TW, TH, 6)
      ctx.fill()
      text(ch, x + TW / 2, 78 + TH / 2 - 34, 66, { bold: true, color: p.paper, align: 'center' })
      ctx.save()
      ctx.globalAlpha = 0.35
      ctx.fillStyle = p.paper
      ctx.fillRect(x, 78 + TH / 2 - 1, TW, 2)
      ctx.restore()
    })
  }
  const span = (code: string) => Math.max(0, Math.min(code.length, 4) * (TW + GAP) - GAP)
  const fromEnd = 40 + span(f.fromCode)
  const toStart = 710 - span(f.toCode)
  tiles(f.fromCode, 40)
  tiles(f.toCode, toStart)
  const cx = (fromEnd + toStart) / 2
  ctx.save()
  ctx.globalAlpha = 0.35
  ctx.strokeStyle = p.ink
  ctx.lineWidth = 3
  ctx.setLineDash([10, 8])
  ctx.beginPath()
  if (cx - 40 > fromEnd + 16) {
    ctx.moveTo(fromEnd + 16, 122)
    ctx.lineTo(cx - 40, 122)
    ctx.moveTo(cx + 40, 122)
    ctx.lineTo(toStart - 16, 122)
  }
  ctx.stroke()
  ctx.restore()
  icon(ctx, passIcon('plane', p.mode), cx, 122, 54, p.accent)
  text(f.from, 40, 186, 24, { alpha: 0.7, maxW: 320 })
  text(f.to, 710, 186, 24, { alpha: 0.7, align: 'right', maxW: 320 })

  ctx.save()
  ctx.globalAlpha = 0.15
  ctx.fillStyle = p.ink
  ctx.fillRect(40, 236, 670, 2)
  ctx.restore()
  columns(
    [
      [p.labels.passenger, f.passenger],
      [p.labels.seat, f.seat],
      [p.labels.klass, f.klass],
      [p.labels.distance, f.distance],
      ...(pass.stamp ? [] : ([[p.labels.date, f.date]] as [string, string][])),
    ],
    40,
    670,
    258,
  )

  text(p.labels.route, 778, 32, 16, { alpha: 0.6, spacing: 2, maxW: 190 })
  routeLine(ctx, p.route, { x: 784, y: 76, w: 172, h: 130 }, p.accent, p.ink)
  if (f.boarding) {
    text(p.labels.boarding, 778, 258, 16, { alpha: 0.6, spacing: 2, maxW: 190 })
    text(f.boarding, 778, 284, 34, { bold: true, maxW: 190 })
  }

  if (pass.stamp) {
    // "Checked in": struck a little crooked over the tear line, as at a desk in a hurry.
    ctx.save()
    ctx.translate(735, 330)
    ctx.rotate((-14 * Math.PI) / 180)
    ctx.globalAlpha = 0.82
    ctx.strokeStyle = p.accent
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(0, 0, 72, 0, Math.PI * 2)
    ctx.stroke()
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(0, 0, 60, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
    ctx.save()
    ctx.translate(735, 330)
    ctx.rotate((-14 * Math.PI) / 180)
    text(p.labels.checked, 0, -38, 15, { bold: true, spacing: 2, color: p.accent, align: 'center', alpha: 0.85, maxW: 104 })
    text(f.date, 0, -14, 28, { bold: true, color: p.accent, align: 'center', alpha: 0.85, maxW: 108 })
    text(f.fromCode, 0, 20, 16, { spacing: 3, color: p.accent, align: 'center', alpha: 0.85, maxW: 100 })
    ctx.restore()
  }
  ctx.restore()
}
