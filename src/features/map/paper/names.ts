import type { Point2D } from '../../../utils/geometry'

interface Summit extends Point2D {
  name: string
  ele: number
}

const PER_SLIDE = 4
const GAP = 230
// How far the strip lies above its summit; the title, the figures and the credit keep the ends of the frame.
const LIFT = 34
const TOP = 0.32
const BOTTOM = 0.78

// The highest summits of each slide, apart from each other and off the route; points on the page, for a 1080 px side.
export function pickPeaks<T extends Summit>(peaks: T[], route: Point2D[], slideWidth: number, slides: number, height: number, unit: number): T[] {
  const chosen: T[] = []
  const strips: { x: number; y: number; half: number }[] = []
  const counts = new Array<number>(slides).fill(0)
  for (const p of [...peaks].sort((a, b) => b.ele - a.ele || a.x - b.x || a.y - b.y)) {
    const slide = Math.floor(p.x / slideWidth)
    if (slide < 0 || slide >= slides || counts[slide] >= PER_SLIDE) continue
    const inset = p.x - slide * slideWidth
    if (inset < 60 * unit || inset > slideWidth - 60 * unit || p.y < height * TOP || p.y > height * BOTTOM) continue
    if (chosen.some((q) => q.name === p.name || Math.hypot(q.x - p.x, q.y - p.y) < GAP * unit)) continue
    // Where the strip will lie: long names are pushed in from the slide's edge.
    const half = (p.name.length + 5) * 9 * unit
    const strip = { x: slide * slideWidth + Math.max(half, Math.min(slideWidth - half, inset)), y: p.y - LIFT * unit, half }
    if (route.some((r) => Math.abs(r.x - strip.x) < half && Math.abs(r.y - strip.y) < 32 * unit)) continue
    if (strips.some((q) => Math.abs(q.x - strip.x) < q.half + half && Math.abs(q.y - strip.y) < 60 * unit)) continue
    chosen.push(p)
    strips.push(strip)
    counts[slide]++
  }
  return chosen
}
