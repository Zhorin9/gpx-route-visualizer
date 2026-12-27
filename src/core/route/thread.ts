export interface ThreadTwists {
  // x, y, x, y of each slanted strand.
  lines: number[]
  // The vertex before each strand.
  at: number[]
  // How far along the line each vertex lies.
  along: number[]
}

// Strands of a twisted thread at even steps from the start, so those already drawn stay put while the line grows.
export function threadTwists(points: readonly number[], width: number, dash?: readonly number[]): ThreadTwists {
  const step = width * 1.3
  const half = width * 0.64
  const period = dash ? dash[0] + dash[1] : 0
  const out: ThreadTwists = { lines: [], at: [], along: [0] }
  if (!(step > 0)) return out
  let far = 0
  let next = step
  for (let i = 0; i + 3 < points.length; i += 2) {
    const dx = points[i + 2] - points[i]
    const dy = points[i + 3] - points[i + 1]
    const length = Math.hypot(dx, dy)
    for (; length > 0 && next <= far + length; next += step) {
      if (dash && next % period > dash[0]) continue
      const t = (next - far) / length
      const x = points[i] + dx * t
      const y = points[i + 1] + dy * t
      const ux = (dx / length) * half
      const uy = (dy / length) * half
      out.lines.push(x - uy - ux, y + ux - uy, x + uy + ux, y - ux + uy)
      out.at.push(i / 2)
    }
    far += length
    out.along.push(far)
  }
  return out
}
