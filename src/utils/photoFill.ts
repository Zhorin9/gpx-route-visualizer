import type { PhotoFill } from '../types'

export interface Size {
  w: number
  h: number
}

export interface PhotoPlacement {
  scale: number
  x: number
  y: number
  // Centre point after pressing the photo against the box edges.
  cx: number
  cy: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// Cover-fit, then zoom; clamped so no bare strip shows in the letters.
export function placePhoto(box: Size, img: Size, fill: Pick<PhotoFill, 'zoom' | 'x' | 'y'>): PhotoPlacement {
  const scale = Math.max(box.w / Math.max(1, img.w), box.h / Math.max(1, img.h)) * Math.max(1, fill.zoom)
  const w = img.w * scale
  const h = img.h * scale
  const x = clamp(box.w / 2 - fill.x * w, box.w - w, 0)
  const y = clamp(box.h / 2 - fill.y * h, box.h - h, 0)
  return { scale, x, y, cx: (box.w / 2 - x) / w, cy: (box.h / 2 - y) / h }
}

export function visibleWindow(box: Size, img: Size, fill: Pick<PhotoFill, 'zoom' | 'x' | 'y'>) {
  const p = placePhoto(box, img, fill)
  const w = box.w / (img.w * p.scale)
  const h = box.h / (img.h * p.scale)
  return { x: p.cx - w / 2, y: p.cy - h / 2, w, h }
}

// Prefer a photo not already on the text's slide, so the letters don't repeat the background.
export function defaultFillPhoto(pool: { id: number }[], onSlide: Iterable<number>): number | null {
  const used = new Set(onSlide)
  return (pool.find((p) => !used.has(p.id)) ?? pool[0])?.id ?? null
}

// Landscapes carry their detail below the middle, not in the sky.
export const DEFAULT_FILL: Omit<PhotoFill, 'photoId'> = { zoom: 1, x: 0.5, y: 0.6 }
