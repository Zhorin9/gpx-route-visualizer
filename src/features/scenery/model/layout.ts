import type { SceneryData } from '../../../core/model/sceneryBands'

// Every band shows over at least this share of the width.
export const MIN_VISIBLE = 0.45
const MAX_STEPS = 400

export interface PlacedBands {
  // The ridge lines' y, by band and sample.
  ridges: number[][]
  // Where each band's lowest height sits.
  bases: number[]
  // The height of the whole span, in pixels.
  amp: number
}

// The share of a ridge that stands clear of everything in front of it.
export function visibleShare(ridge: number[], front: number[], margin: number): number {
  return ridge.filter((y, i) => y < front[i] - margin).length / ridge.length
}

const higher = (a: number[], b: number[]) => a.map((y, i) => Math.min(y, b[i]))

// From the front to the back, each band is pushed up until enough of it shows. When they run out of room the shared
// height shrinks. `foot` is where the nearest band's lowest point stands.
export function placeBands({ bands, low, span, single }: Pick<SceneryData, 'bands' | 'low' | 'span' | 'single'>, { top, foot, unit }: { top: number; foot: number; unit: number }): PlacedBands {
  const last = bands.length - 1
  const room = foot - top
  // One day fills less of the frame: stretched as far as many days are, its hills turn into teeth.
  const wanted = room * (single ? 0.36 : 0.62)
  const margin = unit * 0.017
  const step = unit * 0.004
  const lay = (amp: number): PlacedBands => {
    const ridge = (band: number[], base: number) => band.map((ele) => base - ((ele - low) / span) * amp)
    const ridges: number[][] = []
    const bases: number[] = []
    ridges[last] = ridge(bands[last], foot)
    bases[last] = foot
    let front = ridges[last]
    for (let i = last - 1; i >= 0; i--) {
      let base = bases[i + 1] - room * 0.075
      let y = ridge(bands[i], base)
      for (let n = 0; n < MAX_STEPS && visibleShare(y, front, margin) < MIN_VISIBLE; n++) {
        base -= step
        y = ridge(bands[i], base)
      }
      ridges[i] = y
      bases[i] = base
      front = higher(front, y)
    }
    return { ridges, bases, amp }
  }
  const topOf = (p: PlacedBands) => Math.min(...p.ridges.map((r) => Math.min(...r)))

  let placed = lay(wanted)
  for (let amp = wanted * 0.96; topOf(placed) < top && amp >= wanted * 0.3; amp *= 0.96) placed = lay(amp)

  const spare = topOf(placed) - top
  if (spare < 0) {
    // Still too tall at the least height worth drawing: everything is squeezed towards the foot, which keeps what shows.
    const k = room / (room - spare)
    const squeeze = (y: number) => foot - (foot - y) * k
    return { ridges: placed.ridges.map((r) => r.map(squeeze)), bases: placed.bases.map(squeeze), amp: placed.amp * k }
  }
  // Room left over goes between the bands.
  const lift = (i: number) => spare * (1 - i / last)
  return last === 0 ? placed : { ridges: placed.ridges.map((r, i) => r.map((y) => y - lift(i))), bases: placed.bases.map((b, i) => b - lift(i)), amp: placed.amp }
}
