import type { Look } from '../look'
import { EXTRA } from '../kraina/body'
import { furnish } from '../kraina/furnish'
import { placeSights } from '../kraina/sights'
import { fold } from './fold'
import { FORMS } from './forms'
import { GROUND, GROUND_COLOURS, LEDGES, WALL } from './paint'
import { DAY, NIGHT } from './palette'

const SUN = [-0.72, 0.66, -0.2] as const
const LARGER = 1.55

export const origami: Look = {
  id: 'origami',
  palette: { day: DAY, night: NIGHT },
  light: {
    day: { sun: SUN, sunLight: [2.2, 2.08, 1.9], skyLight: [0.72, 0.75, 0.8], softness: 0.05, floor: [0.6, 0.59, 0.54], shade: [0.16, 0.17, 0.17], wall: 1, windows: 0, contrast: 0.25, saturation: 1, exposure: 1 },
    night: { sun: SUN, sunLight: [0.95, 1.1, 1.36], skyLight: [0.3, 0.36, 0.47], softness: 0.08, floor: [0.026, 0.034, 0.05], shade: [0.02, 0.03, 0.07], wall: 0.4, windows: 2.4, contrast: 0.28, saturation: 0.92, exposure: 1.1 },
  },
  route: { line: '#f57f3b', edge: '#fffdf7', shine: '#23302c', ribbon: true },
  paperClouds: { day: '#fbf9f1', night: '#b4b9ca' },
  boards: {
    day: { plate: '#fffefa', edge: '#d5d1c4', ink: '#26302d', post: '#b3a588', postDark: '#94876d', shade: 'rgba(35, 42, 40, 0.36)' },
    night: { plate: '#e3e5ea', edge: '#8f96a8', ink: '#222a3a', post: '#7d8498', postDark: '#5b6278', shade: 'rgba(6, 10, 22, 0.6)' },
  },
  tags: {
    day: { plate: '#2b3431', edge: 'rgba(255, 253, 247, 0.14)', ink: '#fffdf7', shade: 'rgba(25, 32, 30, 0.4)' },
    night: { plate: '#333d50', edge: 'rgba(235, 240, 250, 0.34)', ink: '#f4f5f8', shade: 'rgba(4, 7, 16, 0.65)' },
  },
  ground: { glsl: GROUND, colours: GROUND_COLOURS },
  fold,
  ledges: LEDGES,
  wall: WALL,
  extra: EXTRA,
  forms: FORMS,
  riderSides: 5,
  // Mostly firs: a fold makes a better fir than a round crown.
  furnish: (land, much) =>
    furnish(land, much, LARGER).map((p) => {
      if (p.kind !== 'leafy' || p.seed < 0.35) return p
      const paint = { name: 'fir', pick: p.paint[0].pick }
      return { ...p, kind: 'fir', paint: [paint, paint] as const, tall: p.size[1] * 2.95 }
    }),
  sights: placeSights,
}
