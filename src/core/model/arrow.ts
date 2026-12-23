import type { SlideId } from '../../types'

// A hand-drawn arrow between two points of the frame: a caption points at the thing it describes.
export type ArrowShape = 'arc' | 's' | 'loop' | 'straight'
export type ArrowHead = 'open' | 'none' | 'both'

export interface ArrowNode {
  id: number
  slide: SlideId
  x1: number
  y1: number // start, next to the caption
  x2: number
  y2: number // end, with the head, at the thing
  bend: number // -1…1
  shape: ArrowShape
  head: ArrowHead
  color: string
  width: number
  dashed: boolean
  wobble: number // 0…1
  opacity: number
}

export const DEFAULT_ARROW: Omit<ArrowNode, 'id' | 'slide' | 'x1' | 'y1' | 'x2' | 'y2'> = {
  bend: 0.35,
  shape: 'arc',
  head: 'open',
  color: '#ffffff',
  width: 5,
  dashed: false,
  wobble: 0.5,
  opacity: 1,
}

export const ARROW_KIND = 'annotationArrow'
export const arrowKind = (id: number) => `${ARROW_KIND}:${id}`
export const arrowIdOf = (kind: string): number | null => (kind.startsWith(`${ARROW_KIND}:`) ? Number(kind.slice(ARROW_KIND.length + 1)) : null)
