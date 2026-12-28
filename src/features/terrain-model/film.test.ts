import { PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { modelMoment, type ModelCamera } from '../camera/model/modelCamera'
import { placeCamera } from './scene/camera'
import { calmPoint, filmView, grown, openingView, pop, WHOLE } from './scene/film'
import type { FilmFrame, ModelView, Part } from './types'

const extent = { hx: 1, hz: 0.8, top: 0.3, base: -0.4 }
const ride = Float32Array.from({ length: 101 * 3 }, (_, k) => {
  const i = Math.floor(k / 3) / 100
  return [i * 1.4 - 0.7, 0.1 + 0.1 * Math.sin(i * 9), 0.5 * Math.sin(i * 7)][k % 3]
})
const end: ModelView = { yaw: 137, pitch: 40, zoom: 0.9, x: 0.02, y: 0.05, progress: 1 }
const film: ModelCamera = { mode: 'flyover', ride: { start: 4, duration: 9 }, total: 16.6, approach: 0.2, turn: 56, open: true }
const frameAt = (t: number, over: Partial<FilmFrame> = {}): FilmFrame => {
  const { near, home, opening, turned } = modelMoment(film, t)
  return { progress: Math.min(1, Math.max(0, (t - 4) / 9)), near, home, opening, turned, turn: 56, closer: 2.7, calm: 0.09, focus: { x: 0.5, y: 0.56 }, ahead: true, dot: 1, boards: [], since: () => -1, ...over }
}
const camera = new PerspectiveCamera()
const at = (t: number, part: Part = WHOLE, aspect = 9 / 16) => {
  const frame = frameAt(t)
  return filmView(camera, extent, end, frame, openingView(camera, extent, end, 56, aspect), ride, aspect, part)
}

describe('the view of a film', () => {
  it('ends exactly with the view of the picture', () => {
    for (const t of [15, 15.5, 16.6]) expect(at(t)).toEqual(end)
  })

  it('starts with the whole block, large and in the middle', () => {
    placeCamera(camera, extent, at(0), 9 / 16)
    const xs = [-1, 1].flatMap((x) => [-0.8, 0.8].flatMap((z) => [0.3, -0.4].map((y) => calmPoint(Float32Array.of(x, y, z), 0, 0).project(camera))))
    expect(Math.min(...xs.map((p) => p.x))).toBeGreaterThan(-0.95)
    expect(Math.max(...xs.map((p) => p.x))).toBeLessThan(0.95)
    expect(Math.max(...xs.map((p) => p.x)) - Math.min(...xs.map((p) => p.x))).toBeGreaterThan(1.5)
  })

  it.each([['its own picture', WHOLE], ['a part of the slide', { x: 0.1, y: 0.3, w: 0.7, h: 0.35 }]] as const)('holds the ride where the eye rests, in %s', (_, part) => {
    const aspect = (part.w * 9) / (part.h * 16)
    const view = at(8, part, aspect)
    placeCamera(camera, extent, view, aspect, part)
    const p = calmPoint(ride, frameAt(8).progress, 0.09).project(camera)
    expect(p.x / 2 + 0.5).toBeCloseTo(0.5, 5)
    expect(0.5 - p.y / 2).toBeCloseTo(0.56, 5)
  })

  it('never jumps', () => {
    let before = at(0)
    for (let t = 1 / 60; t < 16.6; t += 1 / 60) {
      const now = at(t)
      for (const [key, most] of [['yaw', 0.15], ['pitch', 0.12], ['zoom', 0.06], ['x', 0.03], ['y', 0.03]] as const) expect(Math.abs((now[key] ?? 0) - (before[key] ?? 0)), `${key} at ${t}`).toBeLessThan(most)
      before = now
    }
  })

  it('sees the same through a part of a larger picture', () => {
    const part = { x: 0.1, y: 0.3, w: 0.7, h: 0.35 }
    const point = calmPoint(ride, 0.3, 0)
    placeCamera(camera, extent, end, 1.25)
    const own = point.clone().project(camera)
    placeCamera(camera, extent, end, 1.25, part)
    const wide = point.clone().project(camera)
    expect(wide.x / 2 + 0.5).toBeCloseTo(part.x + (own.x / 2 + 0.5) * part.w, 6)
    expect(0.5 - wide.y / 2).toBeCloseTo(part.y + (0.5 - own.y / 2) * part.h, 6)
  })
})

describe('boards in a film', () => {
  it('grow when the ride comes, make room for it, and stand in full at the end', () => {
    expect([pop(0), pop(1)]).toEqual([0, 1])
    expect(grown(-1, true, { near: 1, home: 0 })).toBe(0)
    expect(grown(0.8, true, { near: 1, home: 0 })).toBe(1)
    expect(grown(4, true, { near: 1, home: 0 })).toBeCloseTo(0.62)
    expect(grown(4, true, { near: 0, home: 1 })).toBe(1)
  })
})
