import type { Box } from '../geometry'
import { contrastRatio, toneOf } from '../color'
import { boxPath, type ContentBox } from './box'
import type { SlideLook, Wrapper, WrapperField } from '../../types'
import type { TKey } from '../../i18n'

// Handwriting for what a person would write by hand on a card; loaded with the wrapper (useFontPreload).
export const HAND = 'Caveat'

export interface WrapperScene {
  w: number
  h: number
  wrapper: Wrapper
  look: SlideLook
  distance: string | null
}

export interface WrapperDef {
  label: TKey
  // In the order Teksty lists them.
  fields: WrapperField[]
  // Fractions of the slide's shorter side. side: a square or landscape slide, whose band goes beside the content.
  room: (side: boolean, fields: Wrapper['fields']) => { l: number; t: number; r: number; b: number }
  rotation?: number
  draw: (ctx: CanvasRenderingContext2D, box: ContentBox, scene: WrapperScene) => void
}

// An accent that wouldn't read on the paper (a white route) gives way to the ink.
export function colors(look: SlideLook) {
  const accent = contrastRatio(look.accent, look.paper) >= 3 ? look.accent : look.ink
  return { paper: look.paper, ink: look.ink, accent, dark: toneOf(look.paper) === 'dark' }
}

export function dateLines(date: string): string[] {
  const m = date.match(/^(.*)\.(\d{4})$/)
  return m ? [m[1], m[2]] : date ? [date] : []
}

export function clipOutsideBox(ctx: CanvasRenderingContext2D, scene: WrapperScene, b: ContentBox, draw: () => void) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, scene.w, scene.h)
  boxPath(ctx, b)
  ctx.clip('evenodd')
  draw()
  ctx.restore()
}

export function shadow(ctx: CanvasRenderingContext2D, u: number) {
  ctx.shadowColor = 'rgba(45,43,43,0.22)'
  ctx.shadowBlur = u * 0.012
  ctx.shadowOffsetY = u * 0.003
}

export function noShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0
}

export function paperOnGround(ctx: CanvasRenderingContext2D, scene: WrapperScene, ground: string, paper: string, sheet: Box) {
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, scene.w, scene.h)
  shadow(ctx, Math.min(scene.w, scene.h))
  ctx.fillStyle = paper
  ctx.fillRect(sheet.x, sheet.y, sheet.w, sheet.h)
  noShadow(ctx)
}

// A thin printed edge round the content, so a map on cream paper doesn't melt into a cream frame.
export function keyline(ctx: CanvasRenderingContext2D, b: Box, ink: string, u: number) {
  ctx.save()
  ctx.globalAlpha = 0.32
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(1, u * 0.0016)
  ctx.strokeRect(b.x, b.y, b.w, b.h)
  ctx.restore()
}

// Three wavy cancellation lines, as a post office prints them beside a stamp.
export function cancelWaves(ctx: CanvasRenderingContext2D, x: number, y: number, length: number, gap: number, ink: string, u: number) {
  const wave = gap * 0.32
  const step = gap * 1.4
  ctx.save()
  ctx.globalAlpha = 0.5
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(1.2, u * 0.0035)
  ctx.beginPath()
  for (const dy of [-gap, 0, gap]) {
    ctx.moveTo(x, y + dy)
    for (let at = x; at < x + length; at += step) {
      ctx.quadraticCurveTo(at + step / 4, y + dy - wave, at + step / 2, y + dy)
      ctx.quadraticCurveTo(at + (step * 3) / 4, y + dy + wave, at + step, y + dy)
    }
  }
  ctx.stroke()
  ctx.restore()
}

// Bars from receipt-style unit widths, filling the box from the left.
export function drawBarcode(ctx: CanvasRenderingContext2D, widths: number[], box: Box, ink: string) {
  const sum = widths.reduce((a, x) => a + x, 0)
  let x = box.x
  ctx.fillStyle = ink
  widths.forEach((unit, i) => {
    const bw = (unit / sum) * box.w
    if (i % 2 === 0) ctx.fillRect(x, box.y, bw, box.h)
    x += bw
  })
}
