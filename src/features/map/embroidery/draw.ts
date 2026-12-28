import { clothPattern } from '../../../core/canvas/cloth'
import { layStitch, type Affine } from '../../../core/canvas/stitches'
import { RING, SCREW, type Circle, type EmbroideryLook } from '../../../core/model/embroidery'
import type { RouteTransform } from '../../../types'
import { mixHex } from '../../../utils/color'
import { rotate } from '../../../utils/geometry'
import { seededRandom } from '../../../utils/math'
import type { EmbroideryFrame } from './frame'
import type { Stitch } from './layout'

// From the card at rest to the canvas: the camera's view of the whole cloth.
export function clothView(rest: RouteTransform, view: RouteTransform, scale: number, left: number): Affine {
  const zoom = view.scaleX / rest.scaleX || 1
  const turn = view.rotation - rest.rotation
  const [i, j] = [rotate(zoom * scale, 0, turn), rotate(0, zoom * scale, turn)]
  const o = rotate(-rest.x * zoom, -rest.y * zoom, turn)
  return { a: i.x, b: i.y, c: j.x, d: j.y, e: (o.x + view.x - left) * scale, f: (o.y + view.y) * scale }
}

function colorOf({ threads }: EmbroideryLook, { thread, shade }: Stitch): string {
  const color = thread === 'tree' ? threads.trees : threads[thread]
  return typeof color === 'string' ? color : color[shade % color.length]
}

const WOOD = { light: ['#a87743', '#f3d3a0'], middle: ['#94632f', '#d3a469'], dark: ['#7b4f24', '#c08d50'], edge: 'rgba(60,34,8,.7)', shade: 'rgba(40,24,6,.5)' } as const

// Canvas shadows are measured in the canvas's own pixels.
function castShadow(ctx: CanvasRenderingContext2D, blur: number, dx: number, dy: number, px: number) {
  ctx.shadowColor = WOOD.shade
  ctx.shadowBlur = blur * px
  ctx.shadowOffsetX = dx * px
  ctx.shadowOffsetY = dy * px
}

function drawRing(ctx: CanvasRenderingContext2D, { x, y, r }: Circle) {
  const circle = (radius: number, from = 0, to = Math.PI * 2) => {
    ctx.beginPath()
    ctx.arc(x, y, radius, from, to)
    ctx.stroke()
  }
  ctx.lineWidth = 1.8
  for (let i = 0; i < RING; i++) {
    const round = Math.sin(((i + 0.5) / RING) * Math.PI)
    const wood = ctx.createLinearGradient(x - r, y - r, x + r, y + r)
    ;(['light', 'middle', 'dark'] as const).forEach((k, n) => wood.addColorStop(n / 2, mixHex(WOOD[k][0], WOOD[k][1], round)))
    ctx.strokeStyle = wood
    circle(r + i + 0.5)
  }
  const random = seededRandom(46)
  ctx.save()
  ctx.globalAlpha = 0.25
  ctx.lineWidth = 0.8
  ctx.strokeStyle = '#5b3715'
  for (let i = 0; i < 46; i++) {
    const from = random() * Math.PI * 2
    circle(r + 3 + random() * (RING - 6), from, from + 0.2 + random() * 0.8)
  }
  ctx.restore()
  ctx.strokeStyle = WOOD.edge
  ctx.lineWidth = 2
  circle(r)
  circle(r + RING)
}

function drawScrew(ctx: CanvasRenderingContext2D, { x, y, r }: Circle, px: number) {
  ctx.save()
  ctx.translate(x, y - r - RING - 2)
  const brass = ctx.createLinearGradient(0, -14, 0, SCREW)
  brass.addColorStop(0, '#f5dd94')
  brass.addColorStop(0.5, '#c4963c')
  brass.addColorStop(1, '#8b6420')
  ctx.fillStyle = brass
  castShadow(ctx, 8, 0, 5, px)
  for (const [bx, by, w, h, round] of [[-40, -14, 26, 38, 5], [14, -14, 26, 38, 5], [-58, -4, 116, 13, 6], [50, -14, 26, 33, 6]]) {
    ctx.beginPath()
    ctx.roundRect(bx, by, w, h, round)
    ctx.fill()
  }
  ctx.restore()
}

// `left`: where the canvas starts on the carousel, which is laid out whole.
export function drawEmbroidery(ctx: CanvasRenderingContext2D, f: EmbroideryFrame, scale: number, left = 0) {
  const { hoop, look, motifs } = f
  const { width, height } = ctx.canvas
  const cloth = clothView(f.rest, f.view, scale, left)
  const px = Math.hypot(cloth.a, cloth.b)
  const onCanvas = (x: number, y: number, r: number) => {
    const cx = cloth.a * x + cloth.c * y + cloth.e
    const cy = cloth.b * x + cloth.d * y + cloth.f
    const reach = r * px
    return cx > -reach && cx < width + reach && cy > -reach && cy < height + reach
  }
  const toCloth = () => ctx.setTransform(cloth.a, cloth.b, cloth.c, cloth.d, cloth.e, cloth.f)

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = clothPattern(ctx, hoop ? look.loose : look.cloth, cloth)
  ctx.fillRect(0, 0, width, height)
  const shown = !hoop || onCanvas(hoop.x, hoop.y, hoop.r + RING * 3)
  if (hoop && shown) {
    toCloth()
    castShadow(ctx, 34, 12, 20, px)
    ctx.fillStyle = WOOD.dark[1]
    ctx.beginPath()
    ctx.arc(hoop.x, hoop.y, hoop.r + RING - 1, 0, Math.PI * 2)
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.beginPath()
    ctx.arc(hoop.x, hoop.y, hoop.r + 1, 0, Math.PI * 2)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = clothPattern(ctx, look.cloth, cloth)
    ctx.fill()
  }

  if (motifs && shown) {
    const [ox, oy] = f.origin
    const m = { ...cloth, e: cloth.a * ox + cloth.c * oy + cloth.e, f: cloth.b * ox + cloth.d * oy + cloth.f }
    ctx.imageSmoothingEnabled = true
    for (const { at, reach, stitches } of motifs) {
      const [x, y] = [at[0] + ox, at[1] + oy]
      if (!onCanvas(x, y, reach + 8) || (hoop && Math.hypot(x - hoop.x, y - hoop.y) + reach > hoop.r - 12)) continue
      for (const s of stitches) layStitch(ctx, m, s.a[0], s.a[1], s.b[0], s.b[1], s.w, colorOf(look, s), s.tone)
    }
  }

  if (hoop && shown) {
    toCloth()
    const dip = ctx.createRadialGradient(hoop.x, hoop.y, Math.max(0, hoop.r - 46), hoop.x, hoop.y, hoop.r)
    dip.addColorStop(0, 'rgba(60,36,8,0)')
    dip.addColorStop(1, look.tone === 'dark' ? 'rgba(6,8,20,.55)' : 'rgba(60,36,8,.42)')
    ctx.fillStyle = dip
    ctx.beginPath()
    ctx.arc(hoop.x, hoop.y, hoop.r + 1, 0, Math.PI * 2)
    ctx.fill()
    drawRing(ctx, hoop)
    drawScrew(ctx, hoop, px)
  }
  ctx.restore()
}
