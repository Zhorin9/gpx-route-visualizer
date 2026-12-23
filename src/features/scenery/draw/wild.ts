import { contrastRatio } from '../../../utils/color'
import { seededRandom } from '../../../utils/math'
import type { SceneryData } from '../../../core/model/sceneryBands'
import { placeBeasts, type Beast, type BeastArea, type Face } from '../model/beasts'
import type { BeastColors, CupColors, PlanetColors } from '../../../core/model/sceneryColors'
import { CUP_RINGS, PLANET_RINGS, ringHeights, type Ring } from '../model/ring'

type Ctx = CanvasRenderingContext2D

export interface Circle {
  x: number
  y: number
  r: number
}

function dot(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function onRing({ x, y, r }: Circle, ring: Ring, height: number, at: number): [number, number] {
  const reach = (ring.inner + height * ring.rise) * r
  const angle = at * Math.PI * 2
  return [x + reach * Math.sin(angle), y - reach * Math.cos(angle)]
}

function drawRing(ctx: Ctx, data: SceneryData, circle: Circle, ring: Ring, color: string) {
  const heights = ringHeights(data.whole, data.low, data.span, ring.soft)
  ctx.beginPath()
  heights.forEach((height, i) => ctx.lineTo(...onRing(circle, ring, height, i / heights.length)))
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

export function drawPlanet(ctx: Ctx, data: SceneryData, colors: PlanetColors, circle: Circle) {
  PLANET_RINGS.forEach((ring, i) => drawRing(ctx, data, circle, ring, colors.rings[i]))
  const route = PLANET_RINGS[PLANET_RINGS.length - 1]
  const heights = ringHeights(data.whole, data.low, data.span)
  for (const at of data.starts) {
    const [x, y] = onRing(circle, route, heights[Math.round(at * (heights.length - 1))], at)
    dot(ctx, x, y, circle.r * 0.036, colors.rings[2])
  }
}

export function drawCup(ctx: Ctx, data: SceneryData, colors: CupColors, circle: Circle) {
  const { x, y, r } = circle
  // The measures below are for a saucer 440 in radius.
  const k = r / 440
  dot(ctx, x, y + 14 * k, r, colors.shadow)
  dot(ctx, x, y, 434 * k, colors.saucer)
  ctx.strokeStyle = colors.trim
  ctx.lineWidth = 7 * k
  ctx.beginPath()
  ctx.arc(x, y, 404 * k, 0, Math.PI * 2)
  ctx.stroke()
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate((-38 * Math.PI) / 180)
  ctx.strokeStyle = colors.cup
  ctx.lineWidth = 42 * k
  ctx.beginPath()
  ctx.roundRect(290 * k, -62 * k, 206 * k, 124 * k, 62 * k)
  ctx.stroke()
  ctx.restore()
  dot(ctx, x, y + 12 * k, 352 * k, colors.cupShadow)
  dot(ctx, x, y, 346 * k, colors.cup)
  dot(ctx, x, y, 312 * k, colors.coffee)
  CUP_RINGS.forEach((ring, i) => drawRing(ctx, data, circle, ring, colors.foam[i]))
}

const PUPIL = '#120c24'

function fur(ctx: Ctx, { contour }: Beast, h: number, u: number, random: () => number) {
  const first = contour[0]
  const last = contour[contour.length - 1]
  const under = h + 20 * u
  const side = (from: { x: number; y: number }, out: number) =>
    Array.from({ length: 9 }, (_, k) => ({ x: from.x + out * Math.sin((k / 8) * (Math.PI / 2)), y: from.y + ((under - from.y) * k) / 8 }))
  const line = [...side(first, -26 * u).reverse(), ...contour.slice(1), ...side(last, 26 * u).slice(1)]
  ctx.beginPath()
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]
    const b = line[i]
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const nx = (b.y - a.y) / length
    const ny = -(b.x - a.x) / length
    const tufts = Math.max(1, Math.round(length / (12 * u)))
    for (let k = 0; k < tufts; k++) {
      const x = a.x + ((b.x - a.x) * k) / tufts
      const y = a.y + ((b.y - a.y) * k) / tufts
      const long = (20 + random() * 26) * u
      ctx.lineTo(x - nx * 8 * u, y - ny * 8 * u)
      ctx.lineTo(x + nx * long + (random() * 10 - 5) * u, y + ny * long)
    }
  }
  ctx.closePath()
  ctx.fill()

  ctx.beginPath()
  const width = last.x - first.x
  for (let i = 0; i < width / (7 * u); i++) {
    const t = 0.06 + random() * 0.88
    const x = first.x + t * width
    const y = contour[Math.round(t * (contour.length - 1))].y + (30 + random() * 390) * u
    ctx.moveTo(x, y)
    ctx.lineTo(x + (random() * 12 - 6) * u, y + (14 + random() * 14) * u)
  }
  ctx.lineWidth = 4 * u
  ctx.lineCap = 'round'
  ctx.stroke()
}

function drawFace(ctx: Ctx, face: Face, color: string, u: number) {
  const { r, eyes, look, y } = face
  for (let i = 0; i < eyes; i++) {
    const x = face.x + (i - (eyes - 1) / 2) * r * 2.06
    dot(ctx, x, y, r, '#ffffff')
    const px = x + look[0] * r * 0.42
    const py = y + look[1] * r * 0.42
    dot(ctx, px, py, r * 0.46, PUPIL)
    dot(ctx, px + r * 0.16, py - r * 0.16, r * 0.13, '#ffffff')
    if (!face.sleepy) continue
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y - r * 0.05, r * 1.05, Math.PI, 0)
    ctx.fill()
    ctx.strokeStyle = PUPIL
    ctx.lineWidth = r * 0.12
    ctx.beginPath()
    ctx.moveTo(x - r, y - r * 0.05)
    ctx.lineTo(x + r, y - r * 0.05)
    ctx.stroke()
  }
  if (!face.smile) return
  const half = r * (eyes === 1 ? 1.3 : eyes * 0.95)
  const mouth = y + r + 22 * u
  // A dark mouth would vanish on dark fur.
  ctx.fillStyle = contrastRatio(color, PUPIL) < 2 ? '#ff8ac6' : PUPIL
  ctx.beginPath()
  ctx.moveTo(face.x - half, mouth)
  ctx.quadraticCurveTo(face.x, mouth + 30 * u, face.x + half, mouth)
  ctx.quadraticCurveTo(face.x, mouth + 105 * u, face.x - half, mouth)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  for (const tooth of [-0.42, 0.24]) {
    const x = face.x + half * tooth
    ctx.beginPath()
    ctx.moveTo(x, mouth + 12 * u)
    ctx.lineTo(x + 13 * u, mouth + 36 * u)
    ctx.lineTo(x + 27 * u, mouth + 13 * u)
    ctx.fill()
  }
}

export function drawBeasts(ctx: Ctx, data: SceneryData, colors: BeastColors, area: BeastArea, h: number) {
  const u = area.unit / 1080
  const random = seededRandom(area.seed + 401)
  placeBeasts(data, area).forEach((beast, i) => {
    const color = colors.beasts[i % colors.beasts.length]
    ctx.fillStyle = color
    ctx.strokeStyle = colors.hair[i % colors.hair.length]
    fur(ctx, beast, h, u, random)
    if (beast.face) drawFace(ctx, beast.face, color, u)
  })
}
