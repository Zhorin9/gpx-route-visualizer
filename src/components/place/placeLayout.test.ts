// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { PointStyle, Waypoint } from '../../types'
import Polaroid from './markers/Polaroid'
import { placeTilted, tiltPlacement, turn } from './markers/tilt'
import { canTilt, markerTilt, pointLook, scatterTilts, withLook } from '../../utils/pointLook'

const shared: PointStyle = { marker: 'polaroid', size: 'M' }
const place = (look?: Partial<PointStyle>) => ({ id: 1, text: 'Rysy', ...(look ? { look } : null) }) as Waypoint

describe('pointLook', () => {
  it('is the shared look for a place without an exception', () => {
    expect(pointLook(place(), shared)).toEqual(shared)
  })

  it('takes the fields a place sets for itself and the rest from the shared look', () => {
    expect(pointLook(place({ size: 'L' }), shared)).toEqual({ marker: 'polaroid', size: 'L' })
    expect(pointLook(place({ marker: 'circle', tilt: 5 }), { ...shared, size: 'S' })).toEqual({ marker: 'circle', size: 'S', tilt: 5 })
  })
})

describe('withLook', () => {
  it('keeps a field that differs from the shared look', () => {
    expect(withLook(place(), { marker: 'circle' }, shared).look).toEqual({ marker: 'circle' })
    expect(withLook(place({ marker: 'circle' }), { size: 'S' }, shared).look).toEqual({ marker: 'circle', size: 'S' })
  })

  it('drops a field set back to the shared value, and an empty look goes', () => {
    expect(withLook(place({ marker: 'circle', size: 'S' }), { size: 'M' }, shared).look).toEqual({ marker: 'circle' })
    const back = withLook(place({ marker: 'circle' }), { marker: 'polaroid' }, shared)
    expect(back.look).toBeUndefined()
    expect('look' in back).toBe(false)
  })

  it('drops a lean equal to the one the place would show anyway', () => {
    expect(withLook(place(), { tilt: -3 }, shared).look).toBeUndefined()
    expect(withLook(place(), { tilt: 0 }, { ...shared, marker: 'square' }).look).toBeUndefined()
    expect(withLook(place(), { tilt: 4 }, { ...shared, tilt: 4 }).look).toBeUndefined()
    expect(withLook(place(), { tilt: 0 }, shared).look).toEqual({ tilt: 0 })
    expect(withLook(place({ tilt: 6 }), { tilt: undefined }, shared).look).toBeUndefined()
  })
})

describe('tilt', () => {
  it('leans each marker by its own default unless set', () => {
    expect(markerTilt(shared)).toBe(-3)
    expect(markerTilt({ marker: 'square', size: 'M' })).toBe(0)
    expect(markerTilt({ marker: 'film', size: 'M', tilt: 7 })).toBe(7)
    expect(markerTilt({ marker: 'circle', size: 'M', tilt: 7 })).toBe(0)
    expect(canTilt('circle')).toBe(false)
    expect(canTilt('label')).toBe(false)
  })

  it('draws a polaroid at its default lean exactly where it was drawn before (turned about its corner)', () => {
    for (const w of [120, 180, 260]) {
      const size = Polaroid.size(w)
      const placement = tiltPlacement(size, -3, -3)
      for (const corner of [
        { x: 0, y: 0 },
        { x: size.w, y: 0 },
        { x: 0, y: size.h },
        { x: size.w, y: size.h },
      ]) {
        const before = turn(corner, -3)
        const now = placeTilted(placement, corner)
        expect(now.x).toBeCloseTo(before.x, 9)
        expect(now.y).toBeCloseTo(before.y, 9)
      }
      const area = Polaroid.nameArea(w, -3)
      expect(area.x).toBeCloseTo(w * 0.05, 9)
      expect(area.y).toBeCloseTo(w * 0.05 + ((w - w * 0.1) * 3) / 4, 9)
      expect(area.rotation).toBe(-3)
    }
  })

  it('turns any other lean about the middle, keeping the name on the strip', () => {
    const size = Polaroid.size(180)
    const middle = { x: size.w / 2, y: size.h / 2 }
    const at = (tilt: number) => placeTilted(tiltPlacement(size, tilt, -3), middle)
    expect(at(12).x).toBeCloseTo(at(-3).x, 9)
    expect(at(-15).y).toBeCloseTo(at(-3).y, 9)

    const area = Polaroid.nameArea(180, 10)
    const strip = placeTilted(tiltPlacement(size, 10, -3), { x: 9, y: 9 + (162 * 3) / 4 })
    const written = turn(area, 10)
    expect(written.x).toBeCloseTo(strip.x, 9)
    expect(written.y).toBeCloseTo(strip.y, 9)
  })
})

describe('scatterTilts', () => {
  const at = (id: number, trackPos: number, photoId?: number) => ({ id, trackPos, photoId }) as Waypoint
  const places = [at(1, 50, 1), at(2, 10, 2), at(3, 30), at(4, 90, 3), at(5, 70, 4)]

  it('leans every place with a photo by 2–7°, the next one along the route the other way', () => {
    for (const seed of [1, 2, 3, 42, 977]) {
      const tilts = scatterTilts(places, seed)
      expect([...tilts.keys()]).toEqual([2, 1, 5, 4])
      const leans = [...tilts.values()]
      for (const lean of leans) {
        expect(Math.abs(lean)).toBeGreaterThanOrEqual(2)
        expect(Math.abs(lean)).toBeLessThanOrEqual(7)
        expect(Number.isInteger(lean)).toBe(true)
      }
      for (let i = 1; i < leans.length; i++) expect(Math.sign(leans[i])).toBe(-Math.sign(leans[i - 1]))
    }
  })

  it('skips places without a photo, repeats for the same seed and changes with another', () => {
    expect(scatterTilts(places, 5).has(3)).toBe(false)
    expect(scatterTilts(places, 5)).toEqual(scatterTilts(places, 5))
    const seeds = [6, 7, 8, 9, 10].map((seed) => JSON.stringify([...scatterTilts(places, seed)]))
    expect(new Set(seeds).size).toBeGreaterThan(1)
  })
})
