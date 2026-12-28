import type { Pt } from '../../../utils/pen'
import type { Rect } from './lines'

export interface NameWish {
  name: string
  at: Pt
  // Tried in turn: how far the baseline's middle is from `at`.
  offsets: Pt[]
}

export interface PlacedName {
  name: string
  at: Pt
  x: number
  y: number
  box: Rect
  // Which wish it is, and which of its spots it got.
  wish: number
  spot: number
}

export const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0

// In order of importance: a name takes the first spot that is on its slide and clear of everything so far, or is left out.
export function placeNames(
  wishes: NameWish[],
  taken: Rect[],
  { size, slideWidth, height, limit, gap, measure }: { size: number; slideWidth: number; height: number; limit: number; gap: number; measure: (name: string) => number },
): PlacedName[] {
  const used = [...taken]
  const placed: PlacedName[] = []
  for (const [i, wish] of wishes.entries()) {
    if (placed.length >= limit) break
    if (placed.some((p) => Math.hypot(p.at[0] - wish.at[0], p.at[1] - wish.at[1]) < gap)) continue
    const half = measure(wish.name) / 2 + size * 0.15
    for (const [spot, [dx, dy]] of wish.offsets.entries()) {
      const x = wish.at[0] + dx
      const y = wish.at[1] + dy
      const box = { x0: x - half, y0: y - size * 0.85, x1: x + half, y1: y + size * 0.35 }
      const slide = Math.floor(wish.at[0] / slideWidth) * slideWidth
      if (box.x0 < slide + size * 0.3 || box.x1 > slide + slideWidth - size * 0.3 || box.y0 < 0 || box.y1 > height) continue
      if (used.some((u) => overlaps(u, box))) continue
      used.push(box)
      placed.push({ name: wish.name, at: wish.at, x, y, box, wish: i, spot })
      break
    }
  }
  return placed
}
