import type { MercatorFit } from '../../utils/gpx'
import type { RouteTransform } from '../../types'
import { borderMarks, drawBorderMarks, marksLook, NO_MARKS, type BorderMarks, type Park } from '../borders/marks'
import type { BorderScene } from '../borders/scene'
import type { LonLat } from '../borders/geo'
import { bordersOf } from '../../core/model/borders'
import { frameAt } from './model/placement'
import { lightGround } from './model/styles'
import type { MapSettings } from '../../core/model/map'

export interface BorderMarksInput {
  settings: MapSettings
  fit: MercatorFit | null
  transform: RouteTransform
  scene: BorderScene
  route: LonLat[]
  parks: Park[]
  width: number
  height: number
  unit: number
}

// Names, crossing strokes and park names over the map: the same in the preview and in the file.
export function mapBorderMarks(input: BorderMarksInput): BorderMarks {
  const borders = bordersOf(input.settings)
  if (!borders.shown || !input.fit || input.settings.kind !== 'tiles') return NO_MARKS
  const { fit, transform } = input
  return borderMarks({
    settings: borders,
    countries: input.scene.countries,
    visited: input.scene.visited,
    crossings: input.scene.crossings,
    route: input.route,
    parks: input.parks,
    project: (p) => frameAt(fit, transform, p),
    width: input.width,
    height: input.height,
    unit: input.unit,
  })
}

// The card style's fonts the names take when they have none of their own.
export interface StyleFonts {
  data: string
  title: string
}

export const styleFonts = (s: { statsStyle: { fontFamily: string }; titleStyle: { fontFamily: string } }): StyleFonts => ({ data: s.statsStyle.fontFamily, title: s.titleStyle.fontFamily })

export function drawMapBorderMarks(ctx: CanvasRenderingContext2D, marks: BorderMarks, settings: MapSettings, fonts: StyleFonts, scale: number) {
  if (!marks.labels.length && !marks.ticks.length && !marks.parks.length) return
  drawBorderMarks(ctx, marks, marksLook(bordersOf(settings), lightGround(settings), fonts), scale)
}
