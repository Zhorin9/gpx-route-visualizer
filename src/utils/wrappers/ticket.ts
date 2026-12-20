import { mixHex } from '../color'
import { canvasFont } from '../fonts'
import { drawText, fitText, shrinkFontUntilFits } from '../canvasText'
import { barcodeWidths } from '../receipt'
import { placeCode } from '../placeCode'
import { clipOutsideBox, colors, drawBarcode, keyline, paperOnGround, type WrapperDef } from './paint'

const STUB = 0.24
const SIDE = 0.3

export const ticket: WrapperDef = {
  label: 'wrappers.ticket',
  fields: ['title', 'from', 'to', 'date'],
  room: (side) => (side ? { l: 0.09, t: 0.09, b: 0.09, r: 0.09 + SIDE } : { l: 0.09, t: 0.09, r: 0.09, b: 0.09 + STUB }),
  draw(ctx, b, scene) {
    const { w, h, look, distance } = scene
    const { title, from, to, date } = scene.wrapper.fields
    const c = colors(look)
    const u = Math.min(w, h)
    const side = w >= h
    const pad = 0.035 * u
    const stub = (side ? SIDE : STUB) * u
    const t = { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2 + (side ? stub : 0), h: b.h + pad * 2 + (side ? 0 : stub) }
    const ground = mixHex(c.paper, c.ink, c.dark ? 0.22 : 0.1)
    const notch = 0.028 * u
    clipOutsideBox(ctx, scene, b, () => {
      paperOnGround(ctx, scene, ground, c.paper, t)
      keyline(ctx, b, c.ink, u)

      // The tear line: two half-round notches and a dashed rule between them.
      const cut = side ? b.x + b.w + pad : b.y + b.h + pad
      const ends = side ? [[cut, t.y], [cut, t.y + t.h]] : [[t.x, cut], [t.x + t.w, cut]]
      ctx.fillStyle = ground
      for (const [x, y] of ends) {
        ctx.beginPath()
        ctx.arc(x, y, notch, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.save()
      ctx.globalAlpha = 0.45
      ctx.strokeStyle = c.ink
      ctx.lineWidth = Math.max(1.5, u * 0.0025)
      ctx.setLineDash([u * 0.012, u * 0.009])
      ctx.beginPath()
      if (side) {
        ctx.moveTo(cut, t.y + notch * 1.6)
        ctx.lineTo(cut, t.y + t.h - notch * 1.6)
      } else {
        ctx.moveTo(t.x + notch * 1.6, cut)
        ctx.lineTo(t.x + t.w - notch * 1.6, cut)
      }
      ctx.stroke()
      ctx.restore()

      // The stub reads like a pass: start and finish as codes, the facts under them and a barcode. The slide's
      // own title already names the trip, so the names are not spelled out again.
      const codes = [from, to].map(placeCode).filter(Boolean)
      const headline = codes.length ? codes : [title]
      const facts = [date, distance ?? ''].filter(Boolean)
      const bars = barcodeWidths(`${from}~${to}~${title}`, 36)

      if (side) {
        // Down the stub: the codes with an arrow between them, the facts, the barcode at the foot.
        const x = cut + pad
        const width = t.x + t.w - pad - x
        const size = width * 0.3
        const small = width * 0.1
        const code = width * 0.28
        const lines = headline.flatMap((name, i) => (i ? ['↓', name] : [name]))
        const total = lines.length * size * 1.1 + facts.length * small * 1.5 + small + code
        let y = t.y + (t.h - total) / 2
        for (const line of lines) {
          const value = fitText(ctx, line, width, look.font, line === '↓' ? size * 0.6 : size, { bold: line !== '↓' })
          drawText(ctx, value, x, y, line === '↓' ? c.accent : c.ink, 'left', 'top')
          y += size * 1.1
        }
        y += small * 0.5
        for (const fact of facts) {
          drawText(ctx, fitText(ctx, fact, width, look.font, small), x, y, c.ink, 'left', 'top')
          y += small * 1.5
        }
        drawBarcode(ctx, bars, { x, y: y + small * 0.5, w: width, h: code }, c.ink)
        return
      }

      // Across the stub: the codes on one line, the facts in a row under them, the barcode at the right.
      const x = t.x + pad * 1.4
      const codeW = stub * 0.62
      const width = t.w - pad * 2.8 - codeW - pad
      const size = stub * 0.3
      const small = stub * 0.11
      const top = cut + (stub - size - small * 1.8) / 2
      const arrow = ' → '
      ctx.font = canvasFont(look.font, size, { bold: true })
      const measure = () => headline.reduce((a, name) => a + ctx.measureText(name).width, 0) + (headline.length - 1) * ctx.measureText(arrow).width
      const s = shrinkFontUntilFits(ctx, look.font, size, () => measure() <= width, { bold: true })
      const each = (width - (headline.length - 1) * ctx.measureText(arrow).width) / headline.length
      let cx = x
      headline.forEach((name, i) => {
        if (i) {
          drawText(ctx, arrow, cx, top, c.accent, 'left', 'top')
          cx += ctx.measureText(arrow).width
        }
        const value = measure() > width ? fitText(ctx, name, each, look.font, s, { bold: true }) : name
        ctx.font = canvasFont(look.font, s, { bold: true })
        drawText(ctx, value, cx, top, c.ink, 'left', 'top')
        cx += ctx.measureText(value).width
      })
      const y = top + s + small * 0.8
      const line = facts.join('  ·  ')
      ctx.globalAlpha = 0.75
      drawText(ctx, fitText(ctx, line, width, look.font, small), x, y, c.ink, 'left', 'top')
      ctx.globalAlpha = 1
      drawBarcode(ctx, bars, { x: t.x + t.w - pad * 1.4 - codeW, y: cut + stub * 0.22, w: codeW, h: stub * 0.56 }, c.ink)
    })
  },
}
