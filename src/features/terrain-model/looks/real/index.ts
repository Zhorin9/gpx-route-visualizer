import type { Look } from '../look'
import { kraina } from '../kraina'
import { furnish } from '../kraina/furnish'
import { placeSights } from '../kraina/sights'
import { canopy } from './canopy'
import { GROUND, GROUND_COLOURS, WALL } from './paint'
import { DAY, NIGHT } from './palette'

const SUN = [-0.76, 0.5, -0.3] as const
const SMALLER = 0.62
// Small houses stand closer, so fewer of the places are taken.
const FEWER = 0.75

export const real: Look = {
  ...kraina,
  id: 'real',
  photo: true,
  palette: { day: DAY, night: NIGHT },
  light: {
    day: { sun: SUN, sunLight: [3.7, 3.35, 2.85], skyLight: [0.46, 0.53, 0.63], softness: 0.05, floor: [0.017, 0.0175, 0.0185], shade: [0.02, 0.02, 0.02], wall: 1, windows: 0, contrast: 0.42, saturation: 1.05, exposure: 1 },
    night: { sun: SUN, sunLight: [1.05, 1.22, 1.52], skyLight: [0.24, 0.3, 0.41], softness: 0.08, floor: [0.007, 0.0095, 0.015], shade: [0.01, 0.015, 0.03], wall: 0.7, windows: 2.6, contrast: 0.34, saturation: 0.9, exposure: 1.2 },
  },
  boards: {
    day: { plate: '#ffffff', edge: '#c9c7c0', ink: '#1b1b1a', post: '#f1efe9', postDark: '#b9b6ae', shade: 'rgba(0, 0, 0, 0.5)' },
    night: { plate: '#dfe2e8', edge: '#8b909d', ink: '#1b1f2a', post: '#a9aebb', postDark: '#747a89', shade: 'rgba(0, 0, 0, 0.6)' },
  },
  tags: {
    day: { plate: '#1d1f20', edge: 'rgba(255, 255, 255, 0.24)', ink: '#f4f2ec', shade: 'rgba(0, 0, 0, 0.5)' },
    night: { plate: '#1d2430', edge: 'rgba(225, 233, 248, 0.34)', ink: '#f1f3f8', shade: 'rgba(0, 0, 0, 0.6)' },
  },
  ground: { glsl: GROUND, colours: GROUND_COLOURS },
  wall: WALL,
  // The woods are the land's own shape here.
  furnish: (land, { houses, sights } = { trees: 1, houses: 1 }) => furnish(land, { trees: 0, houses: houses * FEWER, sights }, SMALLER),
  heights: (land, { trees, sights }) => canopy(land, trees, placeSights(land, sights)),
}
