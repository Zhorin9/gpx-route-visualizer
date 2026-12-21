import { drawText, fitText, wrapText } from '../../utils/canvasText'
import { INK, PAPER, toneOf } from '../../utils/color'
import { canvasFont } from '../../utils/fonts'
import { figureValue, type FigureSource } from '../../utils/series'
import type { CollageStyle, Slide } from '../../types'
import i18n from '../../i18n'
import { drawScenery } from './draw'
import type { SceneryData } from './model/bands'
import { sceneryGround } from './model/colors'
import { sceneryOf, type Scenery, type SceneryText } from './types'

type Ctx = CanvasRenderingContext2D

export interface MountainScene {
  data: SceneryData | null
  gradient: CollageStyle['gradient']
  accent: string
  // The route's own name, for a title left empty.
  name: string
  safeZone: { top: number; bottom: number } | null
  seed: number
}

export const slideSceneryText = (slide: Pick<Slide, 'sceneryText'>): SceneryText => slide.sceneryText ?? { shown: true }

// "43 km, 496 m w górę", or the distance alone when the route has no climbing to tell of.
export function autoCaption(source: FigureSource): string {
  if (!source.route) return ''
  const distance = figureValue('distance', source)
  if (!source.gainM || !source.route.hasElevation) return distance
  return i18n.t('scenery.autoCaption', { distance, gain: figureValue('gain', source).replace(/^\+/, '') })
}

export function mountainWords(slide: Pick<Slide, 'sceneryText'>, name: string, source: FigureSource): { title: string; caption: string } | null {
  const { shown, title, caption } = slideSceneryText(slide)
  if (!shown) return null
  const words = { title: title?.trim() || name.trim(), caption: caption?.trim() || autoCaption(source) }
  return words.title || words.caption ? words : null
}

// The cover's other half: a slide of the same picture would only repeat it.
export function newSlideScenery(collage: CollageStyle): Scenery {
  const own = sceneryOf(collage)
  if (collage.bgKind !== 'scenery') return own
  return { ...own, style: own.style === 'cup' ? 'beasts' : 'cup' }
}

interface TextBox {
  x: number
  y: number
  w: number
  h: number
}

const LINES = 2

function drawWords(ctx: Ctx, words: { title: string; caption: string }, box: TextBox, ink: string, unit: number, headFont: string, textFont: string) {
  const sizes = (k: number) => ({ title: unit * 0.088 * k, caption: unit * 0.038 * Math.max(k, 0.75) })
  const lay = (k: number) => {
    const size = sizes(k)
    const wrap = (value: string, font: string) => {
      ctx.font = font
      const lines = value ? wrapText(ctx, value, box.w) : []
      return { lines, fits: lines.length <= LINES && lines.every((line) => ctx.measureText(line).width <= box.w) }
    }
    const title = wrap(words.title, canvasFont(headFont, size.title))
    const caption = wrap(words.caption, canvasFont(textFont, size.caption))
    const count = (lines: string[]) => Math.min(LINES, lines.length)
    const gap = title.lines.length && caption.lines.length ? size.caption * 0.7 : 0
    const titleH = count(title.lines) * size.title * 1.12
    const height = titleH + gap + count(caption.lines) * size.caption * 1.35
    return { size, title: title.lines, caption: caption.lines, titleH, gap, height, fits: title.fits && caption.fits && height <= box.h }
  }
  let k = 1
  let laid = lay(k)
  while (!laid.fits && k > 0.4) laid = lay((k *= 0.94))
  const x = box.x + box.w / 2
  const draw = (lines: string[], family: string, size: number, lineH: number, top: number) => {
    // Past the last line the rest is cut, with an ellipsis to say so.
    const kept = lines.length > LINES ? [...lines.slice(0, LINES - 1), lines.slice(LINES - 1).join(' ')] : lines
    kept.forEach((line, i) => {
      ctx.font = canvasFont(family, size)
      const shown = ctx.measureText(line).width > box.w ? fitText(ctx, line, box.w, family, size) : line
      drawText(ctx, shown, x, top + (i + 0.5) * lineH, ink, 'center', 'middle')
    })
  }
  const top = box.y + Math.max(0, (box.h - laid.height) / 2)
  draw(laid.title, headFont, laid.size.title, laid.size.title * 1.12, top)
  draw(laid.caption, textFont, laid.size.caption, laid.size.caption * 1.35, top + laid.titleH + laid.gap)
}

const TITLE_ROOM = 0.27
const BARE_ROOM = 0.05

export function drawMountainSlide(ctx: Ctx, slide: Slide, scene: FigureSource & { w: number; h: number; textFont: string; look: { font: string }; mountains: MountainScene }) {
  const { w, h, mountains } = scene
  const { data, gradient, accent, safeZone, seed } = mountains
  const look = { gradient, scenery: sceneryOf(slide) }
  const words = data ? mountainWords(slide, mountains.name, scene) : null
  drawScenery(ctx, look, accent, data, { w, h, safeZone, titleAside: false, seed, titleRoom: words ? TITLE_ROOM : BARE_ROOM })
  const ink = toneOf(sceneryGround(look)) === 'dark' ? PAPER : INK
  const unit = Math.min(w, h)
  if (!data) {
    ctx.font = canvasFont(scene.look.font, unit * 0.04)
    const lines = wrapText(ctx, i18n.t('scenery.needsHeights'), w * 0.8)
    return lines.forEach((line, i) => drawText(ctx, line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * unit * 0.055, ink, 'center', 'middle'))
  }
  if (!words) return
  const top = safeZone?.top ?? 0
  const free = h - top - (safeZone?.bottom ?? 0)
  const box = { x: w * 0.08, y: top + free * 0.045, w: w * 0.84, h: free * (TITLE_ROOM - 0.045) }
  drawWords(ctx, words, box, ink, unit, scene.look.font, scene.textFont)
}
