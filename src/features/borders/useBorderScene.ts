import { useCallback, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useAppStore } from '../../store/useAppStore'
import { selectTrack } from '../../store/derived'
import type { MercatorFit } from '../../utils/gpx'
import type { RouteTransform } from '../../types'
import { ensureCountries, placesSettled, placesToAsk, useCountries } from './countries'
import type { LonLat } from './geo'
import { borderScene, EMPTY_SCENE, viewOf, type BorderScene, type ViewBox } from './scene'
import { bordersOf, isDimmed, type BorderSettings } from './types'

const NO_ROUTE: LonLat[] = []

// The route as lon/lat pairs, the same array while the track is the same.
export function useRouteLonLat(): LonLat[] {
  const points = useAppStore((s) => selectTrack(s)?.points)
  return useMemo(() => (points ? points.map((p) => [p.lon, p.lat] as LonLat) : NO_ROUTE), [points])
}

// The route's points from..to (track indices), the same array while they are the same.
export function useRouteSlice(from: number, to: number): LonLat[] {
  const route = useRouteLonLat()
  return useMemo(() => (from <= 0 && to >= route.length - 1 ? route : route.slice(Math.max(0, from), to + 1)), [route, from, to])
}

const roundView = (v: ViewBox): ViewBox => v.map((n) => Math.round(n * 100) / 100) as ViewBox

// The countries around the route, asked for while the borders are on; null fit or view: no route.
export interface BorderSceneState extends BorderScene {
  status: string
  // Asks again now, after a failed lookup.
  retry: () => void
}

export function useBorderScene(borders: BorderSettings, route: LonLat[], view: ViewBox | null): BorderSceneState {
  const { countries, status: lookup, version } = useCountries()
  const [x0, y0, x1, y1] = view ? roundView(view) : [0, 0, 0, 0]
  const hasView = view != null
  // Asked again in a new language, so the names follow it.
  const { language } = useTranslation().i18n
  useEffect(() => {
    if (!borders.shown || !route.length || !hasView) return
    const timer = setTimeout(() => ensureCountries(placesToAsk(route, [x0, y0, x1, y1])), 500)
    return () => clearTimeout(timer)
  }, [borders.shown, route, hasView, x0, y0, x1, y1, language])
  const scene = useMemo(() => (borders.shown && route.length && hasView ? borderScene(route, countries, [x0, y0, x1, y1]) : EMPTY_SCENE), [borders.shown, route, countries, hasView, x0, y0, x1, y1])
  // The same object while nothing changed, so what is built from it is not built again each render.
  // The lookup is shared by the map and every sticker: its 'ready' speaks for this view only once this view's
  // places were all asked (not still waiting out the pause, nor left for a later round).
  const status = useMemo(() => {
    if (lookup !== 'ready') return lookup
    if (!borders.shown || !route.length || !hasView) return 'idle'
    return placesSettled(placesToAsk(route, [x0, y0, x1, y1])) ? 'ready' : 'pending'
    // eslint-disable-next-line react-hooks/exhaustive-deps -- version marks each answer the lookup kept
  }, [lookup, version, borders.shown, route, hasView, x0, y0, x1, y1])
  const retry = useCallback(() => {
    if (route.length && hasView) ensureCountries(placesToAsk(route, [x0, y0, x1, y1]))
  }, [route, hasView, x0, y0, x1, y1])
  return useMemo(() => ({ ...scene, status, retry }), [scene, status, retry])
}

// The view of the whole map (all slides) for a fit and transform.
export function useMapView(fit: MercatorFit | null, transform: RouteTransform, width: number, height: number): ViewBox | null {
  const { x, y, scaleX, rotation } = transform
  return useMemo(() => (fit ? viewOf(fit, transform, width, height) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the transform is a new object each render
    [fit, x, y, scaleX, rotation, width, height])
}

export const dimmedCodes = (borders: BorderSettings, scene: BorderScene) => scene.countries.filter((c) => isDimmed(borders, c.code, scene.visited.has(c.code))).map((c) => c.code)

export const useMapBorders = () => bordersOf({ borders: useAppStore((s) => s.map.borders) })

// Around the route, a third wider each way: what a sticker shows, near enough for its chips.
export function routeView(route: LonLat[]): ViewBox | null {
  if (!route.length) return null
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of route) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
  }
  const dx = (x1 - x0) / 3 + 0.05
  const dy = (y1 - y0) / 3 + 0.05
  return [x0 - dx, y0 - dy, x1 + dx, y1 + dy]
}
