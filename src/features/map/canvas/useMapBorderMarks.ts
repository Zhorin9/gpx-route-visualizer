import { useMemo } from 'react'
import { FORMATS } from '../../../core/formats/registry'
import { useViewTransform } from '../../../core/route/view'
import { useTrackFit } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import { useParks } from '../../borders/scene'
import { useBorderScene, useMapView, useRouteLonLat } from '../../borders/useBorderScene'
import { parkKey } from '../../borders/parks'
import { bordersOf } from '../../../core/model/borders'
import { mapBorderMarks } from '../borderMarks'

// The names and strokes over the background map, where they stand on the whole carousel; the overlay draws them,
// the handles over the stage move them.
export function useMapBorderMarks() {
  const settings = useAppStore((s) => s.map)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const slideCount = useAppStore((s) => s.slides.length)
  const dataFont = useAppStore((s) => s.statsStyle.fontFamily)
  const titleFont = useAppStore((s) => s.titleStyle.fontFamily)
  const onMap = useAppStore((s) => s.collage.bgKind === 'map')
  const fit = useTrackFit()
  const transform = useViewTransform()
  const { w, h } = FORMATS[aspectKey]
  const width = w * slideCount
  const borders = bordersOf(settings)
  const route = useRouteLonLat()
  const view = useMapView(fit, transform, width, h)
  const scene = useBorderScene(borders, route, view)
  const parks = useParks(parkKey(route))
  const { x, y, scaleX, rotation } = transform
  const marks = useMemo(
    () => mapBorderMarks({ settings, fit, transform, scene, route, parks, width, height: h, unit: w }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the transform is a new object each render
    [settings, fit, x, y, scaleX, rotation, scene, route, parks, width, h, w],
  )
  const fonts = useMemo(() => ({ data: dataFont, title: titleFont }), [dataFont, titleFont])
  const shown = onMap && borders.shown && settings.kind === 'tiles'
  return { settings, borders, marks, fonts, height: h, unit: w, shown }
}
