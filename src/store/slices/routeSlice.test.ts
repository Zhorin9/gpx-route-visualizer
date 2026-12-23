// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { BUILT_IN_TEMPLATES } from '../../utils/templates'
import { selectRouteDays, selectTrack, trackCumKm } from '../derived'
import { useAppStore } from '../useAppStore'
import { daysOf } from '../../utils/series'
import { freshStore, initial, get, fakePhoto } from '../testing'

freshStore()

describe('multi-day routes', () => {
  const gpx = (lat: number, name: string) =>
    new File(
      [
        `<gpx><trk><name>${name}</name><trkseg>${[0, 1, 2].map((i) => `<trkpt lat="${lat + i * 0.01}" lon="19"><ele>10</ele></trkpt>`).join('')}</trkseg></trk></gpx>`,
      ],
      `${name}.gpx`,
    )

  it('forgets the days of the trip before when a new route is loaded, and undo brings them back', async () => {
    vi.useRealTimers()
    const written = { layout: 'board' as const, title: 'Bieszczady', band: '2026', firstDate: '2026-06-11', extra: [{ key: 'x1', date: '2026-06-15' }], edits: { p1: { name: 'Prom' } } }
    get().addSeriesSlide('summary')
    get().updateSlide(1, { summaryStyle: 'days', days: written, ownLook: { paper: '#ffffff', ink: '#000000', accent: '#aa0000' } })
    await get().loadGpxFile(gpx(50, 'Pierwszy'))
    await get().loadGpxFile(gpx(51, 'Drugi'), true)
    expect(daysOf(get().slides[1])).toEqual(written)
    get().removePart(2)
    get().updateDays(1, 'p2', (s) => ({ days: { ...s.days, page: 0 } }))
    await get().loadGpxFile(gpx(52, 'Trzeci'))
    expect(daysOf(get().slides[1])).toEqual({ layout: 'board', page: undefined, trip: undefined, edits: {} })
    expect(get().slides[1].ownLook?.paper).toBe('#ffffff')
    get().undo()
    expect(daysOf(get().slides[1])).toMatchObject(written)

    get().setAspectKey('16:9')
    await get().loadGpxFile(gpx(53, 'Czwarty'))
    const all = [...get().slides, ...get().parkedSlides].flatMap((s) => daysOf(s) ?? [])
    expect(all).toEqual([{ layout: 'board', page: undefined, trip: undefined, edits: {} }])
  })

  it('joins files into one track with a day each and removes a day again', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'Pierwszy'))
    expect(selectRouteDays(get())).toHaveLength(0)
    await get().loadGpxFile(gpx(51, 'Drugi'), true)
    await get().loadGpxFile(gpx(52, 'Trzeci'), true)
    expect(selectRouteDays(get()).map((d) => [d.startIdx, d.endIdx])).toEqual([[0, 2], [3, 5], [6, 8]])
    expect(new Set(selectRouteDays(get()).map((d) => d.color)).size).toBe(3)
    expect(selectTrack(get())?.points).toHaveLength(9)

    get().addWaypoint(4)
    get().removePart(selectRouteDays(get())[1].id)
    expect(selectTrack(get())?.points).toHaveLength(6)
    expect(selectRouteDays(get()).map((d) => [d.startIdx, d.endIdx])).toEqual([[0, 2], [3, 5]])
    expect(get().waypoints).toHaveLength(0)

    get().removePart(selectRouteDays(get())[0].id)
    expect(selectRouteDays(get())).toHaveLength(0)
    expect(selectTrack(get())?.points).toHaveLength(3)
  })

  it('keeps the places of the other days where they were when a day is removed', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    await get().loadGpxFile(gpx(51, 'B'), true)
    await get().loadGpxFile(gpx(52, 'C'), true)
    get().addWaypoint(1)
    get().addWaypoint(7.5)
    const before = get().waypoints.map((w) => selectTrack(get())!.points[Math.floor(w.trackPos)].lat)
    get().removePart(selectRouteDays(get())[1].id)
    expect(get().waypoints.map((w) => selectTrack(get())!.points[Math.floor(w.trackPos)].lat)).toEqual(before)
    expect(get().waypoints[1].trackPos).toBe(4.5)
  })

  it('moves a place along the route in one undo step and lets go of its planner stop', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    const id = get().addWaypoint(0)
    get().updateWaypoint(id, { stopId: 7, dx: 30, dy: -20 })
    const steps = get().past.length
    get().moveWaypoint(id, 0.8)
    get().moveWaypoint(id, 1.5)
    expect(get().waypoints[0]).toMatchObject({ trackPos: 1.5, stopId: undefined, dx: 30, dy: -20 })
    expect(get().past.length).toBe(steps + 1)
    // Kept to the visible range.
    get().moveWaypoint(id, 9)
    expect(get().waypoints[0].trackPos).toBe(2)
    get().undo()
    expect(get().waypoints[0]).toMatchObject({ trackPos: 0, stopId: 7 })
  })

  it('steps a place by a distance along the route', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    const id = get().addWaypoint(0)
    const cum = trackCumKm(selectTrack(get()), [])!
    get().stepWaypoint(id, cum[1] / 2)
    expect(get().waypoints[0].trackPos).toBeCloseTo(0.5)
    get().stepWaypoint(id, -10)
    expect(get().waypoints[0].trackPos).toBe(0)
  })

  it('undoes appending a day: the track and its range go back together', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    get().setRange({ start: 0, end: 1 })
    await get().loadGpxFile(gpx(51, 'B'), true)
    get().undo()
    expect(selectTrack(get())?.points).toHaveLength(3)
    expect(get().range).toEqual({ start: 0, end: 1 })
  })

  it('undoes loading another file: the previous route comes back with its places', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    get().addWaypoint(1)
    await get().loadGpxFile(gpx(60, 'B'))
    expect(selectTrack(get())?.points[0].lat).toBe(60)
    expect(get().waypoints).toHaveLength(0)
    get().undo()
    expect(selectTrack(get())?.points[0].lat).toBe(50)
    expect(get().waypoints).toHaveLength(1)
    expect(get().texts.find((t) => t.role === 'title')?.text).toBe('A')
  })

  it('undoes a change of a day colour', async () => {
    vi.useRealTimers()
    await get().loadGpxFile(gpx(50, 'A'))
    await get().loadGpxFile(gpx(51, 'B'), true)
    const color = selectRouteDays(get())[1].color
    get().updatePart(selectRouteDays(get())[1].id, { color: '#123456' })
    expect(selectRouteDays(get())[1].color).toBe('#123456')
    get().undo()
    expect(selectRouteDays(get())[1].color).toBe(color)
  })

  it('turns the track name into one centred title, styled by the template', async () => {
    vi.useRealTimers()
    const plakat = BUILT_IN_TEMPLATES.find((t) => t.id === 'plakat')!
    get().applyTemplate(plakat, { fonts: true, route: false, frame: false, colors: true, layout: false, points: false, effects: false, photo: false })
    await get().loadGpxFile(gpx(50, 'Sardynia'))
    await get().loadGpxFile(gpx(51, 'Dzień 2'), true)
    const titles = get().texts.filter((t) => t.role === 'title')
    expect(titles).toHaveLength(1)
    expect(titles[0]).toMatchObject({ text: 'Sardynia', x: 0, fontFamily: 'Cinzel', color: plakat.textColor, uppercase: true })

    await get().loadGpxFile(gpx(52, 'Korsyka'))
    expect(get().texts.filter((t) => t.role === 'title').map((t) => t.text)).toEqual(['Korsyka'])
  })
})

describe('place look', () => {
  const three = () => {
    useAppStore.setState({ photos: [fakePhoto(1), fakePhoto(2), fakePhoto(3)] })
    const ids = [10, 40, 70].map((pos) => get().addWaypoint(pos))
    ids.forEach((id, i) => get().updateWaypoint(id, { photoId: i + 1 }))
    vi.advanceTimersByTime(1000)
    return ids
  }
  const place = (id: number) => get().waypoints.find((w) => w.id === id)!

  it('changes one place only, and undo takes the exception back', () => {
    const [a, b] = three()
    get().updatePointLook(a, { marker: 'circle', size: 'S' })
    expect(place(a).look).toEqual({ marker: 'circle', size: 'S' })
    expect(place(b).look).toBeUndefined()
    expect(get().pointStyle).toEqual(initial.pointStyle)
    get().undo()
    expect(place(a).look).toBeUndefined()
  })

  it('"set for all places" makes this look shared and clears every exception in one step', () => {
    const [a, b, c] = three()
    get().updatePointLook(a, { marker: 'polaroid', size: 'L', tilt: 8 })
    vi.advanceTimersByTime(1000)
    get().updatePointLook(b, { marker: 'film' })
    vi.advanceTimersByTime(1000)
    const steps = get().past.length
    get().setSharedPointLook(a)
    expect(get().pointStyle).toEqual({ marker: 'polaroid', size: 'L', tilt: 8 })
    expect([a, b, c].map((id) => place(id).look)).toEqual([undefined, undefined, undefined])
    expect(get().past).toHaveLength(steps + 1)
    get().undo()
    expect(place(b).look).toEqual({ marker: 'film' })
    expect(get().pointStyle).toEqual(initial.pointStyle)
  })

  it('"as the others" drops the exception', () => {
    const [a] = three()
    get().updatePointLook(a, { marker: 'film', tilt: 5 })
    get().resetPointLook(a)
    expect(place(a).look).toBeUndefined()
  })

  it('a template changes the shared look and keeps the exceptions, as a slide keeps its own style', () => {
    const [a] = three()
    get().updatePointLook(a, { marker: 'film' })
    const square = BUILT_IN_TEMPLATES.find((t) => t.pointStyle?.marker === 'square')!
    get().applyTemplate(square, { fonts: false, route: false, frame: false, colors: false, layout: false, points: true, effects: false, photo: false })
    expect(get().pointStyle.marker).toBe('square')
    expect(place(a).look).toEqual({ marker: 'film' })
  })

  it('scatters the leans of the places with a photo in one undo step', () => {
    const ids = three()
    const bare = get().addWaypoint(90)
    vi.advanceTimersByTime(1000)
    const steps = get().past.length
    get().scatterPointTilts()
    expect(get().past).toHaveLength(steps + 1)
    const leans = ids.map((id) => pointLookTilt(place(id)))
    for (const lean of leans) expect(Math.abs(lean)).toBeGreaterThanOrEqual(2)
    expect(Math.sign(leans[0])).toBe(-Math.sign(leans[1]))
    expect(Math.sign(leans[1])).toBe(-Math.sign(leans[2]))
    expect(place(bare).look).toBeUndefined()
    get().undo()
    expect(ids.map((id) => place(id).look)).toEqual([undefined, undefined, undefined])
  })

  // An unset lean is the polaroid's own -3°.
  const pointLookTilt = (w: { look?: { tilt?: number } }) => w.look?.tilt ?? -3

  it('a new place takes the shared look', () => {
    const [a] = three()
    get().updatePointLook(a, { marker: 'circle' })
    expect(place(get().addWaypoint(95)).look).toBeUndefined()
  })
})
