import type { RouteStyle } from '../../types'
import type { RouteSegment } from './geometry'

// Round ends make each dash a line's width longer and each gap as much shorter: 7 to 3.5 widths as seen.
export const longDash = (width: number) => [width * 6, width * 4.5]

export function dashPattern(style: Pick<RouteStyle, 'dashed' | 'dotted'>, width: number): number[] | undefined {
  if (style.dotted) return [0.1, width * 2.4]
  if (style.dashed) return longDash(width)
  return undefined
}

export function coreDash(style: RouteStyle, segment: RouteSegment): number[] | undefined {
  return dashPattern(segment.day ? { dashed: segment.day.dashed, dotted: false } : style, style.coreWidth)
}
