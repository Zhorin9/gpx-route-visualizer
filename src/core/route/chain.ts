export interface Loop {
  ax: number
  ay: number
  bx: number
  by: number
  // The vertex before its middle.
  at: number
}

// Loops of a chain stitch at even steps from the start, so those already sewn stay put while the line grows; the
// last one is as long as what is left. With a dash the loops falling into its gaps are left out.
export function chainLoops(points: readonly number[], step: number, dash?: readonly number[]): Loop[] {
  const loops: Loop[] = []
  if (!(step > 0) || points.length < 4) return loops
  const period = dash ? Math.max(step * 2, dash[0] + dash[1]) : 0
  const drawn = dash ? Math.max(step, dash[0]) : 0
  let [ax, ay] = points
  let far = 0
  let next = step
  const add = (bx: number, by: number, at: number, middle: number) => {
    if (!dash || middle % period < drawn) loops.push({ ax, ay, bx, by, at })
    ax = bx
    ay = by
  }
  for (let i = 0; i + 3 < points.length; i += 2) {
    const dx = points[i + 2] - points[i]
    const dy = points[i + 3] - points[i + 1]
    const length = Math.hypot(dx, dy)
    for (; length > 0 && next <= far + length; next += step) {
      const t = (next - far) / length
      add(points[i] + dx * t, points[i + 1] + dy * t, i / 2, next - step / 2)
    }
    far += length
  }
  const rest = far - (next - step)
  if (rest > step * 0.15) add(points[points.length - 2], points[points.length - 1], points.length / 2 - 2, far - rest / 2)
  return loops
}
