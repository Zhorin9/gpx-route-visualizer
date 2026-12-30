// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TERRAIN_BACKGROUND, terrainScene, usualView, type TerrainView } from '../../core/model/terrainModel'
import { INITIAL_DOCUMENT } from '../../store/document'
import { useAppStore } from '../../store/useAppStore'
import type { GpxPoint } from '../../types'
import { changeView, startAdjusting, stopAdjusting, useAdjusting } from './adjust'
import { pictures } from './pictures'
import { selectSubject } from './scenes'

vi.mock('../../utils/image', async (all) => ({ ...(await all<object>()), newCanvas: () => ({ canvas: {}, ctx: null }) }))

const points = Array.from({ length: 11 }, (_, i) => ({ lat: 50, lon: 19 + i * 0.01 })) as GpxPoint[]
const settled = () => new Promise((r) => setTimeout(r, 0))
const setArea = (area: number) => useAppStore.getState().updateTerrainScene(TERRAIN_BACKGROUND, { settings: { area } })
const live = vi.spyOn(pictures, 'live')
const close = vi.fn()

describe('other land while the model is adjusted', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    live.mockImplementation(async () => ({ canvas: { width: 0 } as HTMLCanvasElement, draw: () => {}, sharpen: async () => true, shoot: () => {}, shootSharp: async () => true, head: () => ({ x: 0, y: 0 }), close }))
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

  it('goes on from where the block stands beside a torn photo', () => {
    stopAdjusting()
    useAppStore.getState().setLayout(0, 't1')
    startAdjusting(TERRAIN_BACKGROUND)
    const saved = () => terrainScene(useAppStore.getState().collage.terrain).view
    const seen = () => selectSubject(useAppStore.getState(), TERRAIN_BACKGROUND)!.view as Required<TerrainView>
    const before = seen()
    changeView((v) => ({ ...v, yaw: v.yaw + 20 }))
    stopAdjusting()
    expect(saved()).toMatchObject({ yaw: 355, zoom: 1, x: 0, y: 0 })
    expect(seen()).toMatchObject({ zoom: before.zoom, y: before.y })
    startAdjusting(TERRAIN_BACKGROUND)
    changeView((v) => ({ ...v, x: (v.x ?? 0) + 0.1 }))
    stopAdjusting()
    expect(seen().zoom).toBeCloseTo(before.zoom, 3)
    expect(seen().x).toBeCloseTo(before.x + 0.1, 3)
    expect(seen().y).toBeCloseTo(before.y, 3)
  })

  it('turns to the view that comes with another look', async () => {
    const terrain = () => terrainScene(useAppStore.getState().collage.terrain)
    changeView((v) => ({ ...v, yaw: v.yaw + 20 }))
    useAppStore.getState().updateTerrainScene(TERRAIN_BACKGROUND, { settings: { look: 'table' }, view: usualView('table') })
    await settled()
    expect(terrain().settings.look).toBe('table')
    expect(terrain().view).toMatchObject(usualView('table'))
    expect(live.mock.calls[1][0].settings.look).toBe('table')
    expect(live.mock.calls[1][0].view).toMatchObject({ yaw: usualView('table').yaw, pitch: usualView('table').pitch })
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
