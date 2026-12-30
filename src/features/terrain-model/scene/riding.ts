import { Matrix4, Vector3, type Material, type PerspectiveCamera } from 'three'
import { clamp, clamp01 } from '../../../utils/math'
import type { Look, Palette, Prop } from '../looks/look'
import { RIDERS } from '../looks/riders'
import type { Rider } from '../types'
import { Props } from './props'

// Turning is evened out over this much of the way, or a hairpin would spin the rider on the spot.
const BEND = 0.11
const SAMPLES = 12
// Faster than this, in its own sizes a second, wheels seem to turn backwards.
const MOST = 7
const STEEPEST = 0.6

interface Stage {
  // x, y, z of the ride, in even steps.
  ride: Float32Array
  progress: number
  look: Look
  palette: Palette
  material: Material
  heightAt: (x: number, z: number) => number
  // The shader stretches the land by this; `heightAt` already has it.
  raise: number
}

export function lengthOf(ride: Float32Array): number {
  let sum = 0
  for (let i = 3; i < ride.length; i += 3) sum += Math.hypot(ride[i] - ride[i - 3], ride[i + 2] - ride[i - 1])
  return sum
}

function pointAt(ride: Float32Array, progress: number): [x: number, z: number] {
  const last = ride.length / 3 - 1
  const at = clamp01(progress) * last
  const i = Math.min(last - 1, Math.floor(at))
  const t = at - i
  return [ride[i * 3] + (ride[i * 3 + 3] - ride[i * 3]) * t, ride[i * 3 + 2] + (ride[i * 3 + 5] - ride[i * 3 + 2]) * t]
}

// The way of the ride here, as an angle around the upright axis.
export function headingOf(ride: Float32Array, progress: number, length = lengthOf(ride)): number {
  const reach = BEND / (length || 1)
  let [x, z] = [0, 0]
  for (let k = 1; k <= SAMPLES; k++) {
    const off = (k / SAMPLES) * reach
    const weight = Math.exp(-2 * (k / SAMPLES) ** 2)
    const [a, b] = [pointAt(ride, progress - off), pointAt(ride, progress + off)]
    x += (b[0] - a[0]) * weight
    z += (b[1] - a[1]) * weight
  }
  return Math.atan2(-z, x)
}

// How far it has come, in its own sizes, as the wheels and the legs show it.
export const strideOf = (length: number, progress: number, size: number, seconds: number) => {
  const way = length / size
  return progress * Math.min(way, MOST * seconds)
}

// The plane under it: the height in its middle, and how it rises forwards and sideways.
export function footing(heightAt: Stage['heightAt'], [x, z]: readonly [number, number], heading: number, half: number) {
  const [cos, sin] = [Math.cos(heading), Math.sin(heading)]
  const dots = [-1, -0.5, 0, 0.5, 1].flatMap((i) => [-1, -0.5, 0, 0.5, 1].map((j) => {
    const [a, b] = [i * half, j * half * 0.5]
    return { a, b, h: heightAt(x + a * cos + b * sin, z - a * sin + b * cos) }
  }))
  const sum = (of: (d: (typeof dots)[number]) => number) => dots.reduce((s, d) => s + of(d), 0)
  const mean = sum((d) => d.h) / dots.length
  const ahead = clamp(sum((d) => d.a * d.h) / sum((d) => d.a * d.a), -STEEPEST, STEEPEST)
  const aside = clamp(sum((d) => d.b * d.h) / sum((d) => d.b * d.b), -STEEPEST, STEEPEST)
  // On treetops and other rough ground it stands on top, not among them.
  const rough = Math.sqrt(sum((d) => (d.h - mean - d.a * ahead - d.b * aside) ** 2) / dots.length)
  return { height: mean + rough, ahead, aside }
}

// Whoever moves along the route. The line is drawn over the finished picture, so the rider is then drawn over the line.
export class Riding {
  private props: Props | null = null
  private readonly place = new Matrix4()

  get meshes() {
    return this.props?.meshes ?? []
  }

  set(rider: Rider | undefined, { ride, progress, look, palette, material, heightAt, raise }: Stage) {
    this.dispose()
    if (!rider || rider.size <= 0) return
    const { form, size: usual, half, leans, paint } = RIDERS[rider.kind]
    const size = usual * rider.size
    const length = lengthOf(ride)
    const [x, z] = pointAt(ride, progress)
    const turn = headingOf(ride, progress, length)
    const { height, ahead, aside } = footing(heightAt, [x, z], turn, half * size)
    const stride = strideOf(length, progress, usual, rider.seconds)
    const prop: Prop = { kind: rider.kind, x, z, size: [size, size, size], turn, paint, seed: 0.4, tall: size * 2, wide: size, stays: true }
    this.props = new Props({ forms: { [rider.kind]: () => form(look.riderSides, stride) } }, [prop], material)
    this.props.colour(palette)
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const front = new Vector3(cos, leans ? ahead : 0, -sin).normalize()
    const side = new Vector3(sin, leans ? aside : 0, cos)
    side.addScaledVector(front, -side.dot(front)).normalize()
    this.place.makeBasis(front, new Vector3().crossVectors(side, front), side).scale(new Vector3(size, size, size))
    const [mesh] = this.props.meshes
    mesh.name = 'prop'
    mesh.setMatrixAt(0, this.place.setPosition(x, height / raise, z))
    this.place.setPosition(x, height, z)
  }

  drawOver(ctx: CanvasRenderingContext2D, picture: HTMLCanvasElement, camera: PerspectiveCamera) {
    const [mesh] = this.meshes
    if (!mesh) return
    const corners = mesh.geometry.getAttribute('position')
    const { width, height } = ctx.canvas
    const p = new Vector3()
    const at = (i: number): [number, number] => {
      p.fromBufferAttribute(corners, i).applyMatrix4(this.place).project(camera)
      return [(p.x / 2 + 0.5) * width, (0.5 - p.y / 2) * height]
    }
    ctx.save()
    ctx.beginPath()
    for (let i = 0; i < corners.count; i += 3) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)]
      // All wound one way, or overlapping ones would cancel out.
      const back = (b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0])
      ctx.moveTo(...a)
      ctx.lineTo(...(back ? c : b))
      ctx.lineTo(...(back ? b : c))
      ctx.closePath()
    }
    ctx.clip()
    ctx.drawImage(picture, 0, 0)
    ctx.restore()
  }

  dispose() {
    this.props?.dispose()
    this.props = null
  }
}
