import type { GpxPoint, PhotoGeo } from '../types'

// Per camera (PhotoGeo.camera, '' for an unknown one): milliseconds to add to the time in its EXIF.
// Sets a camera's wrong time zone or a clock that runs late, once for all its photos.
export type CameraClocks = Record<string, number>

export const NO_CLOCKS: CameraClocks = {}

export const cameraKey = (geo: PhotoGeo | undefined) => geo?.camera ?? ''

export const clockOffset = (geo: PhotoGeo | undefined, clocks: CameraClocks) => clocks[cameraKey(geo)] ?? 0

// When the photo was taken, by the camera's clock set right; undefined without a time in the file.
export function photoTime(geo: PhotoGeo | undefined, clocks: CameraClocks): number | undefined {
  return geo?.time === undefined ? undefined : geo.time + clockOffset(geo, clocks)
}

interface TimeIndex {
  times: Float64Array
  indices: Int32Array
}

// The track's points with a time, in time order: built once per track, so each photo is a binary search.
const timeIndexes = new WeakMap<readonly GpxPoint[], TimeIndex>()

function timeIndex(points: readonly GpxPoint[]): TimeIndex {
  let index = timeIndexes.get(points)
  if (index) return index
  const timed: number[] = []
  points.forEach((p, i) => {
    if (p.time != null) timed.push(i)
  })
  // Stable: of two points at the same moment the earlier one comes first, as a walk along the track would find it.
  timed.sort((a, b) => points[a].time! - points[b].time! || a - b)
  index = { times: Float64Array.from(timed, (i) => points[i].time!), indices: Int32Array.from(timed) }
  timeIndexes.set(points, index)
  return index
}

// Is there a single time in the track? A planned route (Komoot) has none.
export function hasTrackTimes(points: readonly GpxPoint[] | null | undefined): boolean {
  return Boolean(points?.length) && timeIndex(points!).times.length > 0
}

// The point recorded nearest to that moment, if within slack.
export function nearestTimeIndex(points: readonly GpxPoint[], time: number, slack: number): number | null {
  const { times, indices } = timeIndex(points)
  if (!times.length) return null
  let lo = 0
  let hi = times.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (times[mid] < time) lo = mid + 1
    else hi = mid
  }
  // lo is the first at or after the moment; the one before it may be nearer.
  let best = -1
  let bestGap = Infinity
  for (const k of [lo - 1, lo]) {
    if (k < 0 || k >= times.length) continue
    const gap = Math.abs(times[k] - time)
    if (gap < bestGap || (gap === bestGap && indices[k] < indices[best])) {
      best = k
      bestGap = gap
    }
  }
  return best >= 0 && bestGap <= slack ? indices[best] : null
}

// The track's time at a fractional point index, from the recorded times around it.
export function trackTimeAt(points: readonly GpxPoint[], pos: number): number | null {
  const i = Math.max(0, Math.min(points.length - 1, Math.floor(pos)))
  const a = points[i]?.time
  const b = points[Math.min(points.length - 1, i + 1)]?.time
  if (a == null) return b ?? null
  if (b == null) return a
  return a + (b - a) * (pos - i)
}

// "+2 h 58 min", "−15 min", "0 min": to the minute, which is all a clock offset needs.
export function formatClockOffset(ms: number): string {
  const minutes = Math.round(ms / 60_000)
  if (minutes === 0) return '0 min'
  const sign = minutes < 0 ? '−' : '+'
  const abs = Math.abs(minutes)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `${sign}${h ? `${h} h` : ''}${h && m ? ' ' : ''}${m || !h ? `${m} min` : ''}`
}
