import { describe, expect, it } from 'vitest'
import { SAMPLES, WHOLE_SAMPLES } from '../../../core/model/sceneryBands'
import { MAX_BEASTS, backAt, hillsOf, placeBeasts } from './beasts'
import { CUP_RINGS, PLANET_RINGS, ringHeights } from './ring'

const hilly = (count: number, height: number, n = WHOLE_SAMPLES) => Array.from({ length: n }, (_, i) => 100 + height * Math.sin((i / (n - 1)) * Math.PI * count) ** 2)

describe('the ring', () => {
  it('closes without a jump when the route ends far below its start', () => {
    const whole = Array.from({ length: WHOLE_SAMPLES }, (_, i) => 900 - i)
    for (const soft of [0, 10]) {
      const ring = ringHeights(whole, 181, 719, soft)
      expect(Math.abs(ring[0] - ring[ring.length - 1])).toBeLessThan(0.02)
      expect(Math.min(...ring)).toBeGreaterThanOrEqual(-0.001)
      expect(Math.max(...ring)).toBeLessThanOrEqual(1.001)
    }
  })

  it('keeps the planet in its circle and the foam in the coffee', () => {
    for (const r of PLANET_RINGS) expect(r.inner + r.rise).toBeLessThanOrEqual(1)
    for (const r of CUP_RINGS) expect(r.inner + r.rise).toBeLessThan(312 / 440)
  })
})

describe('hillsOf', () => {
  it('cuts the route at its valleys, end to end', () => {
    const hills = hillsOf(hilly(5, 120))
    expect(hills).toHaveLength(5)
    expect([hills[0].from, hills[4].to]).toEqual([0, 1])
    hills.slice(1).forEach((h, i) => expect(h.from).toBe(hills[i].to))
  })

  it('takes a route without real valleys as one hill', () => {
    expect(hillsOf(hilly(6, 10))).toHaveLength(1)
  })

  it('stays within the limit on a route full of climbs', () => {
    expect(hillsOf(hilly(30, 200)).length).toBeLessThanOrEqual(MAX_BEASTS)
  })
})

describe('placeBeasts', () => {
  const area = { w: 1080, top: 460, foot: 1094, bottom: 1350, unit: 1080, seed: 7 }
  const oneDay = { bands: [], whole: hilly(7, 170), span: 170, single: true }
  const days = { bands: [3, 1, 2, 5, 4].map((n) => hilly(n, 200 + n * 90, SAMPLES)), whole: hilly(2, 100), span: 650, single: false }

  it('is the same every time for the same route', () => {
    expect(placeBeasts(oneDay, area)).toEqual(placeBeasts(oneDay, area))
  })

  for (const [name, data] of Object.entries({ oneDay, days })) {
    it(`puts no face where another beast stands: ${name}`, () => {
      const beasts = placeBeasts(data, area)
      expect(beasts).toHaveLength(name === 'days' ? 5 : 7)
      expect(beasts.filter((b) => b.face).length).toBeGreaterThanOrEqual(beasts.length - 2)
      beasts.forEach(({ contour, face }, d) => {
        if (!face) return
        expect(face.y).toBeGreaterThan(backAt(contour, face.x))
        expect(face.y + face.r).toBeLessThan(area.bottom)
        for (const front of beasts.slice(d + 1)) expect(face.y + face.r).toBeLessThan(backAt(front.contour, face.x))
      })
    })
  }
})
