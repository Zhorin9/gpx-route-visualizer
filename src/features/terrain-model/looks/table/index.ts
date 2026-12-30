import { beltOf, REACH } from '../../data/belt'
import type { Land } from '../../data/land'
import { kraina } from '../kraina'
import { furnish } from '../kraina/furnish'
import { placeSights } from '../kraina/sights'
import type { Look, Prop } from '../look'
import { GROUND, GROUND_COLOURS, LAND_SURFACE, TABLE_SURFACE, WALL } from './paint'
import { DAY, NIGHT } from './palette'

const SUN = [-0.62, 0.6, -0.42] as const
const SMALLER = 0.8
// Boats go a little further out than the land.
const BOATS = 0.12

// Whatever stands wholly on the raised land, and boats close to it.
function standing(land: Land, props: readonly Prop[]): Prop[] {
  const { depth, shore } = beltOf(land)
  return props.filter((p) => {
    if (p.kind === 'boat' || p.sight?.kind === 'sailship') return depth(p.x, p.z) > -Math.min(BOATS, REACH) && shore(p.x, p.z) < -0.02
    return depth(p.x, p.z) > p.wide * 0.8 && (!!p.sight || shore(p.x, p.z) > 0.012)
  })
}

export const table: Look = {
  ...kraina,
  id: 'table',
  sheet: true,
  palette: { day: DAY, night: NIGHT },
  light: {
    day: { sun: SUN, sunLight: [2.45, 2.12, 1.68], skyLight: [0.44, 0.46, 0.5], softness: 0.06, floor: [0.5, 0.46, 0.44], shade: [0.17, 0.12, 0.08], wall: 1, windows: 0, contrast: 0.3, saturation: 1.02, exposure: 1 },
    night: { sun: SUN, sunLight: [0.95, 1.1, 1.36], skyLight: [0.28, 0.34, 0.44], softness: 0.08, floor: [0.34, 0.36, 0.44], shade: [0.02, 0.03, 0.07], wall: 0.55, windows: 2.6, contrast: 0.3, saturation: 0.95, exposure: 1.15 },
  },
  route: { line: '#d23a2a', edge: '#4a120c', shine: '#ffc2b2' },
  ground: { glsl: GROUND, colours: GROUND_COLOURS },
  surfaces: { ground: LAND_SURFACE, floor: TABLE_SURFACE },
  wall: WALL,
  heights: (land) => beltOf(land).heights,
  furnish: (land, much = { trees: 1, houses: 1 }) => standing(land, furnish(land, { ...much, trees: much.trees * 1.3 }, SMALLER)),
  sights: (land, choices) => standing(land, placeSights(land, choices)),
}
