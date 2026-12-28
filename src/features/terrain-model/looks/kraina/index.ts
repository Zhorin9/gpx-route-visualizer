import type { Look } from '../look'
import { FORMS } from './forms'
import { EXTRA, SIGHT_FORMS } from './sightForms'
import { furnish } from './furnish'
import { GROUND, GROUND_COLOURS, WALL } from './paint'
import { DAY, NIGHT } from './palette'

const SUN = [-0.72, 0.62, -0.18] as const

export const kraina: Look = {
  id: 'kraina',
  palette: { day: DAY, night: NIGHT },
  light: {
    day: { sun: SUN, sunLight: [2.75, 2.5, 2.08], skyLight: [0.74, 0.79, 0.84], softness: 0.05, floor: [0.6, 0.48, 0.34], wall: 1, windows: 0, contrast: 0.3, saturation: 1, exposure: 1 },
    night: { sun: SUN, sunLight: [0.95, 1.12, 1.4], skyLight: [0.3, 0.37, 0.48], softness: 0.08, floor: [0.022, 0.032, 0.052], wall: 0.55, windows: 2.6, contrast: 0.3, saturation: 0.95, exposure: 1.15 },
  },
  route: { line: '#ff6a3d', edge: '#120a06', shine: '#ffd9c8' },
  ground: { glsl: GROUND, colours: GROUND_COLOURS },
  wall: WALL,
  extra: EXTRA,
  forms: { ...FORMS, ...SIGHT_FORMS },
  furnish,
}
