import { landAt, sample, WAY, WOOD, type Grid, type Land } from '../../data/land'
import { hash, smooth } from '../../data/noise'
import type { Prop } from '../look'

// In units of the model.
const TREE = 0.011

// The land with its woods standing a little above the fields, rough on top as treetops are. They keep off the ride and the sights.
// `trees`: which share of the treetops stands, and over 1 how much taller they are.
export function canopy(land: Land, trees: number, sights: readonly Prop[]): Grid<Float32Array> {
  const { heights, metre, block } = land
  const { cols, rows } = heights
  const data = Float32Array.from(heights.data)
  const lift = (TREE / metre) * Math.max(1, 0.5 + trees / 2)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const [u, v] = [i / (cols - 1), j / (rows - 1)]
      const wood = smooth(0.4, 0.73, sample(land.cover, u, v, WOOD) / 255)
      if (!wood || hash(i, j, 411) >= trees) continue
      const [x, z] = [(u * 2 - 1) * block.hx, (v * 2 - 1) * block.hz]
      const open = sights.reduce((least, s) => Math.min(least, smooth(s.wide * 0.8, s.wide * 1.15, Math.hypot(s.x - x, s.z - z))), 1 - landAt(land, land.ways, x, z, WAY) / 255)
      data[j * cols + i] += wood * open * lift * (0.55 + 0.75 * hash(i, j, 412))
    }
  }
  return { ...heights, data }
}
