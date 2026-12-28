import { Vector3, type PerspectiveCamera } from 'three'
import type { RouteStyle } from '../looks/look'

const BASE_WIDTH = 7 / 1080
const STEP = 0.007
// A few dots lost behind a small bump would only fray the line.
const MIN_HIDDEN = 5

// The ride is drawn over the finished picture: always sharp, never lost behind a hill, and moving it on doesn't light the land again.
export class RouteLine {
  private readonly line: Float32Array
  private readonly heightAt: (x: number, z: number) => number
  private readonly top: number
  // x, y in parts of the picture.
  readonly screen: Float32Array
  private readonly open: Uint8Array

  constructor(line: Float32Array, heightAt: (x: number, z: number) => number, top: number) {
    this.line = line
    this.heightAt = heightAt
    this.top = top
    this.screen = new Float32Array((line.length / 3) * 2)
    this.open = new Uint8Array(line.length / 3)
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

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, zoom: number, progress: number, thick: number, style: RouteStyle) {
    const last = this.open.length - 1
    const end = last * progress
    if (end <= 0) return
    const whole = Math.floor(end)
    const at = (i: number): [number, number] => {
      const a = Math.min(last, Math.floor(i)) * 2
      const b = Math.min(last, Math.ceil(i)) * 2
      const t = i - Math.floor(i)
      return [(this.screen[a] + (this.screen[b] - this.screen[a]) * t) * w, (this.screen[a + 1] + (this.screen[b + 1] - this.screen[a + 1]) * t) * h]
    }
    const stroke = (width: number, colour: string, alpha: number, onlyOpen: boolean) => {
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
      for (let i = 0; i <= whole; i++) point(i, !!this.open[i])
      if (end > whole) point(end, !!this.open[whole])
      ctx.stroke()
    }
    const width = Math.min(w, h * 0.8) * BASE_WIDTH * thick * zoom ** 0.55
    ctx.save()
    ctx.lineCap = ctx.lineJoin = 'round'
    stroke(width * 0.72, style.line, 0.8, false)
    stroke(width * 1.75, style.edge, 0.55, true)
    stroke(width, style.line, 1, true)
    stroke(width * 0.26, style.shine, 0.75, true)
    if (progress < 1) {
      const [x, y] = at(end)
      ctx.globalAlpha = 1
      for (const [r, colour] of [[1.55, '#fff'], [0.96, style.line]] as const) {
        ctx.fillStyle = colour
        ctx.beginPath()
        ctx.arc(x, y, width * r, 0, 7)
        ctx.fill()
      }
    }
    ctx.restore()
  }
}
