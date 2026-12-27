import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GpxPoint } from '../../types'
import { fitMercator } from '../../utils/gpx'
import { useAppStore } from '../../store/useAppStore'
import { seedOf } from '../../store/derived'
import { sketchArea } from './sketch/area'
import { emptyExtras } from './sketch/extras'
import { sketchBbox, type Bbox } from './sketch/tiles'

const fetchSketchExtras = vi.hoisted(() => vi.fn())
vi.mock('./sketch/extras', async (original) => ({ ...(await original<object>()), fetchSketchExtras }))

const points: GpxPoint[] = [[49.2, 19.9], [49.3, 20], [49.25, 20.1]].map(([lat, lon]) => ({ lat, lon, ele: 0, time: null }))
const fit = fitMercator(points, 1080, 1350, 80)
const get = useAppStore.getState
const own = sketchBbox(points)
const still = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }
const at = (t: object) => sketchArea({ ...get(), routeTransform: { ...still, ...t } }, fit)!
const kept = () => get().sketchExtras[seedOf(points)]

beforeEach(() => {
  useAppStore.setState({
    trackCache: { k: points },
    routeSource: { name: 'x', parts: [{ id: 1, name: '', color: '', dashed: false, visible: true, sourceKey: 'k' }] } as never,
    sketchExtras: {},
  })
})
afterEach(() => fetchSketchExtras.mockReset())

describe('the ground a sketch needs', () => {
  it('is the route’s surroundings, until the card shows past them', () => {
    expect(at({})).toEqual(own)
    expect(at({ x: 20, y: -10 })).toEqual(own)
    const [s, w, n, e] = at({ scaleX: 0.4, scaleY: 0.4, x: 100, y: 700 })
    expect(s).toBeLessThanOrEqual(own[0])
    expect(n).toBeGreaterThan(own[2])
    expect(e).toBeGreaterThan(own[3])
    expect(w).toBeLessThanOrEqual(own[1])
  })

  it('stays the same through small moves and within the world', () => {
    expect(at({ scaleX: 0.4, scaleY: 0.4, x: 101, y: 701 })).toEqual(at({ scaleX: 0.4, scaleY: 0.4, x: 100, y: 700 }))
    const [s, w, n, e] = at({ scaleX: 0.00001, scaleY: 0.00001 })
    expect(s).toBeGreaterThan(-86)
    expect(n).toBeLessThan(86)
    expect(w).toBeGreaterThanOrEqual(-180)
    expect(e).toBeLessThan(180)
  })
})

describe('fetching it', () => {
  const wide: Bbox = [own[0] - 1, own[1], own[2], own[3]]

  it('fetches a new area once, and keeps the old one when that fails', async () => {
    fetchSketchExtras.mockImplementation(async (b: Bbox) => emptyExtras(b))
    await get().loadSketchExtras(own)
    await get().loadSketchExtras(own)
    expect(fetchSketchExtras).toHaveBeenCalledTimes(1)
    fetchSketchExtras.mockRejectedValueOnce(new Error('offline'))
    await get().loadSketchExtras(wide)
    expect(kept()?.bbox).toEqual(own)
    await get().loadSketchExtras(wide)
    expect(kept()?.bbox).toEqual(wide)
  })

  it('lets no overtaken area replace the one wanted now', async () => {
    fetchSketchExtras.mockImplementationOnce(async (b: Bbox) => emptyExtras(b))
    await get().loadSketchExtras(own)
    let arrive = () => {}
    fetchSketchExtras.mockImplementationOnce((b: Bbox) => new Promise((r) => (arrive = () => r(emptyExtras(b)))))
    const late = get().loadSketchExtras(wide)
    await get().loadSketchExtras(own)
    await vi.waitFor(() => expect(fetchSketchExtras).toHaveBeenCalledTimes(2))
    arrive()
    await late
    expect(kept()?.bbox).toEqual(own)
  })

  it('tries again after a failure only when asked', async () => {
    fetchSketchExtras.mockRejectedValue(new Error('offline'))
    await get().loadSketchExtras(own)
    await get().loadSketchExtras(own)
    expect(kept()).toBeNull()
    expect(fetchSketchExtras).toHaveBeenCalledTimes(1)
    await get().loadSketchExtras(own, true)
    expect(fetchSketchExtras).toHaveBeenCalledTimes(2)
  })
})
