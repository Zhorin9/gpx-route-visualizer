import { describe, expect, it } from 'vitest'
import { defaultFillPhoto, placePhoto, visibleWindow } from './photoFill'

const centre = { zoom: 1, x: 0.5, y: 0.5 }

describe('placePhoto', () => {
  it('covers a wide box with a tall photo by its width', () => {
    const p = placePhoto({ w: 400, h: 100 }, { w: 1000, h: 2000 }, centre)
    expect(p.scale).toBeCloseTo(0.4)
    expect(p.x).toBe(0)
    // 800 px tall photo, centred on 100 px: 350 above.
    expect(p.y).toBeCloseTo(-350)
  })

  it('covers a tall box with a wide photo by its height', () => {
    const p = placePhoto({ w: 100, h: 300 }, { w: 3000, h: 2000 }, centre)
    expect(p.scale).toBeCloseTo(0.15)
    expect(p.y).toBe(0)
    expect(p.x).toBeCloseTo(-(450 - 100) / 2)
  })

  it('puts the requested point at the centre of the box', () => {
    const p = placePhoto({ w: 200, h: 100 }, { w: 1000, h: 1000 }, { zoom: 2, x: 0.4, y: 0.6 })
    expect(p.x + 0.4 * 1000 * p.scale).toBeCloseTo(100)
    expect(p.y + 0.6 * 1000 * p.scale).toBeCloseTo(50)
    expect(p.cx).toBeCloseTo(0.4)
    expect(p.cy).toBeCloseTo(0.6)
  })

  it('presses the photo against the edges instead of leaving a bare strip', () => {
    const p = placePhoto({ w: 200, h: 100 }, { w: 1000, h: 1000 }, { zoom: 1, x: 0, y: 1 })
    expect(p.x).toBe(0)
    expect(p.y).toBeCloseTo(100 - 200)
    expect(p.cx).toBeCloseTo(0.5)
  })

  it('zooms in from the cover size and never below it', () => {
    const one = placePhoto({ w: 200, h: 100 }, { w: 1000, h: 1000 }, centre)
    const two = placePhoto({ w: 200, h: 100 }, { w: 1000, h: 1000 }, { ...centre, zoom: 2 })
    const less = placePhoto({ w: 200, h: 100 }, { w: 1000, h: 1000 }, { ...centre, zoom: 0.5 })
    expect(two.scale).toBeCloseTo(one.scale * 2)
    expect(less.scale).toBeCloseTo(one.scale)
  })
})

describe('visibleWindow', () => {
  it('is the part of the photo inside the box', () => {
    const w = visibleWindow({ w: 200, h: 100 }, { w: 1000, h: 1000 }, centre)
    expect(w.w).toBeCloseTo(1)
    expect(w.h).toBeCloseTo(0.5)
    expect(w.y).toBeCloseTo(0.25)
  })

  it('shrinks with zoom and stays inside the photo', () => {
    const w = visibleWindow({ w: 200, h: 100 }, { w: 1000, h: 1000 }, { zoom: 2, x: 1, y: 1 })
    expect(w.w).toBeCloseTo(0.5)
    expect(w.x + w.w).toBeCloseTo(1)
    expect(w.y + w.h).toBeCloseTo(1)
  })
})

describe('defaultFillPhoto', () => {
  it('prefers a photo that is not on the slide', () => {
    expect(defaultFillPhoto([{ id: 1 }, { id: 2 }], [1])).toBe(2)
  })
  it('falls back to the first, then to none', () => {
    expect(defaultFillPhoto([{ id: 1 }], [1])).toBe(1)
    expect(defaultFillPhoto([], [])).toBeNull()
  })
})
