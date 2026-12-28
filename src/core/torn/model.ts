import { clamp01 } from '../../utils/math'
import type { LayoutKey } from '../../types'

// t1: one sheet at the top. t2: one photo pulled apart. t3: three strips, each lying on the one below.
export type TornLayout = Extract<LayoutKey, 't1' | 't2' | 't3'>

export interface TornLine {
  // Height of the tear in the middle of the slide, as a share of the frame, so it fits every format.
  at: number
  // Degrees; more than 0 goes down to the right.
  tilt: number
}

export interface TornSettings {
  // Another number tears the paper another way.
  seed?: number
  // Moved by hand; unset, where the layout puts them.
  lines?: Partial<Record<TornLayout, TornLine[]>>
  // What the title and the stats are drawn in to be read on the photo, while their own colours are still these (null: picked by hand).
  ink?: { to: { title: string; stats: string }; title: string | null; stats: string | null }
}

export interface TornEdge {
  // Which side of the tear the paper is on.
  side: 'above' | 'below'
  // Middle of the slide's width, in frame pixels.
  y: number
  tilt: number
  seed: number
  // How wide the white pulp gets, and how far the tear strays from its line.
  peak: number
  wander: number
}

interface TornSlot {
  index: number
  x: number
  y: number
  w: number
  h: number
  rotation: number
  kind: 'torn'
  edges: TornEdge[]
}

export const MAX_TILT = 14

const LINES: Record<TornLayout, TornLine[]> = {
  t1: [{ at: 0.46, tilt: 3.8 }],
  t2: [
    { at: 0.274, tilt: -2.9 },
    { at: 0.844, tilt: -3.3 },
  ],
  t3: [
    { at: 1 / 3, tilt: 2.9 },
    { at: 2 / 3, tilt: -3.8 },
  ],
}
// Strips this tall are torn as roughly as a whole photo; thinner ones less.
const FULL_ROUGHNESS_AT = 430
// Photo kept past the line, more than any tear strays from it.
const OVERLAP = 150

export const isTorn = (key: LayoutKey): key is TornLayout => key in LINES

// A wide slide is tilted less, or its tear would climb over half of it.
export function tornLines(layout: TornLayout, torn: TornSettings | undefined, w: number, h: number): TornLine[] {
  const own = torn?.lines?.[layout]
  if (own) return own
  const lines = w > h ? LINES[layout].map((l) => ({ ...l, tilt: l.tilt / 2 })) : LINES[layout]
  // The gap opens under the title and the stats: they end 175 px below 13% of the height, and the tear strays some 70 px up.
  return layout === 't2' ? [{ ...lines[0], at: w > h ? 0.4 : Math.max(lines[0].at, 0.13 + 245 / h) }, lines[1]] : lines
}

export const rise = (tilt: number, w: number) => Math.tan((tilt * Math.PI) / 180) * w

// The photos on torn paper, from the bottom of the pile up.
export function tornSlots(layout: TornLayout, torn: TornSettings | undefined, w: number, h: number, lines = tornLines(layout, torn, w, h)): TornSlot[] {
  const edge = (i: number, seed: number, peak: number, side: TornEdge['side'] = 'above', rough = 1): TornEdge => ({ side, y: lines[i].at * h, tilt: lines[i].tilt, seed: seed + (torn?.seed ?? 0) * 101, peak: peak * rough, wander: 95 * rough })
  const far = (i: number, way: 1 | -1) => (lines[i] ? lines[i].at * h + way * (Math.abs(rise(lines[i].tilt, w)) / 2 + OVERLAP) : way > 0 ? h : 0)
  const slot = (index: number, from: number, to: number, edges: TornEdge[]): TornSlot => {
    const y = Math.max(0, from)
    return { index, x: 0, y, w, h: Math.max(1, Math.min(h, to) - y), rotation: 0, kind: 'torn', edges }
  }
  if (layout === 't1') return [slot(0, 0, far(0, 1), [edge(0, 5, 46)])]
  if (layout === 't2') return [slot(0, 0, h, [edge(1, 71, 15, 'below'), edge(0, 64, 50)])]
  const rough = Math.max(0.45, clamp01(h / 3 / FULL_ROUGHNESS_AT))
  return [slot(2, far(1, -1), h, []), slot(1, far(0, -1), far(1, 1), [edge(1, 23, 43, 'above', rough)]), slot(0, 0, far(0, 1), [edge(0, 14, 43, 'above', rough)])]
}

// Is a point of the slide on the paper, as far as its tears go.
export const onPaper = (edges: TornEdge[], x: number, y: number, w: number) =>
  !edges.length || edges.some((e) => (e.side === 'above') === y < e.y + rise(e.tilt, x - w / 2))
