import { clamp01 } from '../../../utils/math'

export const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function smooth(from: number, to: number, v: number) {
  const t = clamp01((v - from) / (to - from))
  return t * t * (3 - 2 * t)
}

// 0–1, always the same for the same whole numbers.
export function hash(x: number, y: number, salt = 0) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

export function noise(x: number, y: number) {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = smooth(0, 1, x - i)
  const v = smooth(0, 1, y - j)
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}
