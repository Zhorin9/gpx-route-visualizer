import { describe, expect, it } from 'vitest'
import { IDENTITY_TRANSFORM } from '../../store/defaults'
import { shareOnCard } from './onCard'

// Ten points along x, 100 px apart, at y = 50.
const line = Float32Array.from({ length: 20 }, (_, i) => (i % 2 ? 50 : (i / 2) * 100))

describe('shareOnCard', () => {
  it('counts a panorama route on the whole ribbon, not the first slide', () => {
    expect(shareOnCard(line, 0, 9, IDENTITY_TRANSFORM, 300, 100)).toBeCloseTo(0.4)
    expect(shareOnCard(line, 0, 9, IDENTITY_TRANSFORM, 900, 100)).toBe(1)
  })

  it('looks only at the trimmed range', () => {
    // The map zoomed in on points 6-8 and moved them onto the card; the rest lies far off it.
    const zoomed = { ...IDENTITY_TRANSFORM, x: -600 }
    expect(shareOnCard(line, 0, 9, zoomed, 300, 100)).toBeLessThan(0.5)
    expect(shareOnCard(line, 6, 8, zoomed, 300, 100)).toBe(1)
  })

  it('finds a route dragged off the card', () => {
    expect(shareOnCard(line, 0, 9, { ...IDENTITY_TRANSFORM, y: 5000 }, 900, 100)).toBe(0)
  })
})
