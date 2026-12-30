import type { Look } from '../look'
import { FORMS } from './forms'
import { BUILDING_FORMS } from './buildingForms'
import { SIGHT_FORMS } from './sightForms'
import { furnish } from './furnish'
import { GROUND, GROUND_COLOURS, WALL } from './paint'
import { DAY, NIGHT } from './palette'
import { placeSights } from './sights'
import { Body, EXTRA } from './body'
import { townForms } from '../townForms'

const SUN = [-0.72, 0.62, -0.18] as const

export const kraina: Look = {
  id: 'kraina',
  palette: { day: DAY, night: NIGHT },
  light: {
    day: { sun: SUN, sunLight: [2.75, 2.5, 2.08], skyLight: [0.74, 0.79, 0.84], softness: 0.05, floor: [0.6, 0.48, 0.34], shade: [0.17, 0.12, 0.08], wall: 1, windows: 0, contrast: 0.3, saturation: 1, exposure: 1 },
    night: { sun: SUN, sunLight: [0.95, 1.12, 1.4], skyLight: [0.3, 0.37, 0.48], softness: 0.08, floor: [0.022, 0.032, 0.052], shade: [0.02, 0.03, 0.07], wall: 0.55, windows: 2.6, contrast: 0.3, saturation: 0.95, exposure: 1.15 },
  },
  route: { line: '#ff6a3d', edge: '#120a06', shine: '#ffd9c8' },
  boards: {
    day: { plate: '#fbf5e6', edge: '#c9b48c', ink: '#3a2c1f', post: '#8a6748', postDark: '#6b4d35', shade: 'rgba(45, 30, 15, 0.42)' },
    night: { plate: '#e4dccd', edge: '#8d8796', ink: '#232a3c', post: '#6d6470', postDark: '#4b4656', shade: 'rgba(6, 10, 22, 0.6)' },
  },
  tags: {
    day: { plate: '#4a3226', edge: 'rgba(252, 243, 223, 0.16)', ink: '#fcf3df', shade: 'rgba(30, 18, 8, 0.42)' },
    night: { plate: '#4d372c', edge: 'rgba(252, 243, 223, 0.34)', ink: '#fcf3df', shade: 'rgba(4, 7, 16, 0.65)' },
  },
  ground: { glsl: GROUND, colours: GROUND_COLOURS },
  wall: WALL,
  extra: EXTRA,
  forms: { ...FORMS, ...BUILDING_FORMS, ...townForms({ body: () => new Body(), sides: 14, over: 0.05, fewer: 1 }), ...SIGHT_FORMS },
  riderSides: 10,
  furnish,
  sights: placeSights,
}
