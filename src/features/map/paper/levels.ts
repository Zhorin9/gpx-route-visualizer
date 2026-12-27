// The least height between two sheets, in metres: under it the terrain data shows its own noise, not hills.
export const MIN_STEP = 6

// Half by height, half by how much land lies there, so neither a lone peak nor a wide plain takes all the sheets.
const BY_LAND = 0.6

// Heights at which the sheets are cut, lowest first; empty for flat ground. `sorted` rises.
export function layerLevels(sorted: ArrayLike<number>, layers: number): number[] {
  const n = sorted.length
  if (!n) return []
  const lowest = sorted[0]
  const highest = sorted[n - 1]
  const count = Math.min(layers, Math.floor((highest - lowest) / MIN_STEP) - 1)
  const levels: number[] = []
  for (let i = 0; i < count; i++) {
    const t = (i + 1) / (count + 0.6)
    const even = lowest + (highest - lowest) * t
    const byLand = sorted[Math.floor(t * (n - 1))]
    const level = Math.max(even + (byLand - even) * BY_LAND, (levels[i - 1] ?? lowest) + MIN_STEP)
    if (level >= highest) break
    levels.push(level)
  }
  return levels
}

// The lower the relief, the more its noise has to be smoothed away.
export function blurRadius(levels: readonly number[]): number {
  if (levels.length < 2) return 6
  const step = (levels[levels.length - 1] - levels[0]) / (levels.length - 1)
  return step >= 25 ? 2 : step >= 10 ? 4 : 6
}
