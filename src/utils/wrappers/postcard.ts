import { mixHex } from '../color'
import { canvasFont } from '../fonts'
import { drawText, fitText, wrapText } from '../canvasText'
import i18n from '../../i18n'
import { perforation } from './stamp'
import { cancelWaves, clipOutsideBox, colors, dateLines, HAND, keyline, type WrapperDef, type WrapperScene } from './paint'

const BAND = 0.22
const SIDE = 0.27

// A perforated stamp with the date for its value, cancelled by waves that run onto the card.
function stampField(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, scene: WrapperScene, accent: string, card: string) {
  const u = Math.min(scene.w, scene.h)
  const c = colors(scene.look)
  ctx.fillStyle = mixHex(accent, c.paper, 0.82)
  ctx.fillRect(x, y, w, h)
  const step = Math.min(w, h) / 7
  const across = perforation(w, step)
  const down = perforation(h, step)
  ctx.fillStyle = card
  ctx.beginPath()
  const hole = (hx: number, hy: number, r: number) => {
    ctx.moveTo(hx + r, hy)
    ctx.arc(hx, hy, r, 0, Math.PI * 2)
  }
  for (const at of across) {
    hole(x + at, y, (w / across.length) * 0.28)
    hole(x + at, y + h, (w / across.length) * 0.28)
  }
  for (const at of down) {
    hole(x, y + at, (h / down.length) * 0.28)
    hole(x + w, y + at, (h / down.length) * 0.28)
  }
  ctx.fill()
  const inset = step * 0.7
  ctx.strokeStyle = accent
  ctx.lineWidth = Math.max(1.5, u * 0.0022)
  ctx.strokeRect(x + inset, y + inset, w - inset * 2, h - inset * 2)
  const lines = dateLines(scene.wrapper.fields.date)
  const size = Math.min(h * 0.2, w * 0.24)
  lines.forEach((line, i) => {
    ctx.font = canvasFont(scene.look.font, size)
    drawText(ctx, fitText(ctx, line, w * 0.7, scene.look.font, size), x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.3, accent, 'center', 'middle')
  })
  cancelWaves(ctx, x - w * 0.6, y + h * 0.16, w * 0.75, h * 0.06, c.ink, u)
}

export const postcard: WrapperDef = {
  label: 'wrappers.postcard',
  fields: ['place', 'date', 'note'],
  room: (side) => (side ? { l: 0.06, t: 0.06, b: 0.06, r: 0.1 + SIDE } : { l: 0.06, t: 0.06, r: 0.06, b: 0.1 + BAND }),
  draw(ctx, b, scene) {
    const { w, h, look } = scene
    const { place, note } = scene.wrapper.fields
    const greeting = i18n.t('wrappers.greetings')
    const c = colors(look)
    const u = Math.min(w, h)
    const gap = 0.04 * u
    const rule = (x0: number, y0: number, x1: number, y1: number) => {
      ctx.globalAlpha = 0.4
      ctx.strokeStyle = c.ink
      ctx.lineWidth = Math.max(1, u * 0.0016)
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    clipOutsideBox(ctx, scene, b, () => {
      const card = mixHex(c.paper, '#f2cf96', c.dark ? 0.06 : 0.16)
      ctx.fillStyle = card
      ctx.fillRect(0, 0, w, h)
      keyline(ctx, b, c.ink, u)

      if (w >= h) {
        // Beside the content: the stamp on top, a rule, then the place and the note.
        const band = { x: b.x + b.w + gap, y: b.y, w: SIDE * u }
        const sh = band.w * 0.86
        stampField(ctx, band.x, band.y, band.w, sh, scene, c.accent, card)
        rule(band.x, band.y + sh + gap * 0.6, band.x + band.w, band.y + sh + gap * 0.6)
        let y = band.y + sh + gap * 1.3
        const size = band.w * 0.2
        if (place) {
          drawText(ctx, fitText(ctx, greeting, band.w, HAND, size * 0.75), band.x, y, c.accent, 'left', 'top')
          y += size * 0.95
        }
        ctx.font = canvasFont(look.font, size)
        for (const line of wrapText(ctx, place, band.w).slice(0, 3)) {
          drawText(ctx, fitText(ctx, line, band.w, look.font, size), band.x, y, c.ink, 'left', 'top')
          y += size * 1.1
        }
        const small = band.w * 0.15
        ctx.font = canvasFont(HAND, small)
        for (const line of wrapText(ctx, note, band.w).slice(0, 4)) {
          drawText(ctx, line, band.x, y + small * 0.4, c.ink, 'left', 'top')
          y += small * 1.3
        }
        return
      }

      // Under the content: the place and the note, a rule, the stamp at the right.
      const band = { x: b.x, y: b.y + b.h + gap, w: b.w, h: BAND * u }
      const sw = band.h * 0.74
      const sx = band.x + band.w - sw
      stampField(ctx, sx, band.y, sw, band.h, scene, c.accent, card)
      rule(sx - gap * 0.7, band.y, sx - gap * 0.7, band.y + band.h)
      const maxW = sx - gap * 1.4 - band.x
      const big = band.h * 0.3
      const small = band.h * 0.15
      const mid = band.y + band.h / 2
      if (place) {
        const base = note ? mid - small * 0.3 : mid + big * 0.35
        drawText(ctx, fitText(ctx, greeting, maxW, HAND, small * 1.25), band.x, base - big * 1.05, c.accent, 'left', 'alphabetic')
        drawText(ctx, fitText(ctx, place, maxW, look.font, big), band.x, base, c.ink, 'left', 'alphabetic')
      }
      if (note) {
        const value = fitText(ctx, note, maxW, HAND, small * 1.25)
        drawText(ctx, value, band.x, place ? mid + small * 0.5 : mid, c.ink, 'left', place ? 'top' : 'middle')
      }
    })
  },
}
