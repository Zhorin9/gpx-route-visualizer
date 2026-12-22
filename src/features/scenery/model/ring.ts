// The share of the ring on each side of the start that is bent to meet the other end: a route rarely ends as high as it began.
const SEAM = 0.035

function softenRing(values: number[], radius: number): number[] {
  if (radius < 1) return values
  const n = values.length
  const kernel: number[] = []
  for (let j = -2 * radius; j <= 2 * radius; j++) kernel.push(Math.exp(-2 * (j / radius) ** 2))
  const total = kernel.reduce((a, b) => a + b, 0)
  return values.map((_, i) => kernel.reduce((sum, k, j) => sum + k * values[(i + j - 2 * radius + 2 * n) % n], 0) / total)
}

// The whole route bent into a closed ring of 0-1 heights: starts at twelve o'clock and runs clockwise.
export function ringHeights(whole: number[], low: number, span: number, radius = 0): number[] {
  const n = whole.length
  const heights = whole.map((ele) => (ele - low) / span)
  const meet = (heights[0] + heights[n - 1]) / 2
  const seam = Math.round(n * SEAM)
  for (let i = 0; i < seam; i++) {
    const t = 0.5 - 0.5 * Math.cos((Math.PI * i) / seam)
    heights[i] = meet + (heights[i] - meet) * t
    heights[n - 1 - i] = meet + (heights[n - 1 - i] - meet) * t
  }
  return softenRing(heights, radius)
}

export interface Ring {
  // Fractions of the picture's radius.
  inner: number
  rise: number
  soft: number
}

// From the outside in: the echoes, then the route itself.
export const PLANET_RINGS: Ring[] = [
  { inner: 0.71, rise: 0.289, soft: 24 },
  { inner: 0.643, rise: 0.285, soft: 16 },
  { inner: 0.577, rise: 0.28, soft: 10 },
  { inner: 0.513, rise: 0.276, soft: 5 },
  { inner: 0.456, rise: 0.272, soft: 2 },
  { inner: 0.408, rise: 0.268, soft: 0 },
]

// The coffee ends at 0.709; the foam stays inside it.
export const CUP_RINGS: Ring[] = [
  { inner: 0.445, rise: 0.236, soft: 11 },
  { inner: 0.373, rise: 0.232, soft: 7 },
  { inner: 0.305, rise: 0.227, soft: 4 },
  { inner: 0.236, rise: 0.223, soft: 0 },
]
