import type { BackgroundPattern } from '../types'

const GRID_STEP = 72
const CONTOUR_STEP = 60

// Fine lines over a background; the contours start anew on every slide of a ribbon.
export function drawPattern(ctx: CanvasRenderingContext2D, kind: BackgroundPattern, width: number, height: number, slideWidth: number, color: string) {
  if (kind === 'none') return
  ctx.save()
  ctx.strokeStyle = color
  ctx.beginPath()
  if (kind === 'grid') {
    ctx.globalAlpha *= 0.1
    ctx.lineWidth = 1.5
    for (let x = 0; x <= width; x += GRID_STEP) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, height)
    }
    for (let y = 0; y <= height; y += GRID_STEP) {
      ctx.moveTo(0, y)
      ctx.lineTo(width, y)
    }
  } else {
    ctx.globalAlpha *= 0.14
    ctx.lineWidth = 3
    const reach = Math.hypot(slideWidth, height)
    for (let left = 0; left < width; left += slideWidth) {
      for (let r = CONTOUR_STEP; r < reach; r += CONTOUR_STEP) {
        ctx.moveTo(left + slideWidth * 0.3 + r, height * 0.7)
        ctx.arc(left + slideWidth * 0.3, height * 0.7, r, 0, Math.PI * 2)
      }
    }
  }
  ctx.stroke()
  ctx.restore()
}
