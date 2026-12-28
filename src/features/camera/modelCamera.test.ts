import { describe, expect, it } from 'vitest'
import { modelCameraPhases, modelCameraTimes, modelMoment, type ModelCamera } from './model/modelCamera'

const film: ModelCamera = { mode: 'flyover', ride: { start: 4, duration: 9 }, total: 16.6, approach: 0.2, turn: 56, open: true }
const modes = ['static', 'follow', 'flyover', 'panorama'] as const

describe('the camera of a film about the model', () => {
  it('keeps the pace of the approved film', () => {
    const { down, away } = modelCameraTimes(film)
    expect([...down, ...away].map((v) => +v.toFixed(3))).toEqual([2.2, 4, 13, 15])
    expect(modelMoment(film, 0)).toMatchObject({ near: 0, opening: 1, turned: 56, done: false })
    expect(modelMoment(film, 8).near).toBe(1)
  })

  it.each(modes)('ends %s with the view of the picture, before the last frame', (mode) => {
    for (const change of [{}, { total: 13 }, { total: 13.5 }, { ride: { start: 0, duration: 3 }, total: 3 }, { approach: 0.45 }]) {
      const camera = { ...film, ...change, mode }
      expect(modelMoment(camera, camera.total - 0.1)).toEqual({ near: 0, home: 1, opening: 0, turned: 0, done: true })
    }
  })

  it.each(modes)('never jumps in %s, however short the film', (mode) => {
    for (const change of [{}, { total: 13.5 }, { ride: { start: 0.4, duration: 6 }, total: 7.9 }, { ride: { start: 0, duration: 2 }, total: 2 }]) {
      const camera = { ...film, ...change, mode }
      let before = modelMoment(camera, 0)
      for (let t = 0.01; t < camera.total; t += 0.01) {
        const now = modelMoment(camera, t)
        for (const key of ['near', 'home', 'opening'] as const) expect(Math.abs(now[key] - before[key])).toBeLessThan(0.07)
        expect(before.turned - now.turned).toBeGreaterThanOrEqual(0)
        expect(before.turned - now.turned).toBeLessThan(0.5)
        before = now
      }
    }
  })

  it('names its phases in step with the route', () => {
    expect(modelCameraPhases(film).map(({ id, start, end }) => [id, +start.toFixed(2), +end.toFixed(2)])).toEqual([['down', 2.2, 4], ['ride', 4, 13], ['away', 13, 15]])
    expect(modelCameraPhases({ ...film, mode: 'static' })).toEqual([])
    expect(modelCameraPhases({ ...film, mode: 'follow' }).map((p) => p.id)).toEqual(['ride', 'away'])
  })
})
