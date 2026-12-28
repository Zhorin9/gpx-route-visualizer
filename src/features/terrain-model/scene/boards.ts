import { Vector3, type PerspectiveCamera } from 'three'
import { mercatorX, mercatorY, type LatLon } from '../../../utils/gpx'
import { coverLayout } from '../../../utils/image'
import { clamp } from '../../../utils/math'
import { toModel, type Block } from '../data/block'
import type { BoardStyle } from '../looks/look'
import type { Board } from '../types'

const FONT = 30
const MAX_NAME = 330
const PHOTO = 158
const FRAME = 9
const POST = 62
// Tried in turn until a board covers no other: taller posts, and hung by the middle or by either end.
const TALLER = [1, 0.6, 1.5, 2, 2.6, 3.2, 4, 5, 6]
const HUNG = [0.5, 0.14, 0.86, 0.32, 0.68, 0.05, 0.95]
const THICK = 6.5
// Where even that leaves one behind another, all of them get smaller.
const SMALLER = [1, 0.9, 0.8, 0.7]

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

// A board that already hangs, with the foot of its post.
interface Hung extends Rect {
  foot?: { x: number; y: number }
}

const ROUNDS = 4

interface Placed extends Rect {
  board: Board
  foot: { x: number; y: number }
  name: string
  size: number
}

const shared = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

const postOf = ({ y, h, foot }: Hung, thick: number): Rect => (foot ? { x: foot.x - thick / 2, y: y + h, w: thick, h: Math.max(0, foot.y - y - h) } : { x: 0, y: 0, w: 0, h: 0 })

// The post of a nearer board is drawn over a farther one.
function crossed(a: Hung, b: Hung, thick: number) {
  const [near, far] = (a.foot?.y ?? 0) > (b.foot?.y ?? 0) ? [a, b] : [b, a]
  return shared(postOf(near, thick), far)
}

// Of the boards that hide a part of one another or stand in the part kept clear.
export function covered(all: readonly Hung[], thick: number, clear?: Rect): number {
  return all.reduce((sum, a, i) => sum + (clear ? shared(a, clear) : 0) + all.slice(i + 1).reduce((s, b) => s + shared(a, b) + crossed(a, b, thick), 0), 0)
}

const fontOf = ({ font }: Board, size: number) => `${font.weight} ${size}px "${font.family}", sans-serif`

export function modelPlace(block: Block, { lat, lon }: LatLon): [number, number] {
  const x = mercatorX(lon)
  return toModel(block, x + Math.round(block.cx - x), mercatorY(lat))
}

// The first free place for a board of this size; the least covered one where there is none.
export function hang(foot: { x: number; y: number }, { w, h }: { w: number; h: number }, post: number, gap: number, taken: readonly Hung[], picture: { w: number; h: number }, clear?: Rect, thick = 0): Rect {
  let best: Rect | null = null
  let least = Infinity
  for (const taller of TALLER) {
    for (const side of HUNG) {
      const at = { x: foot.x - w * side, y: foot.y - post * taller - h, w, h }
      const wide = { x: at.x - gap, y: at.y - gap, w: w + gap * 2, h: h + gap * 2 }
      const out = w * h - shared(at, { x: gap, y: gap, w: picture.w - gap * 2, h: picture.h - gap * 2 })
      const cost = out * 2 + (clear ? shared(wide, clear) * 3 : 0) + taken.reduce((sum, t) => sum + shared(wide, t) + 4 * crossed({ ...at, foot }, t, thick), 0)
      if (cost < least - 1) {
        least = cost
        best = at
      }
      if (least <= 0) return best!
    }
  }
  return best!
}

// Boards on posts along the ride. Like the ride they are drawn over the finished picture: always sharp and facing the viewer.
export class Boards {
  private list: readonly Board[] = []
  private size = 1
  private clear?: Rect
  private feet: { x: number; y: number }[] = []

  set(list: readonly Board[], size: number, clear?: Rect) {
    this.clear = clear
    this.list = list
    this.size = size
  }

  look(camera: PerspectiveCamera, block: Block, heightAt: (x: number, z: number) => number) {
    this.feet = this.list.map((board) => {
      const [x, z] = modelPlace(block, board)
      if (Math.abs(x) > block.hx || Math.abs(z) > block.hz) return { x: NaN, y: NaN }
      const p = new Vector3(x, heightAt(x, z), z).project(camera)
      return { x: p.x / 2 + 0.5, y: 0.5 - p.y / 2 }
    })
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, zoom: number, style: BoardStyle) {
    if (!this.list.length) return
    const usual = (Math.min(w, h * 0.8) / 1080) * this.size * clamp(zoom, 0.6, 5) ** 0.3
    ctx.save()
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'center'
    ctx.imageSmoothingQuality = 'high'
    let best = { placed: [] as Placed[], u: usual, hidden: Infinity }
    for (const smaller of SMALLER) {
      const u = usual * smaller
      const placed = this.arrange(ctx, w, h, u)
      const hidden = covered(placed, THICK * u, this.clearOn(w, h))
      if (hidden < best.hidden) best = { placed, u, hidden }
      if (hidden < 1) break
    }
    for (const p of best.placed.reverse()) this.drawOne(ctx, p, best.u, style)
    ctx.restore()
  }

  private clearOn = (w: number, h: number) => this.clear && { x: this.clear.x * w, y: this.clear.y * h, w: this.clear.w * w, h: this.clear.h * h }

  // The nearest comes first.
  private arrange(ctx: CanvasRenderingContext2D, w: number, h: number, u: number): Placed[] {
    const placed: Placed[] = []
    const clear = this.clearOn(w, h)
    // The nearest first: they get the short posts, and the posts of the farther ones pass behind them.
    const standing = this.list.map((board, i) => ({ board, foot: { x: this.feet[i].x * w, y: this.feet[i].y * h } })).sort((a, b) => b.foot.y - a.foot.y)
    for (const { board, foot } of standing) {
      if (!(foot.x >= 0 && foot.x <= w && foot.y >= 0 && foot.y <= h)) continue
      const { name, size, width } = this.fitName(ctx, board, u)
      const box = board.photo ? { w: Math.max(PHOTO * u, width) + FRAME * 2 * u, h: (PHOTO + FRAME * 2) * u + (name ? size * 1.45 : 0) } : { w: width + 30 * u, h: size + 22 * u }
      placed.push({ board, foot, name, size, ...hang(foot, box, POST * u, 8 * u, placed, { w, h }, clear, THICK * u) })
    }
    // One that came early may have taken the only free place of a later one.
    for (let round = 0; round < ROUNDS; round++) {
      for (const [i, p] of placed.entries()) Object.assign(p, hang(p.foot, p, POST * u, 8 * u, placed.filter((_, k) => k !== i), { w, h }, clear, THICK * u))
    }
    return placed
  }

  private fitName(ctx: CanvasRenderingContext2D, board: Board, u: number) {
    let name = board.name?.trim() ?? ''
    if (!name) return { name, size: 0, width: 0 }
    const most = (board.photo ? PHOTO * 1.35 : MAX_NAME) * u
    const wide = (size: number, text = name) => {
      ctx.font = fontOf(board, size)
      return ctx.measureText(text).width
    }
    const size = FONT * u * clamp(most / wide(FONT * u), 0.72, 1)
    if (wide(size) > most) {
      while (name.length > 1 && wide(size, `${name}…`) > most) name = name.slice(0, -1).trimEnd()
      name += '…'
    }
    return { name, size, width: wide(size) }
  }

  private drawOne(ctx: CanvasRenderingContext2D, { board, foot, name, size, x, y, w, h }: Placed, u: number, style: BoardStyle) {
    const plate = (dx: number, dy: number, colour: string) => {
      ctx.fillStyle = colour
      ctx.beginPath()
      ctx.roundRect(x + dx, y + dy, w, h, 5 * u)
      ctx.fill()
    }
    ctx.fillStyle = style.shade
    ctx.beginPath()
    ctx.ellipse(foot.x - 5 * u, foot.y + 1 * u, 13 * u, 5 * u, 0, 0, 7)
    ctx.fill()
    const thick = THICK * u
    ctx.fillStyle = style.post
    ctx.fillRect(foot.x - thick / 2, y + h / 2, thick, foot.y - y - h / 2)
    ctx.fillStyle = style.postDark
    ctx.fillRect(foot.x - thick / 2, y + h / 2, thick * 0.35, foot.y - y - h / 2)
    ctx.shadowColor = style.shade
    ctx.shadowBlur = 14 * u
    ctx.shadowOffsetX = -4 * u
    ctx.shadowOffsetY = 7 * u
    plate(-1.5 * u, 3.5 * u, style.edge)
    ctx.shadowColor = 'transparent'
    plate(0, 0, style.plate)
    if (board.photo) {
      const { image, width, height, zoom, offsetX, offsetY } = board.photo
      const [bw, bh] = [w - FRAME * 2 * u, PHOTO * u]
      const at = coverLayout(width, height, bw, bh, zoom, offsetX * bw, offsetY * bh)
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(x + FRAME * u, y + FRAME * u, bw, bh, 2 * u)
      ctx.clip()
      ctx.drawImage(image, x + FRAME * u + at.x, y + FRAME * u + at.y, at.width, at.height)
      ctx.restore()
    }
    if (!name) return
    ctx.font = fontOf(board, size)
    ctx.fillStyle = style.ink
    ctx.fillText(name, x + w / 2, board.photo ? y + h - FRAME * u - size * 0.24 : y + h / 2 + size * 0.34)
  }
}
