import { newCanvas } from '../../utils/image'
import type { CutoutQuality } from './quality'

// The silhouette of a photo's foreground: the alpha channel of a canvas at the model's resolution.
// It is stretched over the photo when used, the same way the model stretched the photo to its input.
export interface CutoutMask {
  canvas: HTMLCanvasElement
  quality: CutoutQuality
}

// The cutout is never kept larger than this: enough for a slot zoomed in on a 2x export, a fraction of a 24 MP photo's memory.
export const CUTOUT_SIDE = 2560
// Sizes come in steps of this many pixels, so zooming a little doesn't composite the cutout again.
const SIDE_STEP = 512
// Files are exported at up to twice the frame's size.
const EXPORT_SCALE = 2

// The long side a cutout needs to stay sharp where it is drawn (`drawnSide` frame pixels), rounded up to a step.
export const cutoutSide = (drawnSide: number) => Math.min(CUTOUT_SIDE, Math.max(SIDE_STEP, Math.ceil((drawnSide * EXPORT_SCALE) / SIDE_STEP) * SIDE_STEP))

// The size a photo is reduced to before the model sees it: the long side at most `max`, never enlarged.
export function fitSize(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

// Softens the cut edge by averaging each value with its neighbours within `radius` pixels (a box blur, one pass per axis).
export function smoothAlpha(alpha: ArrayLike<number>, width: number, height: number, radius: number): Uint8ClampedArray {
  const out = Uint8ClampedArray.from(alpha)
  if (radius < 1) return out
  const pass = (src: ArrayLike<number>, dst: Uint8ClampedArray, lines: number, length: number, stride: number, step: number) => {
    for (let line = 0; line < lines; line++) {
      const base = line * stride
      for (let i = 0; i < length; i++) {
        let sum = 0
        let count = 0
        for (let k = Math.max(0, i - radius); k <= Math.min(length - 1, i + radius); k++) {
          sum += src[base + k * step]
          count++
        }
        dst[base + i * step] = sum / count
      }
    }
  }
  const across = new Uint8ClampedArray(out.length)
  pass(out, across, height, width, width, 1)
  pass(across, out, width, height, 1, width)
  return out
}

// Alpha values as the pixels of an image: black, with the values in the alpha channel.
export function alphaToRgba(alpha: ArrayLike<number>): Uint8ClampedArray<ArrayBuffer> {
  const rgba = new Uint8ClampedArray(alpha.length * 4)
  for (let i = 0; i < alpha.length; i++) rgba[i * 4 + 3] = alpha[i]
  return rgba
}

export function maskFromAlpha(alpha: ArrayLike<number>, width: number, height: number, quality: CutoutQuality, smooth = 1): CutoutMask {
  const { canvas, ctx } = newCanvas(width, height)
  ctx?.putImageData(new ImageData(alphaToRgba(smoothAlpha(alpha, width, height, smooth)), width, height), 0, 0)
  return { canvas, quality }
}

const done = new WeakMap<CutoutMask, { source: CanvasImageSource; side: number; canvas: HTMLCanvasElement }>()

// The source with everything but the foreground made transparent, its long side at most `side`. Kept until
// the source (a photo with its look) changes or a larger size is needed; the dimming is drawn over it
// separately (the mask itself, black), so moving the dimming slider never composites this again.
export function cutoutImage(source: HTMLCanvasElement | HTMLImageElement | ImageBitmap, mask: CutoutMask, side: number): HTMLCanvasElement {
  const known = done.get(mask)
  if (known?.source === source && known.side >= side) return known.canvas
  const size = fitSize(source.width, source.height, side)
  const { canvas, ctx } = newCanvas(size.width, size.height)
  if (ctx) {
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, 0, 0, size.width, size.height)
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(mask.canvas, 0, 0, size.width, size.height)
  }
  done.set(mask, { source, side, canvas })
  return canvas
}
