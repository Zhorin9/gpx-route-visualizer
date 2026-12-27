import { newCanvas } from './image'
import type { Box } from './geometry'

const GRID = 16

// The mean colour of a part of a picture, in the picture's own pixels; null when it can't be read.
export function averageColor(image: HTMLCanvasElement, part: Box): string | null {
  if (!image.width || part.w <= 0 || part.h <= 0) return null
  const { ctx } = newCanvas(GRID, GRID, { willReadFrequently: true })
  if (!ctx) return null
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, part.x, part.y, part.w, part.h, 0, 0, GRID, GRID)
  const { data } = ctx.getImageData(0, 0, GRID, GRID)
  const sum = [0, 0, 0]
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += data[i + c]
  return `#${sum.map((v) => Math.round(v / (GRID * GRID)).toString(16).padStart(2, '0')).join('')}`
}
