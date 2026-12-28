import { Vector3, type PerspectiveCamera } from 'three'
import { toWorld, type Block } from '../data/block'
import { namedAtFirst } from '../data/sights'
import { shortName } from '../data/sightNames'
import { samePlace } from '../../../utils/samePlace'
import type { Prop, TagStyle } from '../looks/look'
import type { Captions, FilmFrame } from '../types'
import { shared, unitOf, type Hung, type Rect } from './boards'
import { grown } from './film'
import { fitted, fontOf } from './lettering'

const FONT = 23
const MAX_NAME = 300
const BEAK = 9
const GAP = 4
// Tried in turn: over the sight and under it, held by the middle, then by a side; at last a little farther off.
const HELD = [0.5, 0.3, 0.7, 0.1, 0.9]
const FARTHER = [1, 2.4]
const SMALLER = [1, 0.88, 0.76]

interface At {
  x: number
  y: number
}

export interface Pointed {
  w: number
  h: number
  // The top of the sight and the ground in front of it.
  top: At
  foot: At
}

export interface PlacedTag extends Rect {
  tip: At
  under: boolean
}

export interface Around {
  // Never covered.
  taken: readonly Rect[]
  picture: { w: number; h: number }
  // The ride, x, y, x, y…
  ride: ArrayLike<number>
  // The other sights: better not covered.
  sights: readonly Rect[]
  u: number
}

function rideIn({ x, y, w, h }: Rect, ride: ArrayLike<number>, thick: number) {
  let count = 0
  for (let i = 0; i < ride.length; i += 2) if (ride[i] > x - thick && ride[i] < x + w + thick && ride[i + 1] > y - thick && ride[i + 1] < y + h + thick) count++
  return count
}

// Where the beak grows out of the plate.
function beakAt({ x, w }: Rect, tip: At, u: number) {
  const r = 4 * u
  const half = Math.min(6.5 * u, w / 2 - r)
  return { r, half, at: Math.min(x + w - r - half, Math.max(x + r + half, tip.x)) }
}

export function beakOf(tag: PlacedTag, u: number): Rect {
  const { half, at } = beakAt(tag, tag.tip, u)
  const [left, right] = [Math.min(tag.tip.x, at - half), Math.max(tag.tip.x, at + half)]
  const y = tag.under ? tag.tip.y : tag.y + tag.h
  return { x: left, y, w: right - left, h: (tag.under ? tag.y : tag.tip.y) - y }
}

// Null where it could only cover something that has to be read.
export function placeTag({ w, h, top, foot }: Pointed, { taken, picture, ride, sights, u }: Around): PlacedTag | null {
  let best: PlacedTag | null = null
  let least = Infinity
  let tried = 0
  for (const far of FARTHER) {
    for (const under of [false, true]) {
      const tip = under ? foot : top
      for (const held of HELD) {
        tried++
        const at = { x: tip.x - w * held, y: under ? tip.y + BEAK * u * far : tip.y - BEAK * u * far - h, w, h }
        const edge = GAP * u
        if (at.x < edge || at.y < edge || at.x + w > picture.w - edge || at.y + h > picture.h - edge) continue
        const wide = { x: at.x - edge, y: at.y - edge, w: w + edge * 2, h: h + edge * 2 }
        const placed = { ...at, tip, under }
        const beak = beakOf(placed, u)
        if (taken.some((t) => shared(wide, t) > 0 || shared(beak, t) > 0)) continue
        const cost = rideIn(at, ride, 4 * u) * 100 + sights.reduce((sum, s) => sum + shared(at, s), 0) / (w * h) + tried * 0.01
        if (cost < least) {
          least = cost
          best = placed
        }
      }
    }
  }
  return best
}

interface Standing {
  text: string
  top: At
  foot: At
  half: number
  // In the model.
  x: number
  z: number
}

type Lettered = PlacedTag & { name: string; size: number; of: number }

function nearestShare(line: Float32Array, { x, z }: Pick<Standing, 'x' | 'z'>): number {
  let best = 0
  let least = Infinity
  for (let i = 0; i < line.length; i += 2) {
    const d = (line[i] - x) ** 2 + (line[i + 1] - z) ** 2
    if (d < least) [least, best] = [d, i]
  }
  return best / Math.max(1, line.length - 2)
}

// Small dark plates that point at the sights. Drawn over the finished picture, after the boards and clear of them.
export class Tags {
  private captions: Captions | null = null
  private clear?: Rect
  private all: Standing[] = []
  // The captions of a film's last view, in units of their size, with the share of the ride that passes closest.
  private home: { of: number; share: number; dx: number; dy: number; w: number; h: number; name: string; size: number; under: boolean }[] = []
  private smaller = 1

  // True when it is something new.
  set(captions: Captions | null, clear?: Rect): boolean {
    const same = captions?.choices === this.captions?.choices && captions?.size === this.captions?.size && clear === this.clear
    this.captions = captions
    this.clear = clear
    return !same
  }

  look(camera: PerspectiveCamera, block: Block, props: readonly Prop[], heightAt: (x: number, z: number) => number) {
    this.all = []
    const { captions } = this
    if (!captions) return
    const project = (x: number, y: number, z: number): At => {
      const p = new Vector3(x, y, z).project(camera)
      return { x: p.x / 2 + 0.5, y: 0.5 - p.y / 2 }
    }
    const towards = new Vector3(camera.position.x, 0, camera.position.z).normalize()
    for (const { sight, x, z, tall, wide } of props) {
      if (!sight) continue
      const at = { ...sight, ...toWorld(block, sight.x, sight.z) }
      const choice = captions.choices.find((c) => samePlace(c, at))
      const y = heightAt(x, z)
      const side = project(x + towards.z * wide * 0.6, y, z - towards.x * wide * 0.6)
      const top = project(x, y + tall, z)
      this.all.push({
        text: (choice?.labelled ?? namedAtFirst(sight)) ? choice?.text?.trim() || shortName(sight.name) : '',
        top,
        foot: project(x + towards.x * wide * 0.7, y, z + towards.z * wide * 0.7),
        half: Math.abs(side.x - top.x),
        x,
        z,
      })
    }
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, zoom: number, boards: { hung: readonly Hung[]; smaller: number }, ride: Float32Array, style: TagStyle) {
    const { u, tags } = this.layOut(ctx, w, h, zoom, boards, ride)
    this.paint(ctx, tags.map((tag) => ({ tag, u })), style)
  }

  private paint(ctx: CanvasRenderingContext2D, all: readonly { tag: Lettered; u: number }[], style: TagStyle) {
    if (!this.captions) return
    ctx.save()
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'center'
    for (const { tag, u } of all) this.drawOne(ctx, tag, u, this.captions, style)
    ctx.restore()
  }

  // `line`: x, z of the ride.
  settle(ctx: CanvasRenderingContext2D, w: number, h: number, zoom: number, boards: { hung: readonly Hung[]; smaller: number }, ride: Float32Array, line: Float32Array) {
    const { u, tags } = this.layOut(ctx, w, h, zoom, boards, ride)
    this.smaller = u / (unitOf(w, h, zoom) * (this.captions?.size ?? 1))
    this.home = tags.map(({ x, y, w, h, tip, under, name, size, of }) => ({ of, under, name, share: nearestShare(line, this.all[of]), dx: (x - tip.x) / u, dy: (y - tip.y) / u, w: w / u, h: h / u, size: size / u }))
  }

  drawFilm(ctx: CanvasRenderingContext2D, w: number, h: number, frame: { w: number; h: number }, zoom: number, style: TagStyle, film: FilmFrame) {
    if (!this.captions) return
    const usual = unitOf(frame.w, frame.h, zoom) * this.captions.size * this.smaller
    const standing = this.home.flatMap(({ of, share, dx, dy, w: wide, h: tall, name, size, under }) => {
      const u = usual * grown(film.since(share), false, film)
      const at = this.all[of]
      if (u < usual * 0.02 || !at) return []
      const tip = { x: (under ? at.foot.x : at.top.x) * w, y: (under ? at.foot.y : at.top.y) * h }
      return [{ u, tag: { of, tip, under, name, size: size * u, x: tip.x + dx * u, y: tip.y + dy * u, w: wide * u, h: tall * u } }]
    })
    this.paint(ctx, standing, style)
  }

  private layOut(ctx: CanvasRenderingContext2D, w: number, h: number, zoom: number, { hung, smaller }: { hung: readonly Hung[]; smaller: number }, ride: Float32Array): { u: number; tags: Lettered[] } {
    const { captions, clear } = this
    const seen = this.all.map((s, of) => ({ ...s, of })).filter(({ top, foot }) => top.x > 0 && top.x < 1 && foot.y > 0 && top.y < 1)
    if (!captions || !seen.some((s) => s.text)) return { u: unitOf(w, h, zoom) * (captions?.size ?? 1), tags: [] }
    const on = ({ x, y }: At) => ({ x: x * w, y: y * h })
    const line = new Float32Array(Math.ceil(ride.length / 4) * 2)
    for (let i = 0; i < line.length; i += 2) line.set([ride[i * 2] * w, ride[i * 2 + 1] * h], i)
    const bodies = seen.map((s): Rect => ({ x: (s.top.x - s.half) * w, y: s.top.y * h, w: s.half * 2 * w, h: Math.max(0, s.foot.y - s.top.y) * h }))
    const kept: Rect[] = [...hung, ...(clear ? [{ x: clear.x * w, y: clear.y * h, w: clear.w * w, h: clear.h * h }] : [])]
    const named = seen.map((s, i) => ({ ...s, i })).filter((s) => s.text)
    ctx.save()
    let best: { u: number; tags: Lettered[] } = { u: unitOf(w, h, zoom) * captions.size, tags: [] }
    for (const less of SMALLER) {
      const u = unitOf(w, h, zoom) * captions.size * smaller * less
      const tags: typeof best.tags = []
      for (const s of named) {
        const { name, size, width } = fitted(ctx, s.text, captions.font, FONT * u, MAX_NAME * u)
        const tag = placeTag(
          { w: width + 22 * u, h: size + 14 * u, top: on(s.top), foot: on(s.foot) },
          { taken: [...kept, ...tags.flatMap((t) => [t, beakOf(t, u)])], picture: { w, h }, ride: line, sights: bodies.filter((_, k) => k !== s.i), u },
        )
        if (tag) tags.push({ ...tag, name, size, of: s.of })
      }
      if (tags.length > best.tags.length) best = { u, tags }
      if (tags.length === named.length) break
    }
    ctx.restore()
    return best
  }

  private drawOne(ctx: CanvasRenderingContext2D, tag: PlacedTag & { name: string; size: number }, u: number, { font }: Captions, style: TagStyle) {
    const { x, y, w, h, tip, under, name, size } = tag
    const { r, half, at } = beakAt(tag, tip, u)
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    if (under) {
      ctx.lineTo(at - half, y)
      ctx.lineTo(tip.x, tip.y)
      ctx.lineTo(at + half, y)
    }
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    if (!under) {
      ctx.lineTo(at + half, y + h)
      ctx.lineTo(tip.x, tip.y)
      ctx.lineTo(at - half, y + h)
    }
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
    ctx.shadowColor = style.shade
    ctx.shadowBlur = 9 * u
    ctx.shadowOffsetX = -2 * u
    ctx.shadowOffsetY = 4 * u
    ctx.fillStyle = style.plate
    ctx.fill()
    ctx.shadowColor = 'transparent'
    ctx.strokeStyle = style.edge
    ctx.lineWidth = 1.2 * u
    ctx.stroke()
    ctx.font = fontOf(font, size)
    ctx.fillStyle = style.ink
    ctx.fillText(name, x + w / 2, y + h / 2 + size * 0.34)
  }
}
