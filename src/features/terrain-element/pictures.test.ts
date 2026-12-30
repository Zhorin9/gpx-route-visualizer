// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_TERRAIN_SETTINGS, DEFAULT_TERRAIN_VIEW } from '../../core/model/terrainModel'
import { DEFAULT_SETTINGS, DEFAULT_VIEW, TerrainModelError } from '../terrain-model/types'
import { failureOf, pictureKey, pictures as shared, Pictures, pictureSize, type PictureWant } from './pictures'

vi.mock('../../utils/image', () => ({ newCanvas: (width: number, height: number) => ({ canvas: { width, height }, ctx: { drawImage: () => {} } }) }))

let open = 0
let mostOpen = 0
let made = 0
let sharpened = 0
let breaks: 'context-lost' | null = null

class FakeModel {
  canvas = {}
  constructor() {
    made++
    mostOpen = Math.max(mostOpen, ++open)
  }
  update = vi.fn()
  resize = vi.fn()
  setBoards = vi.fn()
  setCaptions = vi.fn()
  draw = vi.fn()
  sharpen = async (_view: unknown, wanted = () => true) => {
    await new Promise((r) => setTimeout(r, 100))
    if (!wanted()) return false
    if (breaks) throw new TerrainModelError(breaks)
    sharpened++
    return true
  }
  dispose = () => void open--
}

const loadLand = vi.fn(async (points: readonly unknown[]) => ({ points }))
const completeLand = vi.fn(async (land: unknown, _look: string, _detail?: string) => land)
const make = () => new Pictures({ loadEngine: async () => ({ loadLand, completeLand, TerrainModel: FakeModel }) as never })
const want = (over: Partial<PictureWant> = {}): PictureWant => ({ route: { key: 'a', points: [] }, settings: DEFAULT_TERRAIN_SETTINGS, view: DEFAULT_TERRAIN_VIEW, width: 1080, height: 864, ...over })
const turned = (yaw: number) => want({ view: { ...DEFAULT_TERRAIN_VIEW, yaw } })

beforeEach(() => {
  vi.useFakeTimers()
  open = mostOpen = made = sharpened = 0
  breaks = null
  loadLand.mockClear()
  completeLand.mockClear()
  loadLand.mockImplementation(async (points) => ({ points }))
})

const all = async <T>(work: Promise<T>) => {
  void work.catch(() => {})
  await vi.advanceTimersByTimeAsync(2000)
  return work
}

describe('pictures of the model', () => {
  it('draws the same picture once, however often it is asked for', async () => {
    const p = make()
    const [a, b] = await all(Promise.all([p.draw(want()), p.draw(want())]))
    expect(a).toBe(b)
    expect(await p.draw(want())).toBe(a)
    expect(p.ready(want())).toBe(a)
    expect(sharpened).toBe(1)
  })

  it('fetches a route once for all its pictures and again only when it changes', async () => {
    const p = make()
    await all(Promise.all([p.draw(turned(1)), p.draw(turned(2))]))
    expect(loadLand).toHaveBeenCalledTimes(1)
    await all(p.draw(want({ route: { key: 'b', points: [] } })))
    expect(loadLand).toHaveBeenCalledTimes(2)
  })

  it('never has two models open, and none a while after the last picture', async () => {
    const p = make()
    await all(Promise.all([p.draw(want()), p.draw(want({ route: { key: 'b', points: [] } })), p.draw(turned(3))]))
    expect(mostOpen).toBe(1)
    expect(open).toBe(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(open).toBe(0)
  })

  it('leaves out a picture nobody waits for any more', async () => {
    const p = make()
    const first = p.draw(want())
    const stop = new AbortController()
    const passing = p.draw(turned(5), stop.signal)
    void passing.catch(() => {})
    stop.abort()
    await all(first)
    await expect(passing).rejects.toMatchObject({ name: 'AbortError' })
    expect(sharpened).toBe(1)
  })

  it('stops a picture given up half way, and goes on with the same model', async () => {
    const p = make()
    const stop = new AbortController()
    const passing = p.draw(turned(1), stop.signal)
    void passing.catch(() => {})
    await vi.advanceTimersByTimeAsync(50)
    stop.abort()
    await all(p.draw(turned(2)))
    expect([made, sharpened]).toEqual([1, 1])
    expect(p.ready(turned(1))).toBeNull()
  })

  it('fetches other land for another area', async () => {
    const p = make()
    await all(Promise.all([p.draw(want()), p.draw(want({ area: 1 })), p.draw(want({ area: 2 }))]))
    expect(loadLand.mock.calls).toEqual([[[], 1, false, undefined], [[], 2, false, undefined]])
    expect(mostOpen).toBe(1)
  })

  it('completes the same land for each look, and asks again when that failed', async () => {
    const p = make()
    const real = want({ settings: { ...DEFAULT_TERRAIN_SETTINGS, look: 'real' } })
    completeLand.mockRejectedValueOnce(new TerrainModelError('network'))
    await expect(all(p.draw(real))).rejects.toMatchObject({ reason: 'network' })
    await all(p.draw(real))
    await all(p.draw(want({ settings: { ...DEFAULT_TERRAIN_SETTINGS, look: 'origami' } })))
    expect(completeLand.mock.calls.map(([, look]) => look)).toEqual(['real', 'real', 'origami'])
    expect(loadLand).toHaveBeenCalledTimes(1)
    expect(made).toBe(1)
  })

  it('keeps the turn while a model is being turned, and hands its last picture on', async () => {
    const p = make()
    const live = await all(p.live(want(), () => {}))
    const other = p.draw(turned(9))
    await vi.advanceTimersByTimeAsync(5000)
    expect([mostOpen, open, sharpened]).toEqual([1, 1, 0])
    live.draw(turned(3))
    expect(await all(live.sharpen(turned(3)))).toBe(true)
    live.close()
    await all(other)
    expect(p.ready(turned(3))).not.toBeNull()
    expect([made, sharpened]).toEqual([1, 2])
    await vi.advanceTimersByTimeAsync(5000)
    expect(open).toBe(0)
  })

  it('does not mix a cut out picture with one on its ground', async () => {
    const p = make()
    const [a, b] = await all(Promise.all([p.draw(want()), p.draw(want({ ground: true }))]))
    expect(a).not.toBe(b)
    expect([made, mostOpen]).toEqual([2, 1])
  })

  it('tries again after a lost network and after a lost graphics card', async () => {
    const p = make()
    loadLand.mockRejectedValueOnce(new TerrainModelError('network'))
    await expect(all(p.draw(want()))).rejects.toMatchObject({ reason: 'network' })
    breaks = 'context-lost'
    await expect(all(p.draw(want()))).rejects.toMatchObject({ reason: 'context-lost' })
    expect(open).toBe(0)
    breaks = null
    await all(p.draw(want()))
    expect([made, sharpened, open]).toEqual([2, 1, 1])
  })

  it('gives up on a network that never answers', async () => {
    const p = make()
    loadLand.mockReturnValueOnce(new Promise(() => {}))
    const picture = p.draw(want())
    void picture.catch(() => {})
    await vi.advanceTimersByTimeAsync(46_000)
    await expect(picture).rejects.toMatchObject({ reason: 'network' })
  })

  it('lets go of everything when the last model is gone', async () => {
    const p = make()
    await all(p.draw(want()))
    p.forget()
    expect(open).toBe(0)
    expect(p.ready(want())).toBeNull()
  })

  it('tells what went wrong', () => {
    expect(failureOf(new TerrainModelError('no-webgl2'))).toBe('no-webgl2')
    expect(failureOf(new TypeError('Failed to fetch dynamically imported module: x'))).toBe('network')
    expect(failureOf(new Error('?'))).toBe('failed')
  })

  it('knows a picture by all that changes it', () => {
    const keys = [want(), turned(1), want({ width: 2160 }), want({ settings: { ...DEFAULT_TERRAIN_SETTINGS, light: 'night' } }), want({ settings: { ...DEFAULT_TERRAIN_SETTINGS, weather: 'clouds' } }), want({ route: { key: 'b', points: [] } })].map(pictureKey)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('keeps the shape of a very large picture and stays within the card', () => {
    expect(pictureSize(1080, 864, 2)).toEqual({ width: 2160, height: 1728 })
    const { width, height } = pictureSize(2160, 1728, 2)
    expect(width * height).toBeLessThan(8_010_000)
    expect(width / height).toBeCloseTo(1.25, 2)
  })

  it('draws again for another board, but not for its size when there is none', () => {
    const boards = { at: [], list: [], size: 1, key: 'a' }
    expect(pictureKey(want({ boards }))).not.toBe(pictureKey(want()))
    expect(pictureKey(want({ boards: { ...boards, size: 2 } }))).not.toBe(pictureKey(want({ boards })))
    expect(pictureKey(want({ boards: { ...boards, key: '', size: 2 } }))).toBe(pictureKey(want()))
  })

  it('draws again when a sight is picked, named or has its caption taken off', () => {
    const sight = { name: 'Zamek', lat: 50, lon: 19 }
    const keys = [want(), want({ captions: { choices: [], size: 1 } }), want({ captions: { choices: [{ ...sight, labelled: false }], size: 1 } }), want({ captions: { choices: [{ ...sight, text: 'Mój zamek' }], size: 1 } }), want({ settings: { ...DEFAULT_TERRAIN_SETTINGS, sights: [{ ...sight, shown: true }] } })].map(pictureKey)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('starts as the engine does', () => {
    expect(DEFAULT_TERRAIN_SETTINGS).toEqual({ ...DEFAULT_SETTINGS, area: 1, boards: 'both', boardSize: 1 })
    expect({ ...DEFAULT_TERRAIN_VIEW, progress: 1 }).toEqual(DEFAULT_VIEW)
    expect(shared.isOpen).toBe(false)
  })
})
