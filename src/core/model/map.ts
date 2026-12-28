import { DEFAULT_BORDERS, type BorderSettings } from './borders'
import { DEFAULT_EMBROIDERY, type EmbroiderySettings } from './embroidery'
import { DEFAULT_PAPER, type PaperSettings } from './paper'

export interface MapPalette {
  land: string
  water: string
  green: string
  road: string
  label: string
}

export type TreeKind = 'conifer' | 'mixed' | 'broadleaf'

export interface SketchSettings {
  // How the sea and lakes are marked inside their shores; none leaves them blank.
  water: 'hatch' | 'wash' | 'none'
  // The coastline and lake outlines, apart from the water's marking.
  shores: boolean
  // How much the pen trembles, 0.5–2.
  roughness: number
  // Off: a see-through frame with only the lines and names (cutaways over footage).
  paper: boolean
  // Off: no roads or rivers; lakes, the sea and the places stay.
  lines: boolean
  marks: 'icons' | 'dots'
  // All below are absent, so off, in sketches saved before them.
  peaks?: boolean
  forest?: boolean
  // Absent: conifers.
  trees?: TreeKind
  // Small lakes and streams.
  lakes?: boolean
  tint?: boolean
  summits?: boolean
  crayon?: boolean
  ends?: boolean
  compass?: boolean
  // The ribbon waits here for its sketch while another map is shown.
  ribbon?: boolean
}

// Odcinek: one bracket and its length; checker: four fields, 0 · half · whole; ticks: a line cut in quarters.
export type ScaleBarVariant = 'segment' | 'checker' | 'ticks'

// A scale bar on the card, only over a map and only in images (never in video).
export interface ScaleBarSettings {
  shown: boolean
  variant: ScaleBarVariant
  // The longest the bar may be, in frame pixels; the round length chosen fills half to all of it.
  width: number
  // Label size in frame pixels; the bar's height and stroke follow it.
  size: number
  // null: the stats colour.
  color: string | null
  shadow: boolean
}

export const DEFAULT_SCALE_BAR: ScaleBarSettings = { shown: false, variant: 'segment', width: 300, size: 26, color: null, shadow: true }

export interface MapSettings {
  kind: 'tiles' | 'sketch' | 'paper' | 'embroidery'
  sketch: SketchSettings
  styleId: string
  // null keeps the style's own colours.
  palette: MapPalette | null
  // -1 lightens to white, 1 darkens to black.
  dim: number
  // 1 = as drawn, 0 = grey.
  saturation: number
  // In frame pixels.
  blur: number
  // Over the ground colour; the route and texts stay at full strength.
  opacity: number
  ground: string
  // 0–1, towards the ground colour at each slide's edges.
  vignette: number
  sepia: number
  // 0–1.
  grain: number
  labels: boolean
  hillshade: boolean
  // creditColor null: the stats colour.
  creditSize: number
  creditColor: string | null
  // Absent from documents saved before the scale bar.
  scaleBar?: ScaleBarSettings
  // Absent from documents saved before the borders.
  borders?: BorderSettings
  // Absent from documents saved before the paper mountains.
  paper?: PaperSettings
  // Absent from documents saved before the embroidery.
  embroidery?: EmbroiderySettings
}

// What a newly chosen sketch starts with.
export const SKETCH_EXTRAS = { peaks: true, forest: true, lakes: true, tint: true, summits: true, crayon: true, ends: true, compass: true } as const

// Whether the sketch needs the closer tiles and the ground's heights.
export const needsSketchExtras = (s: SketchSettings) => !!(s.peaks || s.forest || s.lakes || s.tint || s.summits)

export const DEFAULT_MAP: MapSettings = {
  kind: 'tiles',
  sketch: { water: 'hatch', shores: true, roughness: 1, paper: true, lines: true, marks: 'icons' },
  styleId: 'liberty',
  palette: null,
  dim: 0,
  saturation: 1,
  blur: 0,
  opacity: 1,
  ground: '#1f1a14',
  vignette: 0,
  sepia: 0,
  grain: 0,
  labels: true,
  hillshade: false,
  // The smallest the slider allows: the credit has to be there, not to be read first.
  creditSize: 6,
  creditColor: null,
  scaleBar: DEFAULT_SCALE_BAR,
  borders: DEFAULT_BORDERS,
}

export const mapIsSeeThrough = (map: MapSettings) => map.kind === 'sketch' && !map.sketch.paper

export const scaleBarOf = (map: MapSettings): ScaleBarSettings => ({ ...DEFAULT_SCALE_BAR, ...map.scaleBar })

export const paperOf = (map: Pick<MapSettings, 'paper'>): PaperSettings => ({ ...DEFAULT_PAPER, ...map.paper })

export const embroideryOf = (map: Pick<MapSettings, 'embroidery'>): EmbroiderySettings => ({ ...DEFAULT_EMBROIDERY, ...map.embroidery })

export const MAP_CREDIT_KIND = 'mapCredit'
export const SCALE_BAR_KIND = 'scaleBar'
