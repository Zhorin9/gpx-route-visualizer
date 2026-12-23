import { beforeAll, describe, expect, it } from 'vitest'
import { panelSections } from '../../core/panel/registry'
import { useAppStore } from '../../store/useAppStore'
import { registerCamera } from '../camera'
import { registerAnimation } from '.'

function pages(animation: { enabled: boolean; headDot: boolean }) {
  const state = useAppStore.getState()
  const next = { ...state, animation: { ...state.animation, ...animation } }
  return panelSections('animation', 'map')
    .filter((p) => p.shownWhen?.(next) !== false)
    .map((p) => p.id)
}

describe('pages of Animacja', () => {
  beforeAll(() => {
    registerAnimation()
    registerCamera()
  })

  it('leaves only the timeline while the animation is off', () => {
    expect(pages({ enabled: false, headDot: true })).toEqual(['animation'])
  })

  it('brings the rest once it is on, the marker only with something at the end of the line', () => {
    expect(pages({ enabled: true, headDot: true })).toEqual(['animation', 'photoStops', 'marker', 'camera'])
    expect(pages({ enabled: true, headDot: false })).toEqual(['animation', 'photoStops', 'camera'])
  })
})
