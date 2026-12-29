import { selectTrack } from '../../store/derived'
import { useAppStore } from '../../store/useAppStore'
import { decimateIndexed } from '../../utils/geometry'
import { fitMercator, projectWithFit } from '../../utils/gpx'
import { memoOne } from '../../utils/memo'
import type { GpxTrack } from '../../types'

export interface CardRoute {
  path: string
  // As an SVG viewBox, with room for the line's own width.
  box: string
}

const SIZE = 100
const PAD = 5

// A stand-in for a card without a route of its own.
const SAMPLE: CardRoute = { path: 'M8 78C18 50 32 62 40 42S62 40 68 26S86 22 92 14', box: '0 0 100 90' }

// `start` and `end`: the part of the ride left after trimming, as on the post.
export const cardRoute = memoOne((track: GpxTrack | null, start: number, end: number): CardRoute => {
  const ridden = track?.points.slice(Math.ceil(start), Math.floor(end) + 1) ?? []
  if (ridden.length < 2) return SAMPLE
  const flat = projectWithFit(ridden, fitMercator(ridden, SIZE, SIZE, PAD))
  const { points } = decimateIndexed(flat, 0, ridden.length - 1, 1.2)
  const at = Array.from({ length: points.length / 2 }, (_, i) => [points[2 * i], points[2 * i + 1]])
  const ys = at.map(([, y]) => y)
  const top = Math.min(...ys)
  return {
    path: `M${at.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`,
    box: `0 ${(top - PAD).toFixed(1)} ${SIZE} ${(Math.max(...ys) - top + 2 * PAD).toFixed(1)}`,
  }
})

// What every style card shows: the project's own route and title, so the cards differ by style alone.
export function useCardLook() {
  const { start, end } = useAppStore((s) => s.range)
  const route = cardRoute(useAppStore(selectTrack), start, end)
  const title = useAppStore((s) => s.texts.find((t) => t.role === 'title')?.text.trim() ?? '')
  return { route, title }
}
