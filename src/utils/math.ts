export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export const clamp01 = (value: number) => clamp(value, 0, 1)

// mulberry32: the same numbers for the same seed, so drawn wear and tremble repeat exactly.
export function seededRandom(seed: number): () => number {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function niceStep(rough: number) {
  const power = 10 ** Math.floor(Math.log10(rough))
  return [1, 2, 5, 10].map((m) => m * power).find((step) => step >= rough) ?? power * 10
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

// The largest scale at or under `scale` that puts both sides of a w×h frame on whole device pixels.
// Otherwise a slide's edge lands mid-pixel, the photo there is drawn half see-through and what lies under it shows as a thin line.
export function pixelSnappedScale(scale: number, w: number, h: number, ratio = 1): number {
  const step = w / gcd(w, h)
  const units = Math.floor((w * scale * ratio) / step + 1e-6)
  return units > 0 ? (units * step) / (w * ratio) : scale
}
