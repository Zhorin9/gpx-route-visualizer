import { Vector3, type PerspectiveCamera } from 'three'
import type { RouteStyle } from '../looks/look'
import type { FilmFrame } from '../types'

const BASE_WIDTH = 7 / 1080
const STEP = 0.007
// A few dots lost behind a small bump would only fray the line.
const MIN_HIDDEN = 5

const BEND = 0.0065

// The same number of points, moved onto straight pieces between the few corners that matter.
export function bent(line: Float32Array): Float32Array {
  const out = line.slice()
  const pieces = [[0, line.length / 2 - 1]]
  while (pieces.length) {
    const [a, b] = pieces.pop()!
    const [ax, az, dx, dz] = [line[a * 2], line[a * 2 + 1], line[b * 2] - line[a * 2], line[b * 2 + 1] - line[a * 2 + 1]]
    const len = dx * dx + dz * dz
    const along = (i: number) => (len ? Math.min(1, Math.max(0, ((line[i * 2] - ax) * dx + (line[i * 2 + 1] - az) * dz) / len)) : 0)
    let far = 0
    let at = 0
    for (let i = a + 1; i < b; i++) {
      const t = along(i)
      const d = Math.hypot(line[i * 2] - ax - dx * t, line[i * 2 + 1] - az - dz * t)
      if (d > far) [far, at] = [d, i]
    }
    if (far > BEND) pieces.push([a, at], [at, b])
    else for (let i = a + 1; i < b; i++) out.set([ax + dx * ((i - a) / (b - a)), az + dz * ((i - a) / (b - a))], i * 2)
  }
  return out
}

// The ride is drawn over the finished picture: always sharp, never lost behind a hill, and moving it on doesn't light the land again.
export class RouteLine {
  private readonly line: Float32Array
  private readonly heightAt: (x: number, z: number) => number
  private readonly top: number
  // x, y in parts of the picture.
  readonly screen: Float32Array
  private readonly open: Uint8Array
  // Where the straight pieces of a ribbon end.
  private readonly bends: number[] = [0]

  constructor(line: Float32Array, heightAt: (x: number, z: number) => number, top: number) {
    this.line = line
    this.heightAt = heightAt
    this.top = top
    this.screen = new Float32Array((line.length / 3) * 2)
    this.open = new Uint8Array(line.length / 3)
    const way = (i: number) => Math.atan2(line[i * 3 + 5] - line[i * 3 + 2], line[i * 3 + 3] - line[i * 3])
    for (let i = 1; i < this.open.length - 1; i++) if (Math.cos(way(i) - way(i - 1)) < 0.999) this.bends.push(i)
  }

  look(camera: PerspectiveCamera, inside: (x: number, z: number) => boolean) {
    const p = new Vector3()
    const eye = camera.position
    for (let i = 0; i < this.open.length; i++) {
      p.fromArray(this.line, i * 3)
      this.open[i] = this.seen(p, eye, inside) ? 1 : 0
      p.project(camera)
      this.screen[i * 2] = p.x / 2 + 0.5
      this.screen[i * 2 + 1] = 0.5 - p.y / 2
    }
    for (let i = 0; i < this.open.length; ) {
      let end = i
      while (end < this.open.length && !this.open[end]) end++
      if (end - i < MIN_HIDDEN) this.open.fill(1, i, end)
      i = end + 1
    }
  }

  private seen(p: Vector3, eye: Vector3, inside: (x: number, z: number) => boolean) {
    const len = p.distanceTo(eye)
    const [dx, dy, dz] = [(eye.x - p.x) / len, (eye.y - p.y) / len, (eye.z - p.z) / len]
    for (let t = 0.012; ; t += STEP) {
      const [x, y, z] = [p.x + dx * t, p.y + dy * t, p.z + dz * t]
      if (y > this.top || !inside(x, z)) return true
      if (this.heightAt(x, z) > y + 0.0015) return false
    }
  }

  // In parts of the picture.
  headAt(progress: number): { x: number; y: number } {
    const end = (this.open.length - 1) * progress
    const [a, b] = [Math.floor(end) * 2, Math.ceil(end) * 2]
    const t = end - Math.floor(end)
    return { x: this.screen[a] + (this.screen[b] - this.screen[a]) * t, y: this.screen[a + 1] + (this.screen[b + 1] - this.screen[a + 1]) * t }
  }

  // `frame`: the size of the model's own frame, in dots of the picture.
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, frame: { w: number; h: number }, zoom: number, progress: number, thick: number, style: RouteStyle, film?: Pick<FilmFrame, 'ahead' | 'dot'>) {
    const last = this.open.length - 1
    const end = last * progress
    const ahead = film ? film.ahead : !!style.ribbon
    if (end <= 0 && !ahead) return
    const at = (i: number): [number, number] => {
      const a = Math.min(last, Math.floor(i)) * 2
      const b = Math.min(last, Math.ceil(i)) * 2
      const t = i - Math.floor(i)
      return [(this.screen[a] + (this.screen[b] - this.screen[a]) * t) * w, (this.screen[a + 1] + (this.screen[b + 1] - this.screen[a + 1]) * t) * h]
    }
    const stroke = (width: number, colour: string, alpha: number, onlyOpen: boolean, end = last * progress, start = 0) => {
      const whole = Math.floor(end)
      ctx.globalAlpha = alpha
      ctx.strokeStyle = colour
      ctx.lineWidth = width
      ctx.beginPath()
      let pen = false
      const point = (i: number, open: boolean) => {
        if (onlyOpen && !open) {
          pen = false
          return
        }
        ctx[pen ? 'lineTo' : 'moveTo'](...at(i))
        pen = true
      }
      for (let i = start; i <= whole; i++) point(i, !!this.open[i])
      if (end > whole) point(end, !!this.open[whole])
      ctx.stroke()
    }
    const width = Math.min(frame.w, frame.h * 0.8) * BASE_WIDTH * thick * zoom ** 0.55
    ctx.save()
    ctx.lineCap = ctx.lineJoin = 'round'
    if (style.ribbon) {
      ctx.lineJoin = 'bevel'
      ctx.lineCap = 'butt'
      stroke(width * 0.8, style.line, 0.55, false)
      ctx.translate(-width * 0.14, width * 0.42)
      stroke(width * 1.95, style.shine, 0.24, true, ahead ? last : end)
      ctx.translate(width * 0.14, -width * 0.42)
      stroke(width * 2.05, style.edge, 1, true, ahead ? last : end)
      stroke(width * 1.2, style.line, 1, true)
      // Each piece catches the light in its own way.
      this.bends.forEach((from, k) => {
        const to = Math.min(end, this.bends[k + 1] ?? last)
        if (to <= from) return
        const [[ax, ay], [bx, by]] = [at(from), at(to)]
        stroke(width * 1.2, style.shine, 0.13 * Math.abs(by - ay) / (Math.hypot(bx - ax, by - ay) || 1), true, to, from)
      })
    } else {
      if (ahead && progress < 1) {
        stroke(width * 1.5, style.edge, 0.3, true, last, Math.floor(end))
        stroke(width * 0.8, style.line, 0.4, true, last, Math.floor(end))
      }
      stroke(width * 0.72, style.line, 0.8, false)
      stroke(width * 1.75, style.edge, 0.55, true)
      stroke(width, style.line, 1, true)
      stroke(width * 0.26, style.shine, 0.75, true)
    }
    const dot = film?.dot ?? (progress < 1 ? 1 : 0)
    if (dot > 0) {
      const [x, y] = at(end)
      ctx.globalAlpha = 1
      for (const [r, colour] of [[1.55, '#fff'], [0.96, style.line]] as const) {
        ctx.fillStyle = colour
        ctx.beginPath()
        ctx.arc(x, y, width * r * dot, 0, 7)
        ctx.fill()
      }
    }
    ctx.restore()
  }
}
