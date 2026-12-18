// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { makeWaypoint } from '../../store/defaults'
import { dropOnMap } from './mapDrop'
import type { RouteScene } from '../../core/route/scene'

// A straight route along y = 500, x from 0 to 900.
const projected = new Float64Array(20)
for (let i = 0; i < 10; i++) {
  projected[i * 2] = i * 100
  projected[i * 2 + 1] = 500
}
const scene: RouteScene = { projected, transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }, range: { start: 0, end: 9 } }
const pointStyle = { marker: 'polaroid' as const, size: 'M' as const }
const place = { ...makeWaypoint(1, 2), text: 'Schron', dx: 0, dy: -200 }
const state = { waypoints: [place], photos: [], pointStyle }

describe('dropOnMap', () => {
  it('lands on a place when let go over its label, before the route', () => {
    expect(dropOnMap(state, { x: 210, y: 310 }, null, 1080, 1350, 1, scene)).toMatchObject({ kind: 'place', id: 1 })
  })

  it('lands on the route near it, at that point of the track', () => {
    const target = dropOnMap(state, { x: 650, y: 510 }, null, 1080, 1350, 1, scene)
    expect(target?.kind).toBe('route')
    expect(target?.kind === 'route' && target.pos).toBeCloseTo(6.5)
  })

  it('counts the radius in screen pixels: a small preview reaches farther on the card', () => {
    expect(dropOnMap(state, { x: 650, y: 540 }, null, 1080, 1350, 1, scene)).toBeNull()
    expect(dropOnMap(state, { x: 650, y: 540 }, null, 1080, 1350, 0.5, scene)?.kind).toBe('route')
  })

  it('does nothing away from both, or without a route', () => {
    expect(dropOnMap(state, { x: 650, y: 900 }, null, 1080, 1350, 1, scene)).toBeNull()
    expect(dropOnMap(state, { x: 650, y: 500 }, null, 1080, 1350, 1, null)).toBeNull()
  })
})
