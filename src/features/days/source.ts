import { dayBreaks, selectRouteDays, selectRouteParts, selectTrack, trackDays } from '../../store/derived'
import { seriesRoute } from '../../utils/series'
import type { AppState } from '../../store/types'
import type { TripSource } from './model'

export function selectTripSource(s: AppState): TripSource {
  const track = selectTrack(s)
  return {
    route: seriesRoute(track?.points ?? null, dayBreaks(selectRouteDays(s))),
    parts: selectRouteParts(s),
    trackDays: trackDays(track),
    waypoints: s.waypoints,
    photos: s.photos,
    clocks: s.cameraClocks,
    title: s.texts.find((t) => t.role === 'title')?.text.trim() || s.routeSource?.name || '',
  }
}
