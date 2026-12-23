// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { useAppStore } from '../useAppStore'
import { freshStore, get, fakePhoto } from '../testing'

freshStore()

describe('photo library', () => {
  it('removes a photo and empties the slots that used it', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2)] })
    get().setLayout(0, 'g2h')
    get().assignPhoto(0, 0, 1)
    get().assignPhoto(0, 1, 2)
    get().removePhoto(1)
    expect(get().photos.map((p) => p.id)).toEqual([2])
    expect(get().slides[0].slots[0]).toBeUndefined()
    expect(get().slides[0].slots[1]?.photoId).toBe(2)
  })
})

describe('photos on the map', () => {
  it('adds a place with a photo, selected, in one undo step', () => {
    useAppStore.setState({ photos: [fakePhoto(3)] })
    const past = get().past.length
    const id = get().addPhotoWaypoint(12.5, 3)
    expect(get().waypoints.find((w) => w.id === id)).toMatchObject({ trackPos: 12.5, photoId: 3 })
    expect(get().selection).toEqual({ kind: 'waypoint', id })
    expect(get().past).toHaveLength(past + 1)
    get().undo()
    expect(get().waypoints).toHaveLength(0)
  })

  it('moves the labels of a spread in one undo step and leaves the dots where they are', () => {
    get().addWaypoint(1)
    get().addWaypoint(2)
    const before = get().waypoints
    const past = get().past.length
    get().spreadWaypointLabels((wps) => new Map(wps.map((w, i) => [w.id, { dx: i * 100, dy: -50 }])))
    expect(get().waypoints.map((w) => [w.trackPos, w.dx, w.dy])).toEqual([[1, 0, -50], [2, 100, -50]])
    expect(get().past).toHaveLength(past + 1)
    get().undo()
    expect(get().waypoints).toBe(before)
  })
})

describe('camera clocks and pinned photos', () => {
  // A point a minute from 08:00 UTC.
  const timedGpx = () =>
    new File(
      [
        `<gpx><trk><name>Gruzja</name><trkseg>${Array.from({ length: 60 }, (_, i) => `<trkpt lat="${42 + i * 0.001}" lon="44"><ele>10</ele><time>2026-05-03T08:${String(i).padStart(2, '0')}:00Z</time></trkpt>`).join('')}</trkseg></trk></gpx>`,
      ],
      'gruzja.gpx',
    )
  const at = (minute: number) => Date.UTC(2026, 4, 3, 8, minute)
  const H = 3_600_000

  it('moves places pinned by time with the camera clock, in one undo step, and leaves the others', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(timedGpx())
    // The camera wrote Polish time: two hours behind.
    useAppStore.setState({ photos: [{ ...fakePhoto(1), geo: { camera: 'X-T30', time: at(10) - 2 * H } }, { ...fakePhoto(2), geo: { camera: 'iPhone', time: at(30) } }] })
    get().pinPhotoWaypoints([
      { photoId: 1, trackPos: 20, pinnedBy: 'time' },
      { photoId: 2, trackPos: 30, pinnedBy: 'time' },
    ])
    expect(get().waypoints.map((w) => [w.photoId, w.pinnedBy])).toEqual([[1, 'time'], [2, 'time']])
    const past = get().past.length
    get().setCameraClock('X-T30', 2 * H)
    expect(get().cameraClocks).toEqual({ 'X-T30': 2 * H })
    expect(get().waypoints.map((w) => w.trackPos)).toEqual([10, 30])
    expect(get().past).toHaveLength(past + 1)
    get().undo()
    expect(get().cameraClocks).toEqual({})
    expect(get().waypoints[0].trackPos).toBe(20)
  })

  it('takes the pin off a place moved or given another photo by hand', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2)] })
    get().pinPhotoWaypoints([{ photoId: 1, trackPos: 5, pinnedBy: 'gps' }, { photoId: 2, trackPos: 6, pinnedBy: 'time' }])
    const [a, b] = get().waypoints
    get().updateWaypoint(a.id, { trackPos: 7 })
    get().updateWaypoint(b.id, { photoId: 1 })
    expect(get().waypoints.map((w) => w.pinnedBy)).toEqual([undefined, undefined])
  })

  it('pins and lays out the photos in a single step', () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2)] })
    const past = get().past.length
    get().pinPhotoWaypoints([{ photoId: 1, trackPos: 5, pinnedBy: 'gps' }, { photoId: 2, trackPos: 6, pinnedBy: 'gps' }], (wps) => new Map(wps.map((w, i) => [w.id, { dx: i * 300, dy: -40 }])))
    expect(get().waypoints.map((w) => [w.dx, w.dy])).toEqual([[0, -40], [300, -40]])
    expect(get().past).toHaveLength(past + 1)
  })
})
