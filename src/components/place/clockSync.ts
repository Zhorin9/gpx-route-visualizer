import i18n from '../../i18n'
import { selectTrack } from '../../store/derived'
import { useAppStore } from '../../store/useAppStore'
import { cameraKey, formatClockOffset, hasTrackTimes, photoTime, trackTimeAt } from '../../utils/photoClock'
import { TIME_SLACK_MS } from '../../utils/series'

export const cameraLabel = (camera: string) => camera || i18n.t('photosOnMap.unknownCamera')

// How far the camera's clock (as set now) is from the track's at that point, when that is more than
// the matching lets slip; null when there is nothing to compare or the clock is right.
export function clockGap(photoId: number, trackPos: number): { camera: string; diff: number; offset: number } | null {
  const s = useAppStore.getState()
  const geo = s.photos.find((p) => p.id === photoId)?.geo
  const points = selectTrack(s)?.points
  if (geo?.time === undefined || !points || !hasTrackTimes(points)) return null
  const trackTime = trackTimeAt(points, trackPos)
  const time = photoTime(geo, s.cameraClocks)
  if (trackTime == null || time === undefined) return null
  const diff = trackTime - time
  if (Math.abs(diff) <= TIME_SLACK_MS) return null
  // To the minute, as the panel shows it: a drop by hand is no more precise than that.
  return { camera: cameraKey(geo), diff, offset: Math.round((trackTime - geo.time) / 60_000) * 60_000 }
}

// A photo with a time put by hand on a point of a route with times tells how wrong its camera's clock
// is (a time zone, a clock running late): offered in a toast, set for all that camera's photos at once.
//
// Called after a photo from the pool is dropped on the route. HOOK for moving a place's dot by hand
// (PLAN-przesuwanie-miejsc): once the dot of a place with a photo is let go at a new trackPos, call
// offerClockSync(waypoint.photoId, newTrackPos). updateWaypoint({ trackPos }) already takes the
// place's pinnedBy off.
export function offerClockSync(photoId: number, trackPos: number) {
  const gap = clockGap(photoId, trackPos)
  if (!gap) return
  const { camera, diff, offset } = gap
  const store = useAppStore.getState()
  store.showToast(i18n.t('photosOnMap.clockDiffers', { camera: cameraLabel(camera), diff: formatClockOffset(diff) }), {
    label: i18n.t('photosOnMap.clockSet'),
    run: () => {
      useAppStore.getState().setCameraClock(camera, offset)
      useAppStore.getState().showToast(i18n.t('photosOnMap.clockWasSet', { camera: cameraLabel(camera), offset: formatClockOffset(offset) }), 'undo')
    },
  })
}
