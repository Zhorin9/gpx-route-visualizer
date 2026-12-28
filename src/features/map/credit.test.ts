import { expect, it } from 'vitest'
import { canvasElement } from '../../core/canvas/registry'
import { MAP_CREDIT_KIND } from '../../core/model/map'
import { registerMap } from '.'

it('names the sources from the first frame of a film', () => {
  registerMap()
  expect(canvasElement(MAP_CREDIT_KIND)?.animationTrack).toBe('route')
})
