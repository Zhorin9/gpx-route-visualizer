import { channels } from '../../utils/color'
import { newCanvas } from '../../utils/image'
import { seededRandom } from '../../utils/math'
import type { Affine } from './stitches'

// The weave repeats every so many frame pixels; a thread is THREAD of them wide.
const TILE = 512
const THREAD = 4
const MAX_SIDE = 2048
const tiles = new Map<string, HTMLCanvasElement>()

// A plain weave of uneven threads. Drawn at the size it is seen: shrunk on every draw it would shimmer.
function weave(color: string, side: number): HTMLCanvasElement {
  const key = `${color}|${side}`
  const known = tiles.get(key)
  if (known) return known
  // A thread under four pixels wide would beat against the pixels, so it is drawn larger and shrunk once.
  const drawn = Math.max(side, TILE)
  const { canvas, ctx } = newCanvas(drawn, drawn)
  if (ctx) {
    const random = seededRandom(21)
    const threads = TILE / THREAD
    const uneven = () => Float32Array.from({ length: threads }, () => (random() - 0.5) * 18)
    const [warp, weft] = [uneven(), uneven()]
    const base = channels(color)
    // Dark cloth shows the same unevenness more.
    const strength = 0.45 + (0.55 * (base[0] + base[1] + base[2])) / 765
    const across = Array.from({ length: drawn }, (_, i) => {
      const u = ((i + 0.5) / drawn) * threads
      return { thread: Math.floor(u), edge: Math.abs((u % 1) - 0.5) * 2 }
    })
    const image = ctx.createImageData(drawn, drawn)
    for (let j = 0, k = 0; j < drawn; j++)
      for (let i = 0; i < drawn; i++, k += 4) {
        const [u, v] = [across[i], across[j]]
        const over = (u.thread + v.thread) % 2
        const light = ((over ? warp[u.thread] : weft[v.thread]) + 9 - (over ? u.edge : v.edge) * 20 + (random() - 0.5) * 10) * strength
        image.data[k] = base[0] + light
        image.data[k + 1] = base[1] + light
        image.data[k + 2] = base[2] + light * 0.95
        image.data[k + 3] = 255
      }
    ctx.putImageData(image, 0, 0)
  }
  let tile = canvas
  if (drawn !== side) {
    const small = newCanvas(side, side)
    if (small.ctx) {
      small.ctx.imageSmoothingQuality = 'high'
      small.ctx.drawImage(canvas, 0, 0, side, side)
      tile = small.canvas
    }
  }
  if (tiles.size >= 12) tiles.clear()
  tiles.set(key, tile)
  return tile
}

// Cloth to fill with, once the context's transform is the identity; `m` takes its frame pixels to the canvas's.
export function clothPattern(ctx: CanvasRenderingContext2D, color: string, m: Affine): CanvasPattern | string {
  const px = Math.hypot(m.a, m.b)
  // Half-octave steps, so a camera drawing near doesn't weave a new cloth for every frame.
  const side = Math.max(16, Math.min(MAX_SIDE, Math.round(TILE * 2 ** (Math.ceil(Math.log2(px) * 2) / 2))))
  const pattern = ctx.createPattern(weave(color, side), 'repeat')
  pattern?.setTransform(new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]).scale(TILE / side))
  return pattern ?? color
}
