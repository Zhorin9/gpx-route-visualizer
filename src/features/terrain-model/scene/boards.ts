import { Vector3, type PerspectiveCamera } from 'three'
import { mercatorX, mercatorY, type LatLon } from '../../../utils/gpx'
import { coverLayout } from '../../../utils/image'
import { clamp } from '../../../utils/math'
import { toModel, type Block } from '../data/block'
import type { BoardStyle } from '../looks/look'
import type { Board, FilmFrame } from '../types'
import { grown, mix } from './film'
import { fitted, fontOf } from './lettering'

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
export interface Hung extends Rect {
  foot?: { x: number; y: number }
}

const ROUNDS = 4
// While the camera follows the ride every board stands straight over its foot.
const FILM_POST = 92

interface Placed extends Rect {
  board: Board
  foot: { x: number; y: number }
  name: string
  size: number
}

// One dot of a picture 1080 wide, a little larger from close by.
export const unitOf = (w: number, h: number, zoom: number) => (Math.min(w, h * 0.8) / 1080) * clamp(zoom, 0.6, 5) ** 0.3

export const shared = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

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
  // How the boards hang at the end of a film, in units of their size.
  private home = new Map<Board, { dx: number; dy: number }>()
  private smaller = 1

  // True when it is something new.
  set(list: readonly Board[], size: number, clear?: Rect): boolean {
    const same = list === this.list && size === this.size && clear === this.clear
    this.clear = clear
    this.list = list
    this.size = size
    return !same
  }

  look(camera: PerspectiveCamera, block: Block, heightAt: (x: number, z: number) => number) {
    this.feet = this.list.map((board) => {
      const [x, z] = modelPlace(block, board)
      if (Math.abs(x) > block.hx || Math.abs(z) > block.hz) return { x: NaN, y: NaN }
      const p = new Vector3(x, heightAt(x, z), z).project(camera)
      return { x: p.x / 2 + 0.5, y: 0.5 - p.y / 2 }
    })
  }

  // Where they hang, and how much smaller than usual they had to be.
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, zoom: number, style: BoardStyle): { hung: readonly Hung[]; smaller: number } {
    const { placed, u, smaller } = this.layOut(ctx, w, h, zoom)
    this.paint(ctx, placed.map((p) => ({ p, u })).reverse(), style)
    return { hung: placed, smaller }
  }

  private paint(ctx: CanvasRenderingContext2D, all: readonly { p: Placed; u: number }[], style: BoardStyle) {
    ctx.save()
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'center'
    ctx.imageSmoothingQuality = 'high'
    for (const { p, u } of all) this.drawOne(ctx, p, u, style)
    ctx.restore()
  }

  // The last view of a film, so that on the way there nothing has to change its place.
  settle(ctx: CanvasRenderingContext2D, w: number, h: number, zoom: number): { hung: readonly Hung[]; smaller: number } {
    const { placed, u, smaller } = this.layOut(ctx, w, h, zoom)
    this.home = new Map(placed.map((p) => [p.board, { dx: (p.x - p.foot.x) / u, dy: (p.y - p.foot.y) / u }]))
    this.smaller = smaller
    return { hung: placed, smaller }
  }

  drawFilm(ctx: CanvasRenderingContext2D, w: number, h: number, frame: { w: number; h: number }, zoom: number, style: BoardStyle, film: FilmFrame) {
    const usual = unitOf(frame.w, frame.h, zoom) * this.size * this.smaller
    const standing = this.list.flatMap((board, i) => {
      const home = this.home.get(board)
      // One with no room in the last view leaves before it comes.
      const u = usual * grown(film.boards[i] ?? -1, !!board.photo, { ...film, home: home ? film.home : 0 }) * (home ? 1 : film.near)
      const foot = { x: this.feet[i].x * w, y: this.feet[i].y * h }
      if (u < usual * 0.02 || Number.isNaN(foot.x)) return []
      const { name, size, box } = this.boxOf(ctx, board, usual)
      const k = u / usual
      const straight = { dx: -box.w / usual / 2, dy: -FILM_POST - box.h / usual }
      const at = home ?? straight
      const p: Placed = { board, foot, name, size: size * k, w: box.w * k, h: box.h * k, x: foot.x + mix(at.dx, straight.dx, film.near) * u, y: foot.y + mix(at.dy, straight.dy, film.near) * u }
      return [{ p, u }]
    })
    this.paint(ctx, standing.sort((a, b) => a.p.foot.y - b.p.foot.y), style)
  }

  private boxOf(ctx: CanvasRenderingContext2D, board: Board, u: number) {
    const { name, size, width } = fitted(ctx, board.name ?? '', board.font, FONT * u, (board.photo ? PHOTO * 1.35 : MAX_NAME) * u)
    const box = board.photo ? { w: Math.max(PHOTO * u, width) + FRAME * 2 * u, h: (PHOTO + FRAME * 2) * u + (name ? size * 1.45 : 0) } : { w: width + 30 * u, h: size + 22 * u }
    return { name, size, box }
  }

  private layOut(ctx: CanvasRenderingContext2D, w: number, h: number, zoom: number): { placed: Placed[]; u: number; smaller: number } {
    const usual = unitOf(w, h, zoom) * this.size
    if (!this.list.length) return { placed: [], u: usual, smaller: 1 }
    ctx.save()
    let best = { placed: [] as Placed[], u: usual, hidden: Infinity }
    for (const smaller of SMALLER) {
      const u = usual * smaller
      const placed = this.arrange(ctx, w, h, u)
      const hidden = covered(placed, THICK * u, this.clearOn(w, h))
      if (hidden < best.hidden) best = { placed, u, hidden }
      if (hidden < 1) break
    }
    ctx.restore()
    return { placed: best.placed, u: best.u, smaller: best.u / usual }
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
      const { name, size, box } = this.boxOf(ctx, board, u)
      placed.push({ board, foot, name, size, ...hang(foot, box, POST * u, 8 * u, placed, { w, h }, clear, THICK * u) })
    }
    // One that came early may have taken the only free place of a later one.
    for (let round = 0; round < ROUNDS; round++) {
      for (const [i, p] of placed.entries()) Object.assign(p, hang(p.foot, p, POST * u, 8 * u, placed.filter((_, k) => k !== i), { w, h }, clear, THICK * u))
    }
    return placed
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
    ctx.font = fontOf(board.font, size)
    ctx.fillStyle = style.ink
    ctx.fillText(name, x + w / 2, board.photo ? y + h - FRAME * u - size * 0.24 : y + h / 2 + size * 0.34)
  }
}
