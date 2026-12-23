// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { rangeStats, selectRouteParts, selectTrack } from '../../store/derived'
import { useAppStore } from '../../store/useAppStore'
import { cumulativeDistanceKm, parseGpxText, toGpxText } from '../../utils/gpx'
import { registerTravel } from '.'
import { moveSections } from './store'
import type { JoinedTrack } from '../../store/derived'
import type { TrackSection } from '../../core/model/sections'
import { addStop, insertStop, journeyOf, legPlans, makeStop, makeVia, removeStop, repeatAtEnd, reverseJourney, updateStop, type Journey } from './model/journey'
import { greatCircle } from './model/lines'
import { parseBRouter } from './providers/brouter'
import { areasFirst, atCentre, parsePhoton, placeAt, searchPlaces } from './providers/geocoding'
import { cached } from './providers/routing'
import { addAt } from './useTravel'
import { nearestLine } from './workspace/tripLayers'
import type { GpxPoint, Stop } from '../../types'

const GDANSK = { lat: 54.352, lon: 18.6466 }
const ISTANBUL = { lat: 41.0082, lon: 28.9784 }

const stop = (id: number, name: string, at: { lat: number; lon: number }, via = false): Stop => ({ id, name, ...at, via })

function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

// The route service is asked once a second: the clock jumps over the waits.
beforeAll(() => {
  vi.useFakeTimers().setTimerTickMode('nextTimerAsync')
})

describe('great circle', () => {
  it('is as long as the haversine distance and passes the arc midpoint', () => {
    const arc = greatCircle([GDANSK, ISTANBUL])
    const cum = cumulativeDistanceKm(arc)
    const direct = haversineKm(GDANSK, ISTANBUL)
    expect(Math.abs(cum[cum.length - 1] - direct) / direct).toBeLessThan(0.005)
    // The arc's middle is equally far from both ends.
    const mid = arc[Math.round(arc.length / 2)]
    expect(Math.abs(haversineKm(mid, GDANSK) - haversineKm(mid, ISTANBUL))).toBeLessThan(15)
    expect(arc[0]).toMatchObject(GDANSK)
    expect(arc[arc.length - 1].lat).toBeCloseTo(ISTANBUL.lat, 6)
  })

  it('crosses the antimeridian without a line across the world', () => {
    const arc = greatCircle([{ lat: 35.68, lon: 139.69 }, { lat: 34.05, lon: -118.24 }])
    for (let i = 1; i < arc.length; i++) expect(Math.abs(arc[i].lon - arc[i - 1].lon)).toBeLessThan(5)
    expect(arc[arc.length - 1].lon).toBeCloseTo(-118.24 + 360, 4)
  })
})

describe('journey', () => {
  const a = stop(1, 'A', { lat: 50, lon: 19 })
  const b = stop(2, 'B', { lat: 51, lon: 19 })
  const c = stop(3, 'C', { lat: 52, lon: 19 })
  const via = stop(4, 'v', { lat: 50.5, lon: 19.2 }, true)
  const trip: Journey = { stops: [a, via, b, c], legs: [{ mode: 'car' }, { mode: 'plane' }] }

  it('splits the stops into one leg per pair of named stops, with the via points inside', () => {
    expect(legPlans(trip).map((l) => [l.mode, l.stops.map((s) => s.name).join('')])).toEqual([
      ['car', 'AvB'],
      ['plane', 'BC'],
    ])
  })

  it('joins two legs into one when the stop between them goes', () => {
    const joined = removeStop(trip, b.id)
    expect(joined.legs).toEqual([{ mode: 'car' }])
    expect(legPlans(joined)[0].stops.map((s) => s.name).join('')).toBe('AvC')
    // The first stop takes its leg with it, and the via point can't start the trip.
    expect(removeStop(trip, a.id)).toEqual({ stops: [b, c], legs: [{ mode: 'plane' }] })
  })

  it('splits a leg with a stop put in between, both halves travelled alike, its via points dropped', () => {
    const d = stop(5, 'D', { lat: 50.6, lon: 19 })
    const timed: Journey = { ...trip, legs: [{ mode: 'car', line: 'road', duration: 6 }, { mode: 'plane' }] }
    expect(insertStop(timed, d, 0)).toEqual({ stops: [a, d, b, c], legs: [{ mode: 'car', line: 'road', duration: 6 }, { mode: 'car', line: 'road' }, { mode: 'plane' }] })
    expect(insertStop(trip, d, 1).stops.map((s) => s.name).join('')).toBe('AvBDC')
  })

  it('reverses the trip with each leg keeping its way of travel', () => {
    const back = reverseJourney(trip)
    expect(legPlans(back).map((l) => [l.mode, l.stops.map((s) => s.name).join('')])).toEqual([
      ['plane', 'CB'],
      ['car', 'BvA'],
    ])
  })

  it('turns a stop into a via point of the joined leg and back, never the first or last', () => {
    const joined = makeVia(trip, b.id)
    expect(joined.legs).toEqual([{ mode: 'car' }])
    expect(legPlans(joined)[0].stops.map((s) => s.name).join('')).toBe('AvBC')
    expect(makeVia(trip, a.id)).toBe(trip)
    expect(makeVia(trip, c.id)).toBe(trip)
    const split = makeStop(joined, b.id, 'B')
    expect(legPlans(split).map((l) => [l.mode, l.stops.map((s) => s.name).join('')])).toEqual([
      ['car', 'AvB'],
      ['car', 'BC'],
    ])
  })

  it('repeats a stop at the end as a new stop in the same place', () => {
    const loop = repeatAtEnd(trip, a.id, 'car')
    const last = loop.stops[loop.stops.length - 1]
    expect(last).toMatchObject({ name: 'A', lat: a.lat, lon: a.lon })
    expect(trip.stops.map((s) => s.id)).not.toContain(last.id)
    expect(loop.legs).toHaveLength(3)
  })

  it('reads the trip back from the planned parts of the route', () => {
    const parts = legPlans(trip).map((plan, i) => ({ id: i + 1, name: '', color: '', dashed: false, visible: true, sourceKey: '', plan }))
    expect(journeyOf(parts, null)).toEqual(trip)
    expect(addStop(journeyOf([], a), b, 'bike')).toEqual({ stops: [a, b], legs: [{ mode: 'bike' }] })
  })
})

describe('providers', () => {
  it('reads a BRouter answer with heights and times', () => {
    const points = parseBRouter(
      {
        features: [
          {
            geometry: { coordinates: [[18.6466, 54.352, 8], [18.6465, 54.3521, 9]] },
            properties: { times: [0, 1.5] },
          },
        ],
      },
      1000,
    )
    expect(points).toEqual([
      { lat: 54.352, lon: 18.6466, ele: 8, time: 1000 },
      { lat: 54.3521, lon: 18.6465, ele: 9, time: 2500 },
    ])
    expect(() => parseBRouter({ features: [] }, 0)).toThrow(/drogi/)
  })

  it('reads Photon places with their region', () => {
    const places = parsePhoton({
      features: [{ geometry: { coordinates: [18.654, 54.348] }, properties: { name: 'Gdańsk', state: 'województwo pomorskie', country: 'Polska' } }],
    })
    expect(places).toEqual([{ name: 'Gdańsk', detail: 'województwo pomorskie, Polska', lat: 54.348, lon: 18.654 }])
  })

  it('puts a town before a street named after it, unless the query is an address', () => {
    const feature = (name: string, type: string, lon: number) => ({ geometry: { coordinates: [lon, 47.5] as [number, number] }, properties: { name, type } })
    // Photon's order with a stop in Poland: the street in Gdańsk first.
    const answer = { features: [feature('Budapesztańska', 'street', 18.6), feature('Budapeszt', 'city', 19.04)] }
    expect(parsePhoton(areasFirst(answer, 'Budapeszt')).map((p) => p.name)).toEqual(['Budapeszt', 'Budapesztańska'])
    expect(parsePhoton(areasFirst(answer, 'ul. Budapeszt')).map((p) => p.name)).toEqual(['Budapesztańska', 'Budapeszt'])
  })

  it('moves a town from the middle of its borders to its centre, and keeps the point when that is unknown', async () => {
    // Gdańsk's borders reach far into the bay.
    const answer = { features: [{ geometry: { coordinates: [18.8, 54.42] as [number, number] }, properties: { name: 'Gdańsk', type: 'city', osm_type: 'R', osm_id: 1553098 } }] }
    const [gdansk] = parsePhoton(answer)
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify([{ name: 'Gdańsk', display_name: 'Gdańsk, Polska', lat: '54.3482907', lon: '18.6540233' }])))
    expect(await atCentre(gdansk)).toEqual({ name: 'Gdańsk', detail: '', lat: 54.3482907, lon: 18.6540233 })
    expect(String(fetch.mock.calls[0][0])).toContain('osm_ids=R1553098')
    fetch.mockRejectedValueOnce(new Error('offline'))
    expect(await atCentre(gdansk)).toMatchObject({ lat: 54.42, lon: 18.8 })
    // A street is where it is: nothing to ask.
    await atCentre({ name: 'Długa', detail: '', lat: 54.35, lon: 18.65 })
    expect(fetch).toHaveBeenCalledTimes(2)
    fetch.mockRestore()
  })

  it('asks Photon for names as they are on the spot, whatever the browser language', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ features: [] })))
    const signal = new AbortController().signal
    await searchPlaces('Warszawa', null, signal)
    await placeAt({ lat: 52.23, lon: 21.01 }, signal)
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([expect.stringContaining('&lang=default'), expect.stringContaining('&lang=default')])
    fetch.mockRestore()
  })
})

describe('planned trip on the route', () => {
  const initial = useAppStore.getState()
  const get = () => useAppStore.getState()
  beforeAll(registerTravel)
  beforeEach(() => useAppStore.setState(initial, true))

  const gdansk = stop(1, 'Gdańsk', GDANSK)
  const istanbul = stop(2, 'Stambuł', ISTANBUL)
  const flight: Journey = { stops: [gdansk, istanbul], legs: [{ mode: 'plane' }] }

  it('keeps a lone first stop outside the route until the second one comes', async () => {
    await get().setJourney({ stops: [gdansk], legs: [] }, 'add')
    expect(get().draftStop).toEqual(gdansk)
    expect(get().routeSource).toBeNull()
    expect(get().past).toHaveLength(0)
    await get().setJourney(addStop(journeyOf([], get().draftStop), istanbul, 'plane'), 'add')
    expect(get().draftStop).toBeNull()
    expect(get().waypoints.map((w) => w.text)).toEqual(['Gdańsk', 'Stambuł'])
  })

  it('turns a flight into a route with a title, labels at both ends and no climbing', async () => {
    await get().setJourney(flight, 'add')
    const parts = selectRouteParts(get())
    expect(parts).toHaveLength(1)
    expect(parts[0]).toMatchObject({ name: 'Gdańsk → Stambuł', groundElevation: false, estimatedTime: true })
    expect(get().routeStyle.dashed).toBe(true)
    expect(get().texts.find((t) => t.role === 'title')?.text).toBe('Gdańsk → Stambuł')
    expect(get().waypoints.map((w) => [w.text, w.trackPos])).toEqual([
      ['Gdańsk', 0],
      ['Stambuł', parts[0].endIdx],
    ])
    const track = selectTrack(get())
    const stats = rangeStats(track, get().range, [], parts)
    expect(stats?.elevationGainM).toBe(0)
    expect(stats?.estimatedTime).toBe(true)
    // ~1 640 km at 750 km/h.
    expect((stats?.durationMs ?? 0) / 3_600_000).toBeCloseTo(haversineKm(GDANSK, ISTANBUL) / 750, 1)
    get().undo()
    expect(get().routeSource).toBeNull()
  })

  it('keeps a boarding pass on its leg when the leg gets a new end', async () => {
    await get().setJourney(flight, 'add')
    get().addBoardingPass()
    const before = selectRouteParts(get())[0].id
    const ankara = stop(4, 'Ankara', { lat: 39.93, lon: 32.86 })
    await get().setJourney({ stops: [gdansk, ankara], legs: [{ mode: 'plane' }] }, 'edit')
    const parts = selectRouteParts(get())
    expect(parts[0].id).not.toBe(before)
    expect(get().boardingPasses[0].partId).toBe(parts[0].id)
  })

  it('keeps an unchanged leg, builds a new one and merges legs when the middle stop goes', async () => {
    const warsaw = stop(3, 'Warszawa', { lat: 52.23, lon: 21.01 })
    await get().setJourney({ stops: [gdansk, warsaw], legs: [{ mode: 'car', line: 'straight' }] }, 'add')
    const first = selectRouteParts(get())[0]
    await get().setJourney({ stops: [gdansk, warsaw, istanbul], legs: [{ mode: 'car', line: 'straight' }, { mode: 'plane' }] }, 'add')
    const [kept, flown] = selectRouteParts(get())
    expect(kept.sourceKey).toBe(first.sourceKey)
    expect(flown.plan?.mode).toBe('plane')
    expect(new Set([kept.color, flown.color]).size).toBe(2)
    expect(get().waypoints.map((w) => w.text)).toEqual(['Gdańsk', 'Warszawa', 'Stambuł'])

    await get().setJourney(removeStop(journeyOf(get().routeSource!.parts, null), warsaw.id), 'remove')
    expect(selectRouteParts(get()).map((p) => p.name)).toEqual(['Gdańsk → Stambuł'])
    expect(get().waypoints.map((w) => w.text)).toEqual(['Gdańsk', 'Stambuł'])
  })

  it('renames the label of a renamed stop, unless the label was written by hand', async () => {
    await get().setJourney(flight, 'add')
    await get().setJourney(updateStop(journeyOf(get().routeSource!.parts, null), gdansk.id, { name: 'Gdynia' }), 'name')
    expect(get().waypoints.map((w) => w.text)).toEqual(['Gdynia', 'Stambuł'])
    const own = get().waypoints[1]
    get().updateWaypoint(own.id, { text: 'Konstantynopol' })
    await get().setJourney(updateStop(journeyOf(get().routeSource!.parts, null), istanbul.id, { name: 'Istanbul' }), 'name')
    expect(get().waypoints.map((w) => w.text)).toEqual(['Gdynia', 'Konstantynopol'])
  })

  it('draws a leg the route service has no road for as a straight line and says so', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('operation killed by thread-priority-watchdog', { status: 400 }))
    await get().setJourney({ stops: [gdansk, istanbul], legs: [{ mode: 'car' }] }, 'add')
    fetch.mockRestore()
    expect(selectRouteParts(get())[0].plan).toMatchObject({ mode: 'car', line: 'straight' })
    expect(get().travelError).toMatch(/Gdańsk → Stambuł: Odcinek jest za długi/)
  })

  it('places a flight to the start before the GPX file', async () => {
    const file = new File(['<gpx><trk><trkseg><trkpt lat="41" lon="29"><ele>10</ele></trkpt><trkpt lat="41.01" lon="29"><ele>30</ele></trkpt></trkseg></trk></gpx>'], 'a.gpx')
    await get().loadGpxFile(file)
    await get().setJourney(flight, 'add', { atStart: true })
    const parts = selectRouteParts(get())
    expect(parts.map((p) => Boolean(p.plan))).toEqual([true, false])
    // Climbing counts on the ground only, not from the flight's zero height up to the file's first point.
    const stats = rangeStats(selectTrack(get()), get().range, [parts[1].startIdx], parts)
    expect(stats?.elevationGainM).toBe(20)
  })
})

describe('map menu', () => {
  it('finds the leg nearest the click by its distance from the line, not from the points', () => {
    const long = [{ x: 0, y: 0 }, { x: 200, y: 0 }]
    const near = [{ x: 90, y: 30 }, { x: 110, y: 30 }]
    expect(nearestLine({ x: 100, y: 5 }, [near, long])).toBe(1)
    expect(nearestLine({ x: 100, y: 25 }, [near, long])).toBe(0)
  })
})

describe('GPX export', () => {
  it('writes a file that reads back the same', () => {
    const points = greatCircle([GDANSK, ISTANBUL], 200).map((p, i) => ({ ...p, ele: i, time: 1_700_000_000_000 + i * 1000 }))
    const back = parseGpxText(toGpxText('Gdańsk – Stambuł & co', points))
    expect(back.name).toBe('Gdańsk – Stambuł & co')
    expect(back.points).toHaveLength(points.length)
    expect(back.points[3]).toEqual({ lat: +points[3].lat.toFixed(6), lon: +points[3].lon.toFixed(6), ele: 3, time: points[3].time })
  })
})

describe('route options and the train', () => {
  const initial = useAppStore.getState()
  const get = () => useAppStore.getState()
  beforeAll(registerTravel)
  beforeEach(() => useAppStore.setState(initial, true))

  const line = (from: [number, number], to: [number, number]) =>
    new Response(JSON.stringify({ features: [{ geometry: { coordinates: [[...from, 10], [...to, 20]] }, properties: { times: [0, 3600] } }] }))
  const gdansk = stop(1, 'Gdańsk', GDANSK)
  const warsaw = stop(2, 'Warszawa', { lat: 52.2297, lon: 21.0122 })

  it('asks the route service to keep away from tolls and builds the leg again when the option changes', async () => {
    const urls: string[] = []
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      urls.push(String(url))
      return line([18.65, 54.35], [21.01, 52.23])
    })
    await get().setJourney({ stops: [gdansk, warsaw], legs: [{ mode: 'car' }] }, 'add')
    const first = selectRouteParts(get())[0].sourceKey
    await get().setJourney({ stops: [gdansk, warsaw], legs: [{ mode: 'car', options: ['avoid_toll'] }] }, 'options')
    fetch.mockRestore()
    expect(urls[0]).not.toContain('avoid_toll')
    expect(urls[1]).toContain('profile:avoid_toll=1')
    expect(selectRouteParts(get())[0].sourceKey).not.toBe(first)
    expect(journeyOf(get().routeSource!.parts, null).legs).toEqual([{ mode: 'car', options: ['avoid_toll'] }])
  })

  it('drives from the nearest main streets when a stop lies in a car-free pocket at either end', async () => {
    const urls: string[] = []
    const road = (lon: number, lat: number) => new Response(JSON.stringify({ features: [{ geometry: { coordinates: [lon, lat] }, properties: { name: 'droga' } }] }))
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url)
      urls.push(u)
      if (u.includes('osm_tag=highway')) return u.includes('lat=54') ? road(18.66, 54.36) : road(21.02, 52.24)
      // Arriving in the old town, as Kraków's point is when the trip is reversed.
      if (u.includes('lonlats=18.500000')) return new Response('target island detected for section 0', { status: 400 })
      return line([18.66, 54.36], [21.02, 52.24])
    })
    // Places of their own: the route service's answers are kept for the session.
    const town = stop(1, 'Sopot', { lat: 54.1, lon: 18.5 })
    const city = stop(2, 'Radom', { lat: 51.4, lon: 21.15 })
    await get().setJourney({ stops: [town, city], legs: [{ mode: 'car' }] }, 'add')
    fetch.mockRestore()
    expect(get().travelError).toBe('')
    expect(selectRouteParts(get())[0].plan).toMatchObject({ mode: 'car' })
    expect(selectRouteParts(get())[0].plan?.line).toBeUndefined()
    expect(urls.filter((u) => u.includes('brouter'))).toHaveLength(2)
  })

  it('keeps every stop added in quick succession, and the names that come late', async () => {
    let nameFirst = (_name: string) => {}
    addAt({ ...GDANSK, name: '1', via: false }, null, new Promise((resolve) => (nameFirst = resolve)))
    get().setNextMode('plane')
    addAt({ lat: 52, lon: 21, name: '2', via: false }, null, Promise.resolve('Warszawa'))
    addAt({ ...ISTANBUL, name: '3', via: false }, null, Promise.resolve('Stambuł'))
    nameFirst('Gdańsk')
    await vi.waitFor(() => expect(get().travelBusy).toBe(false))
    expect(selectRouteParts(get()).map((p) => p.name)).toEqual(['Gdańsk → Warszawa', 'Warszawa → Stambuł'])
    expect(get().waypoints.map((w) => w.text)).toEqual(['Gdańsk', 'Warszawa', 'Stambuł'])
  })

  it('goes on routing a leg while further stops are added, asking for it once', async () => {
    const urls: string[] = []
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      urls.push(String(url))
      return new Promise((resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('signal is aborted without reason', 'AbortError')))
        setTimeout(() => resolve(line([18.1, 54.1], [21.1, 52.1])), 50)
      })
    })
    const from = stop(1, 'Tczew', { lat: 54.1, lon: 18.1 })
    const to = stop(2, 'Płock', { lat: 52.1, lon: 21.1 })
    const next = stop(3, 'Łódź', { lat: 51.1, lon: 19.1 })
    const first = get().setJourney({ stops: [from, to], legs: [{ mode: 'car' }] }, 'add')
    await Promise.resolve()
    await Promise.all([first, get().setJourney({ stops: [from, to, next], legs: [{ mode: 'car' }, { mode: 'car' }] }, 'add')])
    fetch.mockRestore()
    expect(get().travelError).toBe('')
    expect(selectRouteParts(get()).map((p) => p.plan?.line)).toEqual([undefined, undefined])
    expect(urls).toHaveLength(2)
  })

  it('asks again for a leg whose first asker gave up', async () => {
    const route = cached((_request, signal) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      setTimeout(() => resolve([]), 50)
    }))
    const request = { stops: [gdansk, warsaw], profile: 'car' as const, options: [] }
    const gone = new AbortController()
    const dropped = route(request, gone.signal)
    gone.abort()
    const kept = route(request, new AbortController().signal)
    await expect(dropped).rejects.toThrow('aborted')
    await expect(kept).resolves.toEqual([])
  })

  it('goes by rail between the stations nearest the stops, at the train\'s own pace', async () => {
    const urls: string[] = []
    const station = (lon: number, lat: number, name: string) =>
      new Response(JSON.stringify({ features: [{ geometry: { coordinates: [lon, lat] }, properties: { name } }] }))
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const u = String(url)
      urls.push(u)
      if (u.includes('railway:station')) return u.includes('lat=54') ? station(18.6442, 54.3564, 'Gdańsk Główny') : station(21.0034, 52.2288, 'Warszawa Centralna')
      return line([18.6442, 54.3564], [21.0034, 52.2288])
    })
    await get().setJourney({ stops: [gdansk, warsaw], legs: [{ mode: 'train' }] }, 'add')
    fetch.mockRestore()
    expect(urls.find((u) => u.includes('brouter'))).toContain('lonlats=18.644200,54.356400|21.003400,52.228800&profile=rail')
    const part = selectRouteParts(get())[0]
    expect(part.plan?.mode).toBe('train')
    expect(part.vehicle).toBe('train')
    // Not the rail profile's hour for 160 km: the train's 95 km/h.
    const points = get().trackCache[part.sourceKey]
    const hours = ((points[1].time ?? 0) - (points[0].time ?? 0)) / 3_600_000
    expect(hours).toBeCloseTo(cumulativeDistanceKm(points)[1] / 95, 2)
  })
})

describe('moveSections', () => {
  const pts = (n: number, lon0: number) => Array.from({ length: n }, (_, i) => ({ lat: 50, lon: lon0 + i * 0.001, ele: 0 }))
  const part = (id: number, sourceKey: string, startIdx: number, endIdx: number) => ({ id, sourceKey, startIdx, endIdx }) as unknown as JoinedTrack['parts'][number]
  const section = (id: number, startIdx: number, endIdx: number) => ({ id, startIdx, endIdx }) as TrackSection
  const cache = { a: pts(10, 0), b: pts(10, 1), c: pts(30, 0) } as unknown as Record<string, GpxPoint[]>
  // Part 1 rebuilt from 10 to 30 points; part 2 untouched, now 20 points later.
  const before = { track: { points: [] }, parts: [part(1, 'a', 0, 9), part(2, 'b', 10, 19)] } as unknown as JoinedTrack
  const after = { track: { points: [] }, parts: [part(1, 'c', 0, 29), part(2, 'b', 30, 39)] } as unknown as JoinedTrack

  it('moves a section on an untouched part with it', () => {
    expect(moveSections([section(1, 12, 15)], before, after, cache)).toEqual([section(1, 32, 35)])
  })

  it('keeps the share of the distance on a rebuilt part', () => {
    const [moved] = moveSections([section(1, 0, 9)], before, after, cache)
    expect(moved.startIdx).toBe(0)
    expect(moved.endIdx).toBe(29)
  })

  it('drops a section across two parts or on a removed one', () => {
    expect(moveSections([section(1, 8, 12)], before, after, cache)).toEqual([])
    expect(moveSections([section(1, 12, 15)], before, { ...after, parts: [part(1, 'c', 0, 29)] } as JoinedTrack, cache)).toEqual([])
    expect(moveSections([section(1, 12, 15)], before, null, cache)).toEqual([])
  })
})
