import type { RoutePart, RouteStyle } from '../../types'
import type { RouteSegment } from './geometry'

export type RouteColoring =
  | {
      kind: 'solid'
      color: (segment: RouteSegment) => string
    }
  | {
      kind: 'perPoint'
      // Colour at a fractional track index.
      at: (pos: number) => string
      // Glow in the colour under it, or one even colour.
      glow: { kind: 'follow' } | { kind: 'uniform'; color: string }
    }

// The colour the route ends in, also while the line hasn't got there yet. `end`: the last track index shown.
export function finishColor(coloring: RouteColoring, days: readonly RoutePart[], end: number): string {
  if (coloring.kind === 'perPoint') return coloring.at(end)
  const day = days.filter((d) => d.visible && d.startIdx <= end).at(-1)
  return coloring.color({ role: 'completed', points: [], positions: [], square: false, day })
}

// A multi-day route takes each day's own colour.
export function styleColoring(style: Pick<RouteStyle, 'color'>): RouteColoring {
  return { kind: 'solid', color: (segment) => segment.day?.color ?? style.color }
}
