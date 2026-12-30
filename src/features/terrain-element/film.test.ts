// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { TERRAIN_BACKGROUND, terrainKind } from '../../core/model/terrainModel'
import { INITIAL_DOCUMENT } from '../../store/document'
import { useAppStore } from '../../store/useAppStore'
import type { GpxPoint } from '../../types'
import { selectDuration, selectPhotoStops } from '../animation/filmClock'
import { textsLast } from '../animation/modelFilm'
import { DEFAULT_ANIMATION } from '../animation/types'
import { DEFAULT_CAMERA } from '../camera/model/camera'
import { filmAt, filmKeyOn } from './film'
import { setHead } from './playFilm'
import { selectSubject } from './scenes'

const points = Array.from({ length: 101 }, (_, i) => ({ lat: 50 + Math.sin(i / 9) * 0.02, lon: 19 + i * 0.002 })) as GpxPoint[]
const now = () => useAppStore.getState()
const start = (over = {}) => useAppStore.setState({ ...INITIAL_DOCUMENT, routeSource: { name: 'x', parts: [{ sourceKey: 'k' }] }, trackCache: { k: points }, range: { start: 10, end: 90 }, ...over } as never)
const onLand = { collage: { ...INITIAL_DOCUMENT.collage, bgKind: 'terrain' } }
const at = (t: number, key = TERRAIN_BACKGROUND) => filmAt(now(), key, t, 1)!

beforeEach(() => start(onLand))

describe('turning the animation on', () => {
  it('sets the film of a model up, in one step to undo', () => {
    now().updateAnimation({ enabled: true })
    const { animation, camera } = now()
    expect(camera).toMatchObject({ mode: 'flyover', zoom: 2.7 })
    expect(animation.clips.route).toEqual({ start: 4, duration: 9 })
    expect(textsLast(animation.clips)).toBe(true)
    expect(selectDuration(now())).toBeCloseTo(16.6)
    now().undo()
    expect(now().animation).toEqual(DEFAULT_ANIMATION)
    expect(now().camera).toEqual(DEFAULT_CAMERA)
  })

  it('leaves alone what the person has set, and projects without a model', () => {
    const clips = { ...DEFAULT_ANIMATION.clips, route: { start: 1, duration: 5 } }
    start({ ...onLand, animation: { ...DEFAULT_ANIMATION, clips }, camera: { ...DEFAULT_CAMERA, zoom: 4 } })
    now().updateAnimation({ enabled: true })
    expect(now().animation.clips).toEqual(clips)
    expect(now().camera.zoom).toBe(4)
    start()
    now().updateAnimation({ enabled: true })
    expect(now().animation).toEqual({ ...DEFAULT_ANIMATION, enabled: true })
    expect(now().camera).toEqual(DEFAULT_CAMERA)
  })

  it('turns a printed map less than a block, until the person sets the turn', () => {
    const turn = () => at(0).shot!.frame.turn
    now().updateAnimation({ enabled: true })
    expect(turn()).toBe(56)
    now().updateTerrainScene(TERRAIN_BACKGROUND, { settings: { look: 'table' } })
    expect(turn()).toBe(20)
    now().updateCamera({ modelTurn: 90 })
    expect(turn()).toBe(90)
  })

  it('changes the timing along with the background, in one step to undo, unless the person has set it', () => {
    now().updateAnimation({ enabled: true })
    const film = now().animation.clips
    now().updateBackground({ bgKind: 'color' })
    expect(now().animation.clips).toEqual(DEFAULT_ANIMATION.clips)
    now().undo()
    expect([now().collage.bgKind, now().animation.clips]).toEqual(['terrain', film])
    now().setDrawDuration(12)
    const own = now().animation.clips
    now().updateBackground({ bgKind: 'color' })
    expect(now().animation.clips).toEqual(own)
  })

  it('gives the film to a model that comes while the animation is on', () => {
    start()
    now().updateAnimation({ enabled: true })
    now().updateBackground({ bgKind: 'terrain' })
    expect(now().animation.clips.route).toEqual({ start: 4, duration: 9 })
    expect(now().camera.mode).toBe('flyover')
  })

  it('keeps the texts after a longer ride', () => {
    now().updateAnimation({ enabled: true })
    now().setDrawDuration(12)
    expect(now().animation.clips.header.start).toBeCloseTo(17.2)
    now().setTextsLast(false)
    expect(now().animation.clips.header).toEqual(DEFAULT_ANIMATION.clips.header)
  })
})

describe('the film of a model', () => {
  beforeEach(() => now().updateAnimation({ enabled: true }))

  it('draws the ride on the land and ends as the picture', () => {
    expect(at(1).shot!.frame).toMatchObject({ progress: 0, near: 0, opening: 1 })
    expect(at(8.5).shot!.frame.progress).toBeCloseTo(0.5, 1)
    expect(at(13.5).shot!.frame.progress).toBe(1)
    expect(at(15.1).shot).toBeNull()
    expect(at(15.1).want.view).toEqual(selectSubject(now(), TERRAIN_BACKGROUND)!.view)
  })

  it('raises a board when the ride comes to its place', () => {
    start({ ...onLand, waypoints: [{ id: 1, trackPos: 50, text: 'Dom' }] })
    now().updateAnimation({ enabled: true })
    expect(at(6).shot!.frame.boards[0]).toBeLessThan(0)
    expect(at(12).shot!.frame.boards[0]).toBeGreaterThan(1)
  })

  it('gives a model on a slide the whole slide to move over', () => {
    start()
    const key = now().addTerrainModel()
    now().updateAnimation({ enabled: true })
    expect(key).toBe(terrainKind(1))
    expect(filmKeyOn(now(), 0)).toBe(key)
    const { want, shot } = at(8, key)
    expect(want.width / want.height).toBeCloseTo(9 / 16, 2)
    expect(shot!.part!.w).toBeGreaterThan(0.5)
    expect(at(16, key).shot).toBeNull()
  })

  it('stops at photos of the places', () => {
    start({ ...onLand, waypoints: [{ id: 1, trackPos: 50, text: '', photoId: 3 }], photos: [{ id: 3 }], animation: { ...DEFAULT_ANIMATION, photoStops: 'print' } })
    expect(selectPhotoStops(now())).toHaveLength(1)
  })

  it('tells a head that moved from one that stands, so a still film needn\'t wait for the canvas', () => {
    expect([{ x: 0.2, y: 0.4 }, { x: 0.2, y: 0.4 }, { x: 0.3, y: 0.4 }, null, null].map(setHead)).toEqual([true, false, true, true, false])
  })

  it('leaves the camera still in a carousel', () => {
    const [first] = now().slides
    start({ ...onLand, animation: now().animation, camera: now().camera, slides: [first, { ...first, id: 'two' }] })
    expect(at(5).shot!.frame).toMatchObject({ near: 0, turned: 0 })
  })
})

describe('the clock of the clouds', () => {
  it('tells every moment of the film, and stands with a still camera', () => {
    now().updateAnimation({ enabled: true })
    const { clock, ...frame } = at(6).shot!.frame
    expect(clock).toMatchObject({ time: 6 })
    expect(at(clock!.end).shot).toBeNull()
    expect(clock!.at(6)).toMatchObject({ progress: frame.progress, near: frame.near, turned: frame.turned })
    expect(clock!.at(clock!.end)).toMatchObject({ near: 0, turned: 0, home: 1 })
    useAppStore.setState({ camera: { ...now().camera, mode: 'static' } })
    expect(at(6).shot!.frame.clock).toBeUndefined()
  })
})

describe('who rides along the route', () => {
  const frame = (t: number) => at(t).shot!.frame
  const ride = (over: object) => useAppStore.setState({ animation: { ...now().animation, ...over } })

  beforeEach(() => now().updateAnimation({ enabled: true }))

  it('takes the place of the dot, and leaves with it', () => {
    expect(frame(8)).toMatchObject({ dot: 1 })
    expect(frame(8).rider).toBeUndefined()
    ride({ vehicle: 'bike', headSize: 18 })
    expect(frame(8)).toMatchObject({ dot: 0, rider: { kind: 'bike', size: 2, seconds: 9 } })
    expect(frame(8).clock!.at(16).rider!.size).toBeLessThan(0.5)
    ride({ headDot: false })
    expect(frame(8)).toMatchObject({ dot: 0, rider: { size: 0 } })
  })

  it('stays a dot for a vehicle without a figure', () => {
    ride({ vehicle: 'plane' })
    expect(frame(8)).toMatchObject({ dot: 1 })
    expect(frame(8).rider).toBeUndefined()
  })

  it('changes with the legs of a trip', () => {
    const half = { k: points.slice(0, 51), l: points.slice(50) }
    useAppStore.setState({ routeSource: { name: 'x', parts: [{ sourceKey: 'k', vehicle: 'car' }, { sourceKey: 'l', vehicle: 'walker' }] }, trackCache: half } as never)
    expect(frame(5).rider?.kind).toBe('car')
    expect(frame(12.5).rider?.kind).toBe('walker')
  })
})
