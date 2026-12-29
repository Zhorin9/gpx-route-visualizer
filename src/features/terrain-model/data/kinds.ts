import type { Kind } from './districts'

// One way a kind can look; every look has all the forms.
export interface Variant {
  form: string
  // How often next to the others of its kind.
  weight: number
  // Width, height and depth of the form, and how tall it comes out in heights.
  size: readonly [number, number, number]
  tall: number
  // Names of colours in the palettes.
  colours: readonly [string, string]
  only?: 'city' | 'country'
}

type Props = Record<string, unknown>

// How the map tells a kind. Area in square metres, asked only of what is drawn as an area.
export interface OnMap {
  layer: 'poi' | 'landuse' | 'building'
  is: (p: Props) => boolean
  area?: readonly [least: number, most: number]
  // Only its shore on the sea or a dock.
  bySea?: boolean
  // Only within land of this use.
  within?: string
  // 0–1; the greater come first.
  weight?: (p: Props, area: number) => number
}

interface Landmark {
  on: OnMap
  // How many a block takes and how far apart they stand; `wide` is the ground each needs.
  most: number
  apart: number
  wide: number
  // How uneven the ground under it may be, in parts of `wide`.
  uneven?: number
  // Turned to the water.
  toWater?: boolean
  variants: readonly Variant[]
}

const alike = (form: string, size: number, tall: number, colours: Variant['colours'], more: Partial<Variant> = {}): Variant => ({ form, weight: 1, size: [size, size, size], tall, colours, ...more })

// Single buildings the map names or shows. The first ones get their places first.
// A new kind is a row here and its forms in `looks/townForms.ts`.
export const LANDMARKS = {
  // Nothing else in an industrial area is as high and thin.
  plant: {
    on: { layer: 'building', is: (p) => Number(p.render_height) >= 60, area: [8, 250], within: 'industrial' },
    most: 2, apart: 0.35, wide: 0.026,
    variants: [alike('stacks', 0.022, 2.3, ['shed', 'signal']), alike('coolingTower', 0.022, 1.9, ['shed', 'signal'])],
  },
  harbour: {
    on: { layer: 'landuse', is: (p) => p.class === 'industrial', area: [20_000, Infinity], bySea: true },
    most: 4, apart: 0.085, wide: 0.02, toWater: true,
    variants: [alike('quayCrane', 0.021, 1.75, ['crane', 'accent']), alike('jibCrane', 0.02, 1.8, ['crane', 'accent'])],
  },
  stadium: {
    on: { layer: 'landuse', is: (p) => p.class === 'stadium', area: [10_000, Infinity], weight: (_, area) => area / 60_000 },
    most: 2, apart: 0.3, wide: 0.026, uneven: 0.25,
    variants: [alike('stadium', 0.0235, 0.95, ['accent', 'pitch'], { weight: 3 }), alike('stands', 0.0225, 0.75, ['accent', 'pitch'], { weight: 2 })],
  },
  station: {
    on: { layer: 'poi', is: (p) => p.class === 'railway' && (p.subclass === 'station' || p.subclass === 'halt'), weight: (p) => (p.subclass === 'station' ? 1 : 0) },
    most: 3, apart: 0.25, wide: 0.026, uneven: 0.5,
    variants: [alike('stationHall', 0.0235, 1.05, ['front', 'train'], { only: 'city' }), alike('stationHouse', 0.0215, 0.9, ['front', 'train'], { weight: 0.5 })],
  },
  hut: {
    on: { layer: 'poi', is: (p) => p.subclass === 'alpine_hut' },
    most: 4, apart: 0.12, wide: 0.018,
    variants: [alike('hut', 0.0165, 1.5, ['wall', 'roof']), alike('hutCross', 0.0165, 1.5, ['wall', 'roof'])],
  },
  fire: {
    on: { layer: 'poi', is: (p) => p.class === 'fire_station' },
    most: 3, apart: 0.25, wide: 0.018,
    variants: [alike('fireHouse', 0.0155, 1.6, ['wall', 'signal'], { only: 'country' }), alike('fireStation', 0.0165, 1.5, ['front', 'signal'], { only: 'city' })],
  },
  school: {
    on: { layer: 'landuse', is: (p) => p.class === 'school', area: [2000, Infinity], weight: (_, area) => area / 40_000 },
    most: 4, apart: 0.3, wide: 0.022, uneven: 0.5,
    variants: [alike('school', 0.0195, 0.75, ['panel', 'pitch']), alike('schoolOld', 0.019, 1.25, ['front', 'roof'])],
  },
} satisfies Record<string, Landmark>

export type LandmarkKind = keyof typeof LANDMARKS
export const landmarkOf = (kind: string): Landmark | undefined => (Object.hasOwn(LANDMARKS, kind) ? LANDMARKS[kind as LandmarkKind] : undefined)

// The rest of the town: houses are told apart by where they stand.
export type TownKind = Kind | 'cottage' | 'highland'

// `reach`: how far the middle line of a long one goes to each side.
export const TOWN: Record<TownKind, { reach: number; variants: readonly Variant[] }> = {
  house: {
    reach: 0,
    variants: [
      { form: 'house', weight: 45, size: [0.0112, 0.0112, 0.0112], tall: 2.2, colours: ['wall', 'roof'] },
      { form: 'tallHouse', weight: 25, size: [0.0112, 0.0112, 0.0112], tall: 2.8, colours: ['wall', 'roof'] },
      { form: 'villa', weight: 30, size: [0.0114, 0.0112, 0.0116], tall: 2.3, colours: ['wall', 'roof'] },
    ],
  },
  cottage: {
    reach: 0,
    variants: [
      { form: 'house', weight: 40, size: [0.0112, 0.0112, 0.0112], tall: 2.2, colours: ['wall', 'roof'] },
      { form: 'villa', weight: 15, size: [0.0114, 0.0112, 0.0116], tall: 2.3, colours: ['wall', 'roof'] },
      { form: 'homestead', weight: 25, size: [0.0135, 0.0112, 0.0112], tall: 1.7, colours: ['wall', 'roof'] },
      { form: 'barn', weight: 20, size: [0.013, 0.0112, 0.0112], tall: 1.9, colours: ['plank', 'roof'] },
    ],
  },
  highland: {
    reach: 0,
    variants: [
      { form: 'chalet', weight: 55, size: [0.0112, 0.0112, 0.0112], tall: 2.6, colours: ['wall', 'plank'] },
      { form: 'house', weight: 25, size: [0.0112, 0.0112, 0.0112], tall: 2.2, colours: ['wall', 'roof'] },
      { form: 'barn', weight: 20, size: [0.012, 0.0112, 0.0108], tall: 1.9, colours: ['plank', 'roof'] },
    ],
  },
  tenement: {
    reach: 0,
    variants: [
      { form: 'tenement', weight: 50, size: [0.0112, 0.0112, 0.0118], tall: 3.3, colours: ['front', 'roof'] },
      { form: 'gabled', weight: 25, size: [0.0112, 0.0112, 0.0118], tall: 3.4, colours: ['front', 'roof'] },
      { form: 'corner', weight: 25, size: [0.0112, 0.0112, 0.0118], tall: 3.7, colours: ['front', 'roof'] },
    ],
  },
  block: {
    reach: 0.0165,
    variants: [
      { form: 'block', weight: 60, size: [0.0235, 0.0135, 0.0225], tall: 2.4, colours: ['panel', 'accent'] },
      { form: 'balconies', weight: 40, size: [0.0235, 0.0135, 0.0225], tall: 2.1, colours: ['panel', 'accent'] },
    ],
  },
  high: {
    reach: 0.0085,
    variants: [
      { form: 'high', weight: 60, size: [0.0155, 0.0122, 0.0235], tall: 4.7, colours: ['panel', 'accent'] },
      { form: 'twoHigh', weight: 40, size: [0.0155, 0.0122, 0.0185], tall: 5, colours: ['panel', 'accent'] },
    ],
  },
  hall: {
    reach: 0.012,
    variants: [
      { form: 'hall', weight: 40, size: [0.0215, 0.0205, 0.0205], tall: 0.9, colours: ['shed', 'shedRoof'] },
      { form: 'store', weight: 35, size: [0.0215, 0.0205, 0.0205], tall: 0.9, colours: ['shed', 'shedRoof'] },
      { form: 'silos', weight: 25, size: [0.0215, 0.0205, 0.0205], tall: 1.1, colours: ['shed', 'shedRoof'] },
    ],
  },
}

// `at` is 0–1. Undefined only where none belongs.
export function pickVariant(variants: readonly Variant[], at: number, city = false): Variant | undefined {
  const fit = variants.filter((v) => !v.only || (v.only === 'city') === city)
  let left = at * fit.reduce((sum, v) => sum + v.weight, 0)
  return fit.find((v) => (left -= v.weight) < 0) ?? fit.at(-1)
}
