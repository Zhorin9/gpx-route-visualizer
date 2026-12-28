// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { DEFAULT_TERRAIN_SETTINGS } from '../../core/model/terrainModel'
import { INITIAL_DOCUMENT } from '../../store/document'
import { makeWaypoint } from '../../store/defaults'
import { useAppStore } from '../../store/useAppStore'
import type { GpxPoint, Photo, Waypoint } from '../../types'
import { fitRoute } from '../terrain-model/data/block'
import { townsAlong } from '../terrain-model/data/towns'
import { covered, hang, modelPlace } from '../terrain-model/scene/boards'
import { planTowns, selectBoards } from './boards'

const points = Array.from({ length: 101 }, (_, i) => ({ lat: 50, lon: 19 + i * 0.002 })) as GpxPoint[]
const routeSource = { name: 'x', parts: [{ sourceKey: 'k' }] }
const trackCache = { k: points }
const all = { start: 0, end: 100 }
const place = (id: number, trackPos: number, patch: Partial<Waypoint> = {}): Waypoint => ({ ...makeWaypoint(id, trackPos), text: '', ...patch })
const photo = (id: number) => ({ id, name: 'a', thumb: '', image: { width: 40, height: 30 } }) as unknown as Photo

const shows = (boards: 'none' | 'names' | 'photos' | 'both', key = 'terrainModel:1') => ({ key, settings: { ...DEFAULT_TERRAIN_SETTINGS, boards } })

describe('places as boards', () => {
  const state = (over: object) => ({ ...useAppStore.getState(), ...INITIAL_DOCUMENT, routeSource, trackCache, ...over }) as never
  const waypoints = [place(1, 10.5, { text: 'Hel\nport' }), place(2, 50, { photoId: 7 }), place(3, 70), place(4, 95, { text: 'cut off' })]

  it('shows names, photos or both, and nothing that is empty or off the shown stretch', () => {
    const s = state({ waypoints, photos: [photo(7)], range: { start: 0, end: 90 } })
    const of = (shown: 'none' | 'names' | 'photos' | 'both') => selectBoards(s, shows(shown)).list.map((b) => [b.name, !!b.photo])
    expect(of('both')).toEqual([['Hel port', false], ['', true]])
    expect(of('names')).toEqual([['Hel port', false]])
    expect(of('photos')).toEqual([['', true]])
    expect(of('none')).toEqual([])
    expect(selectBoards(s, shows('names')).list[0].lon).toBeCloseTo(19.021)
  })

  it('has the same key until something seen changes', () => {
    const key = (list: Waypoint[], photos = [photo(7)]) => selectBoards(state({ waypoints: list, photos, range: all }), shows('both')).key
    const shots = [photo(7)]
    expect(key(waypoints.map((w) => ({ ...w, dx: 9 })), shots)).toBe(key(waypoints, shots))
    expect(key(waypoints.map((w) => ({ ...w, text: 'b' })), shots)).not.toBe(key(waypoints, shots))
    expect(key(waypoints, [photo(7)])).not.toBe(key(waypoints, shots))
  })

  it('keeps clear of the title and the stats, where the slide is the land', () => {
    const s = state({ waypoints, photos: [], range: all })
    expect(selectBoards(s, shows('names')).clear).toBeUndefined()
    expect(selectBoards(s, shows('names', 'background')).clear).toMatchObject({ x: 0, y: 0, w: 1 })
    expect(selectBoards(s, shows('names', 'background'))).toBe(selectBoards(s, shows('names', 'background')))
  })

  it('names a nameless photo close by, adds a place elsewhere, and never the same name twice', () => {
    const towns = [{ name: 'Alfa', lat: 50.001, lon: 19.02 }, { name: 'Beta', lat: 50, lon: 19.1 }, { name: 'Gama', lat: 50, lon: 19.19 }]
    const plan = planTowns(towns, [place(1, 12, { photoId: 7 }), place(2, 80, { text: 'Gama' })], points, all, 14)
    expect([...plan.named]).toEqual([[1, 'Alfa']])
    expect(plan.added).toEqual([{ trackPos: 50, text: 'Beta' }])
  })
})

describe('boards on the model', () => {
  it('finds a place of the ride on the block, over the date line too', () => {
    for (const lon of [19, 179.95]) {
      const ride = [{ lat: 50, lon }, { lat: 50.05, lon: ((lon + 0.1 + 180) % 360) - 180 }]
      const { block, line } = fitRoute(ride)
      const [x, z] = modelPlace(block, ride[1])
      expect(x).toBeCloseTo(line[line.length - 2])
      expect(z).toBeCloseTo(line[line.length - 1])
    }
  })

  it('hangs boards clear of each other and inside the picture', () => {
    const taken: ReturnType<typeof hang>[] = []
    for (const x of [30, 500, 520, 540]) taken.push(hang({ x, y: 600 }, { w: 200, h: 50 }, 60, 8, taken, { w: 1080, h: 1350 }))
    taken.forEach((a, i) => {
      expect(a.x).toBeGreaterThanOrEqual(0)
      for (const b of taken.slice(0, i)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true)
    })
  })

  it('stays off the part kept clear as long as there is room', () => {
    const clear = { x: 0, y: 0, w: 1080, h: 500 }
    expect(hang({ x: 500, y: 640 }, { w: 200, h: 50 }, 60, 8, [{ x: 480, y: 520, w: 100, h: 60 }], { w: 1080, h: 1350 }, clear).y).toBeGreaterThanOrEqual(500)
  })

  it('keeps the post of a nearer board off a farther one', () => {
    const far = { x: 480, y: 400, w: 60, h: 100, foot: { x: 510, y: 560 } }
    const near = { ...hang({ x: 510, y: 700 }, { w: 200, h: 50 }, 60, 8, [far], { w: 1080, h: 1350 }, undefined, 6), foot: { x: 510, y: 700 } }
    expect(covered([near, far], 6)).toBe(0)
    expect(covered([{ ...near, y: 300 }, far], 6)).toBeGreaterThan(0)
  })

  it('picks the larger places first, only near the ride, in its order', () => {
    const { block, line } = fitRoute(points)
    const at = (name: string, kind: number, x: number, z = 0) => ({ name, kind, rank: 1, x, z })
    const towns = townsAlong([at('late', 2, 0.6), at('town', 1, -0.5), at('beside the town', 4, -0.45), at('far', 0, 0, 0.6), at('late', 2, 0.61)], line, block)
    expect(towns.map((t) => t.name)).toEqual(['town', 'late'])
    expect(towns[0].lat).toBeCloseTo(50, 3)
    expect(towns[0].lon).toBeCloseTo(19.1 - (0.5 * 0.1) / 0.78, 1)
  })
})
