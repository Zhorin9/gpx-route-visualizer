import { smooth } from '../data/noise'

export interface Standing {
  x: number
  z: number
  // Of its foot.
  y: number
  tall: number
  // Half its width.
  wide: number
}

export interface Eye {
  x: number
  y: number
  z: number
}

// From the lowest view the longest shadow a tree can throw over the ride.
const REACH = 0.13
const LINE_HALF = 0.004
// How high over the land the ride is drawn, however high the land stands.
export const LINE_LIFT = 0.004
const SOFT_SIDE = 0.009
const SOFT_TOP = 0.6

// Something standing between the ride and the viewer sinks into the ground, and comes up again when the view has passed it.
// How much is told by the view alone, so every frame of a film comes out the same.
export class Hiding {
  private readonly near: Int32Array
  private readonly from: Uint32Array
  private readonly things: readonly Standing[]
  // x, y, z of the ride.
  private readonly line: Float32Array

  constructor(things: readonly Standing[], line: Float32Array) {
    this.things = things
    this.line = line
    const cell = REACH
    const cells = new Map<string, number[]>()
    for (let i = 0; i < line.length; i += 3) {
      const key = `${Math.floor(line[i] / cell)},${Math.floor(line[i + 2] / cell)}`
      const list = cells.get(key)
      if (list) list.push(i)
      else cells.set(key, [i])
    }
    const near: number[] = []
    this.from = new Uint32Array(things.length + 1)
    things.forEach((t, n) => {
      const [a, b] = [Math.floor(t.x / cell), Math.floor(t.z / cell)]
      for (let i = a - 1; i <= a + 1; i++) {
        for (let j = b - 1; j <= b + 1; j++) for (const k of cells.get(`${i},${j}`) ?? []) if (Math.hypot(line[k] - t.x, line[k + 2] - t.z) < REACH) near.push(k)
      }
      this.from[n + 1] = near.length
    })
    this.near = Int32Array.from(near)
  }

  // 1 stands in full, 0 is gone. `raise` stretches the heights it was made with.
  shown(eye: Eye, out: Float32Array, raise = 1): Float32Array {
    const { line, near, from } = this
    this.things.forEach((t, n) => {
      let ex = eye.x - t.x
      let ez = eye.z - t.z
      const flat = Math.hypot(ex, ez) || 1e-6
      const rise = (eye.y - t.y * raise) / flat
      ex /= flat
      ez /= flat
      const wide = t.wide + LINE_HALF
      let hidden = 0
      for (let q = from[n]; q < from[n + 1] && hidden < 1; q++) {
        const dx = line[near[q]] - t.x
        const dz = line[near[q] + 2] - t.z
        const behind = -(dx * ex + dz * ez)
        if (behind <= 0) continue
        const aside = Math.abs(dx * ez - dz * ex)
        if (aside >= wide + SOFT_SIDE) continue
        const over = (line[near[q] + 1] - LINE_LIFT - t.y) * raise + LINE_LIFT + behind * rise
        hidden = Math.max(hidden, (1 - smooth(wide, wide + SOFT_SIDE, aside)) * (1 - smooth(t.tall, t.tall * (1 + SOFT_TOP), over)))
      }
      // Little is ever left half sunk: a speck of a house looks like a mistake.
      out[n] = smooth(0.3, 0.9, 1 - hidden)
    })
    return out
  }
}
