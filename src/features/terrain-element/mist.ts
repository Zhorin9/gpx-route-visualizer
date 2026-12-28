import { newCanvas } from '../../utils/image'

// How much a dot's colour may differ from the ground's, once as bright.
const NEAR = 9
const ROUNDS = 40
// Over 1 it settles in far fewer rounds.
const EAGER = 1.8
const LOOK = { w: 32, h: 36 }

const rgbOf = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

// The bare ground of a picture, as if nothing stood on it: the ground isn't lit evenly, so one colour over it would show an edge.
export function bareGround(data: ArrayLike<number>, w: number, h: number, ground: string): Float32Array {
  const g = rgbOf(ground)
  const like = Array.from({ length: w * h }, (_, i) => {
    const c = [0, 1, 2].map((k) => data[i * 4 + k])
    const bright = (c[0] + c[1] + c[2]) / (g[0] + g[1] + g[2])
    return bright > 0.8 && bright < 1.25 && c.every((v, k) => Math.abs(v - g[k] * bright) < NEAR)
  })
  const beside = (i: number) => [i % w > 0 ? i - 1 : i, i % w < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < w * (h - 1) ? i + w : i]
  // A dot at the edge of the block holds some of it.
  const bare = like.map((ok, i) => ok && beside(i).every((k) => like[k]))
  const out = new Float32Array(w * h * 3)
  const known = bare.flatMap((ok, i) => (ok ? [i] : []))
  const holes = bare.flatMap((ok, i) => (ok ? [] : [i]))
  const usual = known.length ? [0, 1, 2].map((k) => known.reduce((sum, i) => sum + data[i * 4 + k], 0) / known.length) : g
  for (const i of known) for (let k = 0; k < 3; k++) out[i * 3 + k] = data[i * 4 + k]
  for (const i of holes) out.set(usual, i * 3)
  if (!known.length) return out
  const around = Int32Array.from(holes.flatMap((i) => [i, ...beside(i)].map((k) => k * 3)))
  // The colours round about flow into what is hidden.
  for (let round = 0; round < ROUNDS; round++) {
    for (let n = 0; n < around.length; n += 5) {
      for (let k = 0; k < 3; k++) {
        const mean = (out[around[n + 1] + k] + out[around[n + 2] + k] + out[around[n + 3] + k] + out[around[n + 4] + k]) / 4
        out[around[n] + k] += (mean - out[around[n] + k]) * EAGER
      }
    }
  }
  return out
}

export interface MistBox {
  x: number
  y: number
  w: number
  h: number
  // Towards the texts, where it is thick.
  toX: number
  toY: number
  // How far from its thin edge it takes to grow thick.
  fade: number
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const THICK = 0.87
const GRAIN = 256

let grain: HTMLCanvasElement | null = null
// Specks a shade darker or lighter: they keep a slow change of colour from showing in steps.
function grainTile() {
  if (grain) return grain
  const { canvas, ctx } = newCanvas(GRAIN, GRAIN)
  const image = ctx?.createImageData(GRAIN, GRAIN)
  if (!ctx || !image) return null
  for (let i = 0; i < image.data.length; i += 4) {
    const light = Math.random() < 0.5 ? 0 : 255
    image.data.set([light, light, light, Math.random() * (light ? 5 : 2.5)], i)
  }
  ctx.putImageData(image, 0, 0)
  return (grain = canvas)
}

function groundUnder(picture: HTMLCanvasElement | null, across: number, tall: number, box: MistBox, ground: string) {
  const { canvas, ctx } = newCanvas(LOOK.w, LOOK.h)
  if (!ctx) return null
  if (!picture?.width) {
    ctx.fillStyle = ground
    ctx.fillRect(0, 0, LOOK.w, LOOK.h)
    return canvas
  }
  ctx.imageSmoothingQuality = 'high'
  const [kx, ky] = [picture.width / across, picture.height / tall]
  ctx.drawImage(picture, box.x * kx, box.y * ky, box.w * kx, box.h * ky, 0, 0, LOOK.w, LOOK.h)
  const image = ctx.getImageData(0, 0, LOOK.w, LOOK.h)
  const bare = bareGround(image.data, LOOK.w, LOOK.h, ground)
  for (let i = 0; i < LOOK.w * LOOK.h; i++) image.data.set([bare[i * 3], bare[i * 3 + 1], bare[i * 3 + 2], 255], i * 4)
  ctx.putImageData(image, 0, 0)
  return canvas
}

// `picture` is stretched over `across` x `tall` of the slide. It follows every new picture, so the canvas does all that is done dot by dot.
export function mist(picture: HTMLCanvasElement | null, across: number, tall: number, box: MistBox, ground: string): HTMLCanvasElement | null {
  const [w, h] = [Math.round(box.w), Math.round(box.h)]
  const under = groundUnder(picture, across, tall, box, ground)
  const { canvas, ctx } = newCanvas(w, h)
  if (!ctx || !under) return null
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(under, 0, 0, w, h)
  const specks = grainTile()
  const pattern = specks && ctx.createPattern(specks, 'repeat')
  if (pattern) {
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, w, h)
  }
  const { fade } = box
  const veil = box.toX ? ctx.createLinearGradient(0, 0, fade, 0) : box.toY > 0 ? ctx.createLinearGradient(0, 0, 0, fade) : ctx.createLinearGradient(0, h, 0, h - fade)
  for (let i = 0; i <= 8; i++) veil.addColorStop(i / 8, `rgba(0, 0, 0, ${THICK * smooth(i / 8)})`)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = veil
  ctx.fillRect(0, 0, w, h)
  return canvas
}
