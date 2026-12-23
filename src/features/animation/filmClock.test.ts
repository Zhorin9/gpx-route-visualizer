// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { INITIAL_DOCUMENT } from '../../store/document'
import { makeWaypoint } from '../../store/defaults'
import { useAppStore } from '../../store/useAppStore'
import type { Photo } from '../../types'
import { projectRecord, restoredDocument } from '../session/model'
import { selectDuration, selectPhotoStops } from './filmClock'
import { selectRideDuration, stretchOpacity } from './model/timeline'

const initial = useAppStore.getState()
const get = () => useAppStore.getState()
const photo = (id: number): Photo => ({ id, name: `${id}.jpg`, image: {} as HTMLCanvasElement, thumb: 'data:image/png;base64,' })
const stopIds = () => selectPhotoStops(get()).map((s) => s.waypointId)

async function gpx(lat: number, name: string) {
  const points = Array.from({ length: 11 }, (_, i) => `<trkpt lat="${lat + i * 0.01}" lon="15"><ele>300</ele></trkpt>`).join('')
  return new File([`<?xml version="1.0"?><gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${name}</name><trkseg>${points}</trkseg></trk></gpx>`], `${name}.gpx`)
}

beforeEach(async () => {
  useAppStore.setState(initial, true)
  await get().loadGpxFile(await gpx(50, 'A'))
  useAppStore.setState({ photos: [photo(1), photo(2)], waypoints: [{ ...makeWaypoint(1, 3), photoId: 1 }, { ...makeWaypoint(2, 7), photoId: 2 }, makeWaypoint(3, 5)] })
  get().updateAnimation({ enabled: true, photoStops: 'print' })
})

describe('stops of a project', () => {
  it('makes the film as much longer as its stops last', () => {
    expect(stopIds()).toEqual([1, 2])
    expect(selectDuration(get())).toBeCloseTo(selectRideDuration(get()) + 5)
  })

  it('works its list out once, not on every frame', () => {
    expect(selectPhotoStops(get())).toBe(selectPhotoStops(get()))
  })

  it('has none until they are turned on', () => {
    get().updateAnimation({ photoStops: undefined })
    expect(stopIds()).toEqual([])
    expect(selectDuration(get())).toBe(selectRideDuration(get()))
  })

  it('follows the places: deleted, without a photo, switched off, out of the visible range', () => {
    get().deleteWaypoint(1)
    expect(stopIds()).toEqual([2])
    get().updateWaypoint(2, { filmStop: { off: true } })
    expect(stopIds()).toEqual([])
    get().updateWaypoint(2, { filmStop: undefined })
    useAppStore.setState({ photos: [photo(1)] })
    expect(stopIds()).toEqual([])
    useAppStore.setState({ photos: [photo(1), photo(2)] })
    get().setRange({ start: 0, end: 5 })
    expect(stopIds()).toEqual([])
  })

  it('stops on every day of a route of several files', async () => {
    await get().loadGpxFile(await gpx(51, 'B'), true)
    useAppStore.setState((s) => ({ waypoints: [...s.waypoints, { ...makeWaypoint(4, 15), photoId: 1 }] }))
    expect(stopIds()).toEqual([1, 2, 4])
    const ats = selectPhotoStops(get()).map((s) => s.at)
    expect(ats).toEqual([...ats].sort((a, b) => a - b))
  })

  it('has none in a carousel', () => {
    get().setCarousel(true)
    expect(get().slides.length).toBeGreaterThan(1)
    expect(stopIds()).toEqual([])
  })

  it('undoes, and keeps the times of places while the stops are off', () => {
    get().updateWaypoint(1, { filmStop: { seconds: 3 } })
    get().updateAnimation({ photoStops: undefined })
    get().updateAnimation({ photoStops: 'full' })
    expect(selectPhotoStops(get())[0].seconds).toBe(4)
    get().undo()
    // Quick changes of one setting undo together.
    expect(get().animation.photoStops).toBe('print')
  })

  it('leaves a project saved before the stops as it was, and saves new ones with it', () => {
    const { photoStops: _, ...before } = get().animation
    const old = restoredDocument(projectRecord({ ...get(), ...INITIAL_DOCUMENT, animation: before }, 'a', 'A', 0))
    expect(old.animation).toEqual(before)
    expect(restoredDocument(projectRecord(get(), 'b', 'B', 0)).animation.photoStops).toBe('print')
  })
})

describe('a stretch of the route', () => {
  it('is there while the line passes it and gone afterwards', () => {
    expect([1, 4, 6, 8, 9].map((t) => stretchOpacity(4, 8, t))).toEqual([0, 1, 1, 1, 0])
  })

  it('stays long enough to be read when it is short', () => {
    expect(stretchOpacity(4, 4.2, 5.4)).toBe(1)
    expect(stretchOpacity(4, 4.2, 6)).toBe(0)
  })
})
