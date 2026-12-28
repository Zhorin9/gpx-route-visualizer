import { cloud, type EdgeShape } from '../../core/torn/edge'
import { newCanvas } from '../../utils/image'
import { seededRandom } from '../../utils/math'

// Sharp in a file saved at twice the size too.
const SCALE = 2
// Room for the shadow under the edge, and for the light on the picture above it.
const SHADOW_ROOM = 120
const LIGHT_ROOM = 200
const FAR = 6000
const KEPT = 12

interface Band {
  image: HTMLCanvasElement
  x: number
  y: number
  w: number
  h: number
}

export interface BakedEdge {
  // The shadow, the white pulp and its fibres: under the picture.
  paper: Band
  // Light along the bent edge and the picture's thin rim: over it.
  light: Band
  // The picture's side of the tear, in the tear's own coordinates.
  picture: Path2D
}

let pulp: HTMLCanvasElement | null = null

function pulpTile(): HTMLCanvasElement {
  if (pulp) return pulp
  const size = 1024
  const { canvas, ctx } = newCanvas(size, size)
  if (ctx) {
    const random = seededRandom(3)
    const data = ctx.createImageData(size, size)
    for (let i = 0; i < size * size; i++) {
      const v = (cloud((i % size) / 90, Math.floor(i / size) / 90, 3) - 0.5) * 9 + (random() - 0.5) * 7
      data.data[i * 4] = 249 + v
      data.data[i * 4 + 1] = 247 + v
      data.data[i * 4 + 2] = 241 + v
      data.data[i * 4 + 3] = 255
    }
    ctx.putImageData(data, 0, 0)
    ctx.lineCap = 'round'
    for (let i = 0; i < 15000; i++) {
      const x = random() * size
      const y = random() * size
      const a = random() * 6.3
      const l = 8 + random() * 34
      const b = (random() - 0.5) * 1.6
      ctx.strokeStyle = random() < 0.5 ? 'rgba(128,116,98,.075)' : 'rgba(255,255,255,.3)'
      ctx.lineWidth = 0.7 + random() * 1.5
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, x + Math.cos(a + b) * l, y + Math.sin(a + b) * l)
      ctx.stroke()
    }
  }
  pulp = canvas
  return canvas
}

type Offset = (i: number) => [number, number]

function line(u: Float32Array, n: Float32Array, shift?: Offset): Path2D {
  const path = new Path2D()
  for (let i = 0; i < u.length; i++) {
    const [dx, dy] = shift?.(i) ?? [0, 0]
    path.lineTo(u[i] + dx, n[i] + dy)
  }
  return path
}

function filled(u: Float32Array, n: Float32Array, shift?: Offset): Path2D {
  const path = line(u, n, shift)
  path.lineTo(u[u.length - 1], -FAR)
  path.lineTo(u[0], -FAR)
  path.closePath()
  return path
}

// A blur from the canvas's own shadow, cast by a shape drawn off to the side: Safari has no blur filter.
function blurred(ctx: CanvasRenderingContext2D, radius: number, color: string, draw: () => void) {
  const aside = 20000
  ctx.save()
  ctx.shadowColor = color
  ctx.shadowBlur = radius * 2 * SCALE
  ctx.shadowOffsetX = aside * SCALE
  ctx.translate(-aside, 0)
  ctx.fillStyle = ctx.strokeStyle = '#000'
  draw()
  ctx.restore()
}

function band(shape: EdgeShape, top: number, bottom: number, draw: (ctx: CanvasRenderingContext2D) => void): Band {
  const x = -shape.length / 2
  const y = Math.floor(top)
  const w = Math.ceil(shape.length)
  const h = Math.ceil(bottom) - y
  const { canvas, ctx } = newCanvas(w * SCALE, h * SCALE)
  if (ctx) {
    ctx.setTransform(SCALE, 0, 0, SCALE, -x * SCALE, -y * SCALE)
    ctx.lineCap = ctx.lineJoin = 'round'
    draw(ctx)
  }
  return { image: canvas, x, y, w, h }
}

function drawPaper(ctx: CanvasRenderingContext2D, s: EdgeShape) {
  const { u, inner, outer, step, white, lift } = s
  const count = u.length
  // Down the slide, seen from a line that may lie the other way up.
  const down = s.flip ? -1 : 1
  for (const [radius, far, alpha] of [
    [2, 2.5, 0.34],
    [8, 9, 0.24],
    [24, 22, 0.2],
  ]) {
    const shadow = filled(u, outer, (i) => [far * lift[i] * 0.45 * down, far * lift[i] * down])
    blurred(ctx, radius, `rgba(38,28,18,${alpha})`, () => ctx.fill(shadow))
  }

  const random = seededRandom(s.seed + 5)
  for (let i = 0; i < count * 0.2; i++) {
    const k = (random() * count) | 0
    const [x, y] = [u[k], outer[k]]
    const a = Math.PI / 2 + (random() - 0.5) * 2.3
    const l = 1.5 + random() ** 4 * 9
    ctx.strokeStyle = `rgba(250,247,240,${0.3 + random() * 0.5})`
    ctx.lineWidth = 0.35 + random() * 0.55
    ctx.beginPath()
    ctx.moveTo(x, y - 1.5)
    ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, x + Math.cos(a + 0.7) * l, y + Math.sin(a + 0.7) * l)
    ctx.stroke()
  }

  const paper = filled(u, outer)
  ctx.save()
  ctx.clip(paper)
  ctx.fillStyle = ctx.createPattern(pulpTile(), 'repeat') ?? '#f9f7f1'
  ctx.fill(paper)

  const terrace = new Path2D()
  for (let i = 0; i < count; i++) terrace.lineTo(u[i], step[i])
  for (let i = count - 1; i >= 0; i--) terrace.lineTo(u[i], outer[i])
  terrace.closePath()
  ctx.fillStyle = 'rgba(126,112,92,.085)'
  ctx.fill(terrace)
  ctx.lineWidth = 0.8
  ctx.strokeStyle = 'rgba(96,82,62,.2)'
  ctx.stroke(line(u, step, () => [0.5 * down, 0.9 * down]))
  ctx.lineWidth = 0.7
  ctx.strokeStyle = 'rgba(255,255,255,.8)'
  ctx.stroke(line(u, step))

  for (let i = 0; i < count * 0.5; i++) {
    const k = (random() * count) | 0
    if (white[k] < 9) continue
    const y = inner[k] + random() * white[k]
    const a = Math.PI / 2 + (random() - 0.5) * 1.3
    const l = 4 + random() * 13
    ctx.strokeStyle = random() < 0.5 ? 'rgba(112,98,78,.13)' : 'rgba(255,255,255,.5)'
    ctx.lineWidth = 0.5 + random() * 0.5
    ctx.beginPath()
    ctx.moveTo(u[k], y)
    ctx.lineTo(u[k] + Math.cos(a) * l, y + Math.sin(a) * l)
    ctx.stroke()
  }

  const rim = line(u, inner, () => [0.5 * down, 0.8 * down])
  blurred(ctx, 1.2, 'rgba(48,38,26,.42)', () => {
    ctx.lineWidth = 1.8
    ctx.stroke(rim)
  })
  ctx.restore()
}

function drawLight(ctx: CanvasRenderingContext2D, s: EdgeShape, picture: Path2D) {
  ctx.save()
  ctx.clip(picture)
  for (const [away, width, color] of [
    [-62, 74, 'rgba(255,255,255,.085)'],
    [-10, 40, 'rgba(0,0,0,.12)'],
  ] as const) {
    const along = line(s.u, s.base, () => [0, away])
    blurred(ctx, width / 2.4, color, () => {
      ctx.lineWidth = width
      ctx.stroke(along)
    })
  }
  ctx.strokeStyle = 'rgba(255,255,255,.34)'
  ctx.lineWidth = 1.3
  ctx.stroke(line(s.u, s.inner))
  ctx.restore()
}

const baked = new Map<string, BakedEdge>()

// Drawn once for its shape: moving, tilting and every frame of a film only place these images.
export function bakeEdge(shape: EdgeShape): BakedEdge {
  const known = baked.get(shape.key)
  if (known) {
    baked.delete(shape.key)
    baked.set(shape.key, known)
    return known
  }
  const least = (a: Float32Array) => a.reduce((m, v) => Math.min(m, v), Infinity)
  const most = (a: Float32Array) => a.reduce((m, v) => Math.max(m, v), -Infinity)
  const picture = filled(shape.u, shape.inner)
  const edge: BakedEdge = {
    picture,
    paper: band(shape, least(shape.inner) - 12, most(shape.outer) + SHADOW_ROOM, (ctx) => drawPaper(ctx, shape)),
    light: band(shape, Math.min(least(shape.base) - LIGHT_ROOM, least(shape.inner)), most(shape.inner) + 4, (ctx) => drawLight(ctx, shape, picture)),
  }
  if (baked.size >= KEPT) baked.delete(baked.keys().next().value!)
  baked.set(shape.key, edge)
  return edge
}
