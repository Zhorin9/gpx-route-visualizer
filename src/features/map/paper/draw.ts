import type { MercatorFit } from '../../../utils/gpx'
import type { RouteTransform } from '../../../types'
import type { PaperLook } from '../../../core/model/paper'
import { mixHex } from '../../../utils/color'
import { newCanvas } from '../../../utils/image'
import { seededRandom } from '../../../utils/math'
import { applyTransform } from '../../../utils/geometry'
import { TILE, type TileRect } from '../terrain/heights'
import type { PaperSheets } from './cut'

export interface PeakName {
  text: string
  // Before the view transform, like the route.
  x: number
  y: number
}

export interface PaperFrame {
  // null while the ground is being fetched, or when it couldn't be: the bottom sheet alone.
  sheets: PaperSheets | null
  rect: TileRect | null
  names: PeakName[]
  fit: MercatorFit | null
  // The view: the route's transform composed with the camera.
  transform: RouteTransform
  // The view without the camera: a name keeps the place it has there beside its peak.
  rest: RouteTransform
  // How much of the view's scale is the camera's.
  zoom: number
  // The whole carousel, a slide's width and its shorter side, in frame pixels.
  width: number
  height: number
  slideWidth: number
  short: number
  look: PaperLook
  layers: number
  seed: number
}

export function rampColor(stops: readonly string[], t: number): string {
  const at = Math.min(1, Math.max(0, t)) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(at))
  return mixHex(stops[i], stops[i + 1], at - i)
}

const TEXTURE = 512
const FIBRES = 470
const GRAIN = 0.05

let fibres: { seed: number; canvas: HTMLCanvasElement } | null = null

// Fibres and grain on clear ground, joining itself on every side.
function fibreTile(seed: number): HTMLCanvasElement {
  if (fibres?.seed === seed) return fibres.canvas
  const { canvas, ctx } = newCanvas(TEXTURE, TEXTURE)
  if (ctx) {
    const random = seededRandom(seed)
    const data = ctx.createImageData(TEXTURE, TEXTURE)
    for (let i = 0; i < data.data.length; i += 4) {
      const v = random()
      data.data[i] = data.data[i + 1] = data.data[i + 2] = v > 0.5 ? 255 : 0
      data.data[i + 3] = Math.abs(v - 0.5) * 2 * GRAIN * 255
    }
    ctx.putImageData(data, 0, 0)
    ctx.lineWidth = 1
    for (let i = 0; i < FIBRES; i++) {
      const x = random() * TEXTURE
      const y = random() * TEXTURE
      const turn = random() * Math.PI * 2
      const long = 6 + random() * 16
      ctx.strokeStyle = random() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.05)'
      ctx.beginPath()
      for (const dx of [-TEXTURE, 0, TEXTURE])
        for (const dy of [-TEXTURE, 0, TEXTURE]) {
          if (x + dx < -40 || x + dx > TEXTURE + 40 || y + dy < -40 || y + dy > TEXTURE + 40) continue
          ctx.moveTo(x + dx, y + dy)
          ctx.quadraticCurveTo(
            x + dx + Math.cos(turn) * long,
            y + dy + Math.sin(turn) * long,
            x + dx + Math.cos(turn + 0.7) * long * 1.6,
            y + dy + Math.sin(turn + 0.7) * long * 1.6,
          )
        }
      ctx.stroke()
    }
  }
  fibres = { seed, canvas }
  return canvas
}

const papers = new Map<string, HTMLCanvasElement>()

// A coloured sheet at the size it is seen: shrinking the tile on every draw would make its grain shimmer.
function paperTile(seed: number, color: string, size: number, turn: number): HTMLCanvasElement {
  const id = [seed, color, size, turn].join()
  const known = papers.get(id)
  if (known) return known
  const { canvas, ctx } = newCanvas(size, size)
  if (ctx) {
    ctx.fillStyle = color
    ctx.fillRect(0, 0, size, size)
    ctx.imageSmoothingQuality = 'high'
    // Another part of the same tile on each sheet, so fibres never run on from one to the next.
    const dx = Math.round(((turn * 197) % TEXTURE) * (size / TEXTURE))
    const dy = Math.round(((turn * 311) % TEXTURE) * (size / TEXTURE))
    for (const x of [-dx, size - dx]) for (const y of [-dy, size - dy]) ctx.drawImage(fibreTile(seed), x, y, size, size)
  }
  if (papers.size >= 64) papers.clear()
  papers.set(id, canvas)
  return canvas
}

const scratch: ReturnType<typeof newCanvas>[] = []

function scratchContext(i: number, width: number, height: number): CanvasRenderingContext2D | null {
  const { canvas, ctx } = (scratch[i] ??= newCanvas(width, height))
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  if (!ctx) return null
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.clearRect(0, 0, width, height)
  return ctx
}

function castShadow(ctx: CanvasRenderingContext2D, color: string, blur: number, dx: number, dy: number, scale: number) {
  ctx.shadowColor = color
  ctx.shadowBlur = blur * scale
  ctx.shadowOffsetX = dx * scale
  ctx.shadowOffsetY = dy * scale
}

const STRIP = '#fbf7ec'

function drawNames(ctx: CanvasRenderingContext2D, f: PaperFrame, scale: number, left: number, unit: number) {
  const size = 24 * unit
  ctx.font = `800 ${size}px Archivo, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  f.names.forEach((name, i) => {
    const at = applyTransform(name, f.transform)
    const home = applyTransform(name, f.rest)
    if (home.x < 0 || home.x > f.width || home.y < 0 || home.y > f.height) return
    const w = ctx.measureText(name.text).width + size * 1.2
    const h = size * 1.6
    const slide = Math.min(Math.floor(home.x / f.slideWidth), Math.round(f.width / f.slideWidth) - 1) * f.slideWidth
    const x = at.x - home.x + Math.min(slide + f.slideWidth - w / 2 - size, Math.max(slide + w / 2 + size, home.x))
    if (x + w < 0 || x - w > f.width || at.y + h < 0 || at.y - 34 * unit - h > f.height) return
    ctx.setTransform(scale, 0, 0, scale, (x - left) * scale, (at.y - 34 * unit) * scale)
    ctx.rotate((i % 2 ? 1 : -1) * 0.03)
    castShadow(ctx, f.look.shade, 9, 3, 5, scale * unit)
    ctx.fillStyle = STRIP
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = f.look.ink
    ctx.fillText(name.text, 0, size * 0.06)
  })
}

// `left`: where the canvas starts on the carousel, which is laid out whole.
export function drawPaper(ctx: CanvasRenderingContext2D, f: PaperFrame, scale: number, left = 0) {
  const { look, transform: t, sheets, rect, fit, seed } = f
  const { width, height } = ctx.canvas
  // Shadows and strips keep their share of the frame whatever its size.
  const unit = f.short / 1080
  const px = scale * unit

  const tile = Math.max(32, Math.round(TEXTURE * Math.min(2, px)))
  const paperOnPage = new DOMMatrix()
    .translate((t.x - left) * scale, t.y * scale)
    .rotate(t.rotation)
    .scale((TEXTURE / tile) * px * f.zoom)
  const paper = (target: CanvasRenderingContext2D, color: string, turn: number, drawnWith: DOMMatrix): CanvasPattern | string => {
    const pattern = target.createPattern(paperTile(seed, color, tile, turn), 'repeat')
    pattern?.setTransform(drawnWith.inverse().multiply(paperOnPage))
    return pattern ?? color
  }
  const page = new DOMMatrix()

  ctx.save()
  ctx.setTransform(page)
  ctx.fillStyle = paper(ctx, look.stops[0], 0, page)
  ctx.fillRect(0, 0, width, height)

  if (sheets && rect && fit) {
    const world = 2 ** rect.z * TILE
    const cell = fit.scale / world
    const view = new DOMMatrix()
      .scale(scale)
      .translate(t.x - left, t.y)
      .rotate(t.rotation)
      .scale(t.scaleX, t.scaleY)
      .translate((rect.x0 / 2 ** rect.z - fit.x0) * fit.scale, (rect.y0 / 2 ** rect.z - fit.y0) * fit.scale)
      .scale(cell)
    // The light falls from the top left: the paler sheet shows there as a cut edge.
    const shifted = new DOMMatrix().translate(1.6 * px, 2.2 * px).multiply(view)
    sheets.sheets.forEach((sheet, i) => {
      const color = rampColor(look.stops, (i + 1) / f.layers)
      ctx.setTransform(view)
      ctx.fillStyle = mixHex(color, '#ffffff', 0.45)
      castShadow(ctx, look.shade, 22, 9, 13, px)
      ctx.fill(sheet)
      castShadow(ctx, look.shade, 4, 2, 3, px)
      ctx.fill(sheet)
      ctx.shadowColor = 'transparent'
      ctx.setTransform(shifted)
      ctx.fillStyle = paper(ctx, color, i + 1, shifted)
      ctx.fill(sheet)
    })

    const land = sheets.water && scratchContext(0, width, height)
    const hole = sheets.water && scratchContext(1, width, height)
    if (land && hole && sheets.water) {
      land.fillRect(0, 0, width, height)
      land.globalCompositeOperation = 'destination-out'
      land.setTransform(view)
      land.fill(sheets.water)
      hole.fillStyle = paper(hole, look.water, 40, page)
      hole.fillRect(0, 0, width, height)
      castShadow(hole, look.shade, 9, 4, 6, px)
      hole.drawImage(land.canvas, 0, 0)
      hole.shadowColor = 'transparent'
      hole.globalCompositeOperation = 'destination-in'
      hole.setTransform(view)
      hole.fill(sheets.water)
      ctx.setTransform(page)
      ctx.drawImage(hole.canvas, 0, 0)
    }
  }
  drawNames(ctx, f, scale, left, unit)
  ctx.restore()
}
