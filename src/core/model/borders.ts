import { toneOf } from '../../utils/color'

export type BorderLine = 'dash' | 'dots' | 'solid'
// What is drawn: nothing, the countries' borders, or also the regions' (provinces, voivodeships).
export type BorderLevel = 'none' | 'countries' | 'regions'
// Whose names stand by a border: the visited countries alone, or their neighbours too.
export type NameWhich = 'visited' | 'neighbours'
export type LabelCase = 'upper' | 'normal'
// The light or dark ring round the letters; auto takes the one opposite to the text.
export type LabelHalo = 'auto' | 'light' | 'dark' | 'none'
// The park's edge: a line with a soft band inside, the line alone, or a light fill.
export type ParkLook = 'band' | 'line' | 'fill'

export interface LabelLook {
  // Percent of the standard size.
  size: number
  // null: the card style's font (the data font for countries, the title font for parks).
  font: string | null
  case: LabelCase
  italic: boolean
  // null: the line's colour for countries, the park's for parks.
  color: string | null
  halo: LabelHalo
}

// A name moved by hand, in frame pixels from where it would stand.
export type LabelOffset = [number, number]

export interface BorderSettings {
  shown: boolean
  level: BorderLevel
  line: BorderLine
  // null: ink on light maps and photos of the ground, paper on dark ones; the casing follows the line.
  color: string | null
  // Each country's name on its side of the border.
  names: boolean
  // A short stroke across the route where it crosses a border.
  crossings: boolean
  // National parks and protected areas the route passes through.
  parks: boolean
  // „Tylko odwiedzone”: the countries the route does not enter are dimmed.
  dimUnvisited: boolean
  // Exceptions set by hand, by ISO code: true dims a country, false keeps it bright.
  dim: Record<string, boolean>
  nameWhich: NameWhich
  nameLook: LabelLook
  // null: green, lighter on dark ground.
  parkColor: string | null
  parkLook: ParkLook
  parkNames: boolean
  parkLabel: LabelLook
  // By label id (see marks.ts).
  offsets: Record<string, LabelOffset>
}

export const DEFAULT_NAME_LOOK: LabelLook = { size: 100, font: null, case: 'upper', italic: false, color: null, halo: 'auto' }
export const DEFAULT_PARK_LABEL: LabelLook = { size: 100, font: null, case: 'normal', italic: true, color: null, halo: 'auto' }

export const DEFAULT_BORDERS: BorderSettings = {
  shown: false,
  level: 'countries',
  line: 'dash',
  color: null,
  names: true,
  crossings: false,
  parks: false,
  dimUnvisited: false,
  dim: {},
  nameWhich: 'neighbours',
  nameLook: DEFAULT_NAME_LOOK,
  parkColor: null,
  parkLook: 'band',
  parkNames: true,
  parkLabel: DEFAULT_PARK_LABEL,
  offsets: {},
}

export const BORDER_LEVELS: BorderLevel[] = ['none', 'countries', 'regions']
export const BORDER_LINES: BorderLine[] = ['dash', 'dots', 'solid']

export const NAME_WHICH: NameWhich[] = ['visited', 'neighbours']
export const LABEL_CASES: LabelCase[] = ['upper', 'normal']
export const LABEL_HALOS: LabelHalo[] = ['auto', 'light', 'dark', 'none']
export const PARK_LOOKS: ParkLook[] = ['band', 'line', 'fill']

export const bordersOf = (x: { borders?: Partial<BorderSettings> }): BorderSettings => ({
  ...DEFAULT_BORDERS,
  ...x.borders,
  nameLook: { ...DEFAULT_NAME_LOOK, ...x.borders?.nameLook },
  parkLabel: { ...DEFAULT_PARK_LABEL, ...x.borders?.parkLabel },
})

// What the map's style itself depends on; names, their looks and offsets are drawn over it.
export const styleBorders = (b: BorderSettings) => [b.shown, b.level, b.line, b.color, b.parks, b.parkColor, b.parkLook]

export const drawsBorders = (b: BorderSettings) => b.shown && b.level !== 'none'
export const drawsParks = (b: BorderSettings) => b.shown && b.parks

// Whether a country is dimmed: the „only visited” rule, unless a click said otherwise.
export function isDimmed(b: BorderSettings, code: string, visited: boolean): boolean {
  return b.dim[code] ?? (b.dimUnvisited && !visited)
}

export const BORDER_INK = '#241a26'
export const BORDER_PAPER = '#fbfbf8'
const DARK_CASING = '#1c1c1e'

export const parkGreen = (lightGround: boolean) => (lightGround ? '#3f7d3a' : '#9fd18a')
export const parkColors = (b: Pick<BorderSettings, 'parkColor'>, lightGround: boolean) => {
  const line = b.parkColor ?? parkGreen(lightGround)
  return { line, casing: toneOf(line) === 'light' ? DARK_CASING : BORDER_PAPER }
}

// The ring round a name: auto is the text's opposite.
export function haloColor(halo: LabelHalo, text: string): string | null {
  if (halo === 'none') return null
  if (halo === 'light') return BORDER_PAPER
  if (halo === 'dark') return DARK_CASING
  return toneOf(text) === 'light' ? DARK_CASING : BORDER_PAPER
}

// The casing is the line's opposite, so the line reads on any ground.
export function borderColors(b: Pick<BorderSettings, 'color'>, lightGround: boolean): { line: string; casing: string } {
  const line = b.color ?? (lightGround ? BORDER_INK : BORDER_PAPER)
  return { line, casing: toneOf(line) === 'light' ? DARK_CASING : BORDER_PAPER }
}
