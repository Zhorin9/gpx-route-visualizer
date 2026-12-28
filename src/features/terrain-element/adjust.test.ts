// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TERRAIN_BACKGROUND, terrainScene } from '../../core/model/terrainModel'
import { INITIAL_DOCUMENT } from '../../store/document'
import { useAppStore } from '../../store/useAppStore'
import type { GpxPoint } from '../../types'
import { startAdjusting, stopAdjusting, useAdjusting } from './adjust'
import { pictures } from './pictures'

vi.mock('../../utils/image', async (all) => ({ ...(await all<object>()), newCanvas: () => ({ canvas: {}, ctx: null }) }))

const points = Array.from({ length: 11 }, (_, i) => ({ lat: 50, lon: 19 + i * 0.01 })) as GpxPoint[]
const settled = () => new Promise((r) => setTimeout(r, 0))
const setArea = (area: number) => useAppStore.getState().updateTerrainScene(TERRAIN_BACKGROUND, { settings: { area } })
const live = vi.spyOn(pictures, 'live')
const close = vi.fn()

describe('other land while the model is adjusted', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    live.mockImplementation(async () => ({ canvas: { width: 0 } as HTMLCanvasElement, draw: () => {}, sharpen: async () => true, close }))
    useAppStore.setState({ ...INITIAL_DOCUMENT, routeSource: { name: 'x', parts: [{ sourceKey: 'k' }] }, trackCache: { k: points }, range: { start: 0, end: 10 }, collage: { ...INITIAL_DOCUMENT.collage, bgKind: 'terrain' } } as never)
    startAdjusting(TERRAIN_BACKGROUND)
    await settled()
  })
  afterEach(stopAdjusting)

  it('opens the model once more, on the new land', async () => {
    expect(live).toHaveBeenCalledTimes(1)
    setArea(2)
    await settled()
    expect(live).toHaveBeenCalledTimes(2)
    expect(live.mock.calls[1][0].area).toBe(2)
    expect(close).toHaveBeenCalledTimes(1)
    expect(useAdjusting.getState().live).not.toBeNull()
  })

  it('stays closed when the person leaves at the same moment', async () => {
    setArea(2)
    stopAdjusting()
    await settled()
    expect(live).toHaveBeenCalledTimes(1)
    expect(useAdjusting.getState()).toEqual({ key: null, live: null })
    expect(terrainScene(useAppStore.getState().collage.terrain).settings.area).toBe(2)
  })
})
