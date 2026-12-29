import { PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { weatherRig } from './light/weather'
import { LOOKS } from './looks'
import { placeCamera } from './scene/camera'
import { calmStays, cloudPlaces, MOST_CLOUDS, standing, staysOf, windLeft, type OpenSky, type Stay } from './scene/clouds'

const extent = { hx: 1, hz: 0.8, top: 0.3, base: -0.4 }
const places = cloudPlaces(extent)
const skyFrom = (yaw: number, over: Partial<OpenSky> = {}): OpenSky => {
  const camera = new PerspectiveCamera()
  placeCamera(camera, extent, { yaw, pitch: 40, zoom: 0.94, progress: 1 }, 0.8)
  return { camera, ride: [], sights: [], ...over }
}
const amounts = (stays: readonly Stay[]) => stays.reduce((sum, s) => sum + s.amount, 0)

describe('small clouds', () => {
  it('hang at the same places every time, a few at once', () => {
    expect(cloudPlaces(extent)).toEqual(places)
    const list = standing(places, staysOf(places, skyFrom(335)))
    expect(list.length).toBeGreaterThan(3)
    expect(list.length).toBeLessThanOrEqual(MOST_CLOUDS)
  })

  it('keep off the ride and the texts from every side', () => {
    const line = Array.from({ length: 80 }, (_, i) => [0.2 + (i / 79) * 0.6, 0.5 + 0.1 * Math.sin(i / 8)]).flat()
    for (const yaw of [25, 115, 205, 335]) {
      const sky = skyFrom(yaw, { ride: line, clear: { x: 0, y: 0, w: 1, h: 0.3 } })
      for (const c of standing(places, staysOf(places, sky))) {
        const p = sky.camera.position.clone().set(c.x, c.y, c.z).project(sky.camera)
        const [x, y] = [p.x / 2 + 0.5, 0.5 - p.y / 2]
        expect(y).toBeGreaterThan(0.3)
        for (let i = 0; i < line.length; i += 2) expect(Math.hypot(line[i] - x, line[i + 1] - y)).toBeGreaterThan(0.02)
      }
    }
  })

  it('leave no room for themselves where the ride is everywhere', () => {
    const ride = Array.from({ length: 900 }, (_, i) => [(i % 30) / 29, Math.floor(i / 30) / 29]).flat()
    expect(amounts(staysOf(places, skyFrom(335, { ride })))).toBe(0)
  })
})

describe('clouds of a film', () => {
  const jumps = (time: number): Stay[] => [{ amount: time < 3 ? 0 : 1, size: 1 }]

  it('come and go little by little', () => {
    let last = calmStays(0, 15, jumps)[0].amount
    let most = 0
    for (let t = 1 / 60; t < 14; t += 1 / 60) {
      const { amount } = calmStays(t, 15, jumps)[0]
      most = Math.max(most, Math.abs(amount - last))
      last = amount
    }
    expect(last).toBeCloseTo(1)
    expect(most).toBeLessThan(0.05)
  })

  it('end as in the last view, and at rest', () => {
    const at = (time: number): Stay[] => [{ amount: time / 20, size: 0.8 }]
    expect(calmStays(15, 15, at)).toEqual(at(15))
    expect(calmStays(14.99, 15, at)[0].amount).toBeCloseTo(at(15)[0].amount, 2)
    expect(windLeft(0, 15)).toBe(0)
    expect(windLeft(1 / 60, 15)).toBeLessThan(1e-5)
    expect(windLeft(10, 15)).toBeGreaterThan(0.09)
  })

  it('stay over the block from the start of the longest film', () => {
    for (const whole of [15, 30, 60]) expect(windLeft(whole, whole)).toBeLessThanOrEqual(0.25)
    expect(windLeft(60, 60)).toBeGreaterThan(0.2)
  })
})

describe('the sun', () => {
  const { day, night } = LOOKS.real.light

  it('changes the light of the day only, and only when chosen', () => {
    expect(weatherRig(day, 'none', 'day')).toBe(day)
    expect(weatherRig(day, 'clouds', 'day')).toBe(day)
    expect(weatherRig(night, 'sun', 'night')).toBe(night)
    expect(weatherRig(day, 'sun', 'day').sun[1]).toBeLessThan(day.sun[1])
  })
})
