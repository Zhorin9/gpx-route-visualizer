import { describe, expect, it } from 'vitest'
import { makeWaypoint } from '../../../store/defaults'
import type { GpxPoint, RouteRange, Waypoint } from '../../../types'
import { DEFAULT_ANIMATION, type AnimationSettings, type PacingId } from '../types'
import { headFor, type PacingContext } from './pacing'
import { MODEL_STOP_EASE, filmTime, photoMoments, photoStops, rideTime, showsPhoto, stopSeconds, type PhotoStop } from './stops'
import { clipProgress, totalDuration } from './timeline'

// 101 points, 100 m apart; the first half at 10 km/h, the second at 30 km/h, with a 1 h rest between.
const timed: GpxPoint[] = Array.from({ length: 101 }, (_, i) => ({ lat: 50, lon: 15, ele: 0, time: i <= 50 ? i * 36_000 : 50 * 36_000 + 3_600_000 + (i - 50) * 12_000 }))
const cumKm = Float64Array.from({ length: 101 }, (_, i) => i * 0.1)
const whole: RouteRange = { start: 0, end: 100 }
const context = (patch: Partial<PacingContext> = {}): PacingContext => ({ track: { name: null, points: timed }, cumKm, range: whole, breaks: [], ...patch })

const place = (id: number, trackPos: number, patch: Partial<Waypoint> = {}): Waypoint => ({ ...makeWaypoint(id, trackPos), photoId: 1, ...patch })

function stopsOf(waypoints: Waypoint[], { pacing = 'constant', ctx = context(), settings = {}, photos = [{ id: 1 }], ease }: { ease?: number; pacing?: PacingId; ctx?: PacingContext; settings?: Partial<AnimationSettings>; photos?: { id: number }[] } = {}) {
  const animation = { ...DEFAULT_ANIMATION, ...settings, pacing }
  const total = totalDuration(animation)
  const headAt = (t: number) => headFor(pacing, clipProgress(animation.clips.route, t), ctx)
  return { stops: photoStops({ settings: animation, waypoints, photos, range: ctx.range, total, headAt, ease }), total, headAt }
}

function expectSound(stops: PhotoStop[], total: number) {
  const film = total + stopSeconds(stops)
  let last = -Infinity
  for (let k = 0; k <= 4000; k++) {
    const { t } = rideTime(stops, (film * k) / 4000)
    expect(t).toBeGreaterThanOrEqual(last - 1e-9)
    last = t
  }
  expect(rideTime(stops, 0).t).toBe(0)
  expect(rideTime(stops, film).t).toBeCloseTo(total, 9)
  for (let k = 0; k <= 200; k++) expect(rideTime(stops, filmTime(stops, (total * k) / 200)).t).toBeCloseTo((total * k) / 200, 6)
}

describe('film clock', () => {
  it('is the riding time without stops, to the last digit', () => {
    for (const t of [0, 0.1, 1 / 3, 7.9]) {
      expect(rideTime([], t)).toEqual({ t, done: 0, dt: null })
      expect(filmTime([], t)).toBe(t)
    }
    expect(stopSeconds([])).toBe(0)
  })

  it('adds 2.5 s for a stop left at its defaults', () => {
    const { stops, total } = stopsOf([place(1, 50)])
    expect(stops[0].at).toBeCloseTo(3.4)
    expect(stopSeconds(stops)).toBeCloseTo(2.5)
    expectSound(stops, total)
  })

  it('stands still for the whole stop and says how far into it the film is', () => {
    const { stops } = stopsOf([place(1, 50)])
    const start = filmTime(stops, stops[0].at)
    expect(rideTime(stops, start + 0.001).dt).toBeCloseTo(0.001)
    expect(rideTime(stops, start + 2.1)).toMatchObject({ t: stops[0].at, done: 0 })
    expect(rideTime(stops, start + 2.201)).toMatchObject({ done: 1, dt: null })
  })

  it('slows down into a stop and speeds up out of it instead of jerking', () => {
    const { stops } = stopsOf([place(1, 50)])
    const start = filmTime(stops, stops[0].at)
    const speed = (T: number) => (rideTime(stops, T + 0.001).t - rideTime(stops, T).t) / 0.001
    expect(speed(start - 0.5)).toBeCloseTo(1)
    expect(speed(start - 0.15)).toBeCloseTo(0.5, 1)
    expect(speed(start - 0.002)).toBeLessThan(0.02)
    expect(speed(start + 2.201)).toBeLessThan(0.02)
    expect(speed(start + 2.6)).toBeCloseTo(1)
  })

  it('stops at both ends of the route', () => {
    const { stops, total } = stopsOf([place(1, 0), place(2, 100)])
    expect(stops.map((s) => s.at)).toEqual([0.4, expect.closeTo(6.4)])
    expectSound(stops, total)
  })

  it('fits the ends of the film when nothing runs before or after the line', () => {
    const clip = { start: 0, duration: 6 }
    const { stops, total } = stopsOf([place(1, 0), place(2, 100)], { settings: { endHold: 0, clips: { ...DEFAULT_ANIMATION.clips, route: clip, waypoints: clip } } })
    expect(stops[0].brake).toBe(0)
    expect(stops[1].release).toBeCloseTo(0)
    expectSound(stops, total)
  })

  it('shows two photos of one spot one after the other, by position and then by id', () => {
    const { stops, total } = stopsOf([place(3, 50), place(2, 50), place(1, 50.0000001)])
    expect(stops.map((s) => s.waypointId)).toEqual([2, 3, 1])
    expect(stops[0].release).toBeCloseTo(0)
    expectSound(stops, total)
    expect(rideTime(stops, filmTime(stops, stops[0].at) + 2.3)).toMatchObject({ done: 1 })
  })

  it('brakes for longer over a 3D model', () => {
    const { stops, total } = stopsOf([place(1, 30), place(2, 70)], { ease: MODEL_STOP_EASE })
    expect(stops.map((s) => [s.brake, s.release])).toEqual([[0.4, 0.4], [0.4, 0.4]])
    expectSound(stops, total)
  })

  it('shares the gap between two stops very close together', () => {
    const { stops, total } = stopsOf([place(1, 50), place(2, 52)])
    expect(stops[0].release).toBeCloseTo(0.06)
    expect(stops[1].brake).toBeCloseTo(0.06)
    expectSound(stops, total)
  })

  it.each<PacingId>(['constant', 'eased', 'bySpeed'])('stops with the head on the place, pacing %s', (pacing) => {
    const { stops, total, headAt } = stopsOf([place(1, 13.4), place(2, 50), place(3, 88)], { pacing })
    expect(stops.map((s) => headAt(s.at))).toEqual([expect.closeTo(13.4, 3), expect.closeTo(50, 3), expect.closeTo(88, 3)])
    expectSound(stops, total)
  })

  it('works for a file without time and for a shortened range', () => {
    const track = { name: null, points: timed.map((p) => ({ ...p, time: null })) }
    const { stops, total, headAt } = stopsOf([place(1, 10), place(2, 40), place(3, 90)], { pacing: 'bySpeed', ctx: context({ track, range: { start: 20, end: 60 } }) })
    expect(stops.map((s) => s.waypointId)).toEqual([2])
    expect(headAt(stops[0].at)).toBeCloseTo(40, 3)
    expectSound(stops, total)
  })

  it('stops at the start of a rest the trip has of its own, and on both sides of a break between days', () => {
    const schedule = [
      { from: 0, to: 50, seconds: 4 },
      { from: 50, to: 50, seconds: 2 },
      { from: 51, to: 100, seconds: 4 },
    ]
    const { stops, total } = stopsOf([place(1, 50), place(2, 51)], { ctx: context({ schedule, breaks: [51] }) })
    expect(stops[0].at).toBeCloseTo(0.4 + 6 * 0.4)
    expect(stops[1].at).toBeCloseTo(0.4 + 6 * 0.6, 2)
    expectSound(stops, total)
  })

  it('leaves out places without a photo, with a deleted one, out of range or switched off', () => {
    const waypoints = [place(1, 10, { photoId: undefined }), place(2, 20, { photoId: 9 }), place(3, 120), place(4, 30, { filmStop: { off: true, seconds: 3 } }), place(5, 40)]
    expect(stopsOf(waypoints).stops.map((s) => s.waypointId)).toEqual([5])
  })

  it("takes a place's own seconds before the shared ones", () => {
    const { stops } = stopsOf([place(1, 10), place(2, 60, { filmStop: { seconds: 4 } })], { settings: { photoStopSeconds: 2 } })
    expect(stops.map((s) => s.seconds)).toEqual([3, 5])
  })

  it('knows a moment that shows each photo, also of two at one spot', () => {
    const { stops } = stopsOf([place(1, 0), place(2, 50), place(3, 50), place(4, 52), place(5, 100)])
    photoMoments(stops).forEach((T, i) => {
      expect(rideTime(stops, T)).toMatchObject({ done: i, dt: expect.closeTo(1.1) })
      expect(showsPhoto(stops, T)).toBe(true)
    })
  })
})
