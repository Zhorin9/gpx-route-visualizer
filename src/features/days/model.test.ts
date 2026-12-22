import { describe, expect, it } from 'vitest'
import { makeWaypoint } from '../../store/defaults'
import { recordedDays } from '../../store/derived'
import { splitIntoDays } from '../../utils/gpx'
import { seriesRoute } from '../../utils/series'
import type { DaysPoster, GpxPoint, Photo, RoutePart } from '../../types'
import { addDays, dateLine, dateSpan, daysBetween, isIsoDate, yearSpan } from './dates'
import { autoFirstDate, dayRows, dayTotals, pageRows, showsPlaces, tripTotals, withDayEdit, withExtraDay, withPhotoDays, withoutDay, type TripSource } from './model'

const N = 11
// About 11 km north, up 100 m at each of ten points; a day starts at 8:00 local time.
const leg = (date: [number, number, number] | null, lat = 49, over: Partial<GpxPoint> = {}): GpxPoint[] =>
  Array.from({ length: N }, (_, i) => ({ lat: lat + i * 0.01, lon: 22, ele: 500 + i * 100, time: date ? new Date(date[0], date[1] - 1, date[2], 8, i * 10).getTime() : null, ...over }))

function files(...legs: GpxPoint[][]): Pick<TripSource, 'route' | 'parts' | 'trackDays'> {
  const points = legs.flat()
  let at = 0
  const parts = legs.map((l, i): RoutePart => {
    const part = { id: i + 1, name: `plik ${i + 1}`, color: '', dashed: false, visible: true, sourceKey: `k${i}`, startIdx: at, endIdx: at + l.length - 1 }
    at += l.length
    return part
  })
  return { route: seriesRoute(points, parts.slice(1).map((p) => p.startIdx)), parts, trackDays: splitIntoDays(points) }
}

const source = (over: Partial<TripSource> = {}): TripSource => ({ route: null, parts: [], trackDays: [], waypoints: [], photos: [], clocks: {}, title: 'Bieszczady', ...over })
const photo = (id: number, time?: number, geo = {}): Photo => ({ id, name: `${id}.jpg`, thumb: 'data:', image: {} as HTMLCanvasElement, geo: { time, ...geo } })
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).getTime()

const trip = () => source(files(leg([2026, 6, 12]), leg([2026, 6, 13], 50), leg([2026, 6, 14], 51)))
const dates = (s: TripSource, p?: DaysPoster) => dayRows(s, p).map((r) => r.date)

describe('days from the route', () => {
  it('takes one day from each file', () => {
    const rows = dayRows(trip())
    expect(rows.map((r) => [r.key, r.date, r.name, r.n])).toEqual([
      ['p1', '2026-06-12', 'plik 1', 1],
      ['p2', '2026-06-13', 'plik 2', 2],
      ['p3', '2026-06-14', 'plik 3', 3],
    ])
    expect(rows[0].km).toBeCloseTo(11.1, 1)
    expect(rows[0].gain).toBe(1000)
    expect(rows[0].picture).toBe('route')
    expect(dayTotals(rows)).toMatchObject({ days: 3, gain: 3000 })
  })

  it('splits a single file by date, keyed by the date', () => {
    const rows = dayRows(source(files([...leg([2026, 6, 12]), ...leg([2026, 6, 13], 49.1)])))
    expect(rows.map((r) => r.key)).toEqual(['d2026-06-12', 'd2026-06-13'])
  })

  it('takes no notice of a point with a wrong clock', () => {
    const [first, second] = [leg([2026, 6, 12]), leg([2026, 6, 13], 49.1)]
    first[5] = { ...first[5], time: at(1970, 1, 1) }
    second[4] = { ...second[4], time: at(2026, 6, 12) }
    const rows = dayRows(source(files([...first, ...second])))
    expect(rows.map((r) => r.key)).toEqual(['d2026-06-12', 'd2026-06-13'])
    expect(rows[0].km).toBeCloseTo(11.1, 1)
  })

  it('keeps apart two long stretches of one date', () => {
    const rows = dayRows(source(files([...leg([2026, 6, 12]), ...leg([2026, 6, 13], 49.1), ...leg([2026, 6, 12], 49.2)])))
    expect(rows.map((r) => r.key).sort()).toEqual(['d2026-06-12', 'd2026-06-12#2', 'd2026-06-13'])
  })

  it('manages without dates, heights or photos', () => {
    const rows = dayRows(source(files(leg(null, 49, { ele: 0 }), leg(null, 50, { ele: 0 }))))
    expect(rows.map((r) => [r.date, r.gain, r.profile, r.n])).toEqual([
      [null, null, null, 1],
      [null, null, null, 2],
    ])
    expect(dayTotals(rows).gain).toBeNull()
  })

  it('names the ends by the nearest places', () => {
    const waypoints = [{ ...makeWaypoint(1, 0), text: 'Wetlina' }, { ...makeWaypoint(2, 10), text: 'Cisna' }, { ...makeWaypoint(3, 5), text: 'Szczyt' }]
    const rows = dayRows({ ...trip(), waypoints })
    expect([rows[0].from, rows[0].to, rows[1].from]).toEqual(['Wetlina', 'Cisna', ''])
  })

  it('gives a one-day trip its places as rows, and the day itself on the board', () => {
    const waypoints = [{ ...makeWaypoint(1, 6), text: 'Szczyt' }, { ...makeWaypoint(2, 0), text: 'Start' }]
    const one = source({ ...files(leg([2026, 6, 12])), waypoints })
    expect(showsPlaces(one)).toBe(true)
    expect(dayRows(one).map((r) => r.name)).toEqual(['Start', 'Szczyt'])
    expect(tripTotals(one)).toMatchObject({ days: 1, gain: 1000 })
    expect(dayRows(one, { layout: 'board' }).map((r) => r.key)).toEqual(['p1'])
  })
})

describe('photos of a day', () => {
  it('takes the first one by its date and ignores a moved trip', () => {
    const s = { ...trip(), photos: [photo(1, at(2026, 6, 13, 15)), photo(2, at(2026, 6, 13, 9)), photo(3)] }
    expect(dayRows(s).map((r) => r.picture)).toEqual(['route', 2, 'route'])
    expect(dayRows(s, { firstDate: '2026-07-01' }).map((r) => r.picture)).toEqual(['route', 2, 'route'])
  })

  it('places a photo without a time by its GPS', () => {
    expect(dayRows({ ...trip(), photos: [photo(1, undefined, { lat: 51.05, lon: 22 })] })[2].picture).toBe(1)
  })

  it('gives a day without times the photos taken along it, and their date', () => {
    const untimed = source(files(leg(null), leg(null, 50), leg([2026, 6, 14], 51)))
    const photos = [photo(1, at(2026, 6, 12, 15), { lat: 49.05, lon: 22 }), photo(2, at(2026, 6, 12, 9), { lat: 49.02, lon: 22 }), photo(3, at(2026, 1, 3), { lat: 49, lon: 22 }), photo(4, at(2026, 6, 14), { lat: 50.05, lon: 22 }), photo(5, at(2026, 6, 13))]
    const rows = dayRows({ ...untimed, photos })
    expect(rows.map((r) => [r.key, r.date, r.auto.dateFrom, r.photos])).toEqual([
      ['p1', '2026-06-12', 'photos', [2, 1]],
      ['p2', '2026-06-13', null, [5]],
      ['p3', '2026-06-14', 'gpx', [4]],
    ])
  })

  it('counts the days without a date from the one a photo dated', () => {
    const untimed = source(files(leg(null), leg(null, 50), leg(null, 51)))
    const poster = { firstDate: '2026-06-11' }
    expect(dates(untimed, poster)).toEqual(['2026-06-11', '2026-06-12', '2026-06-13'])
    const dated = { ...untimed, photos: [photo(1, at(2026, 6, 12), { lat: 50.05, lon: 22 })] }
    expect(dates(dated, poster)).toEqual(['2026-06-11', '2026-06-12', '2026-06-13'])
    expect(dates(dated, { firstDate: '2026-07-01' })).toEqual(['2026-07-01', '2026-07-02', '2026-07-03'])
  })

  it('keeps the files in order when the dates leave too little room', () => {
    const rows = dayRows(source(files(leg([2026, 6, 12]), leg(null, 50), leg(null, 51), leg([2026, 6, 13], 52))))
    expect(rows.map((r) => [r.key, r.date])).toEqual([['p1', '2026-06-12'], ['p2', '2026-06-13'], ['p3', '2026-06-13'], ['p4', '2026-06-13']])
    const wide = source(files(leg([2026, 6, 12]), leg(null, 50), leg(null, 51), leg([2026, 6, 20], 52)))
    expect(dates(wide)).toEqual(['2026-06-12', '2026-06-13', '2026-06-19', '2026-06-20'])
  })

  it('leaves a planned leg past midnight as one day', () => {
    const planned = files([...leg([2026, 6, 12]), ...leg([2026, 6, 13], 49.1)])
    const stops = ['Wetlina', 'Solina'].map((name, id) => ({ id, name }))
    planned.parts = [{ ...planned.parts[0], estimatedTime: true, plan: { stops } as never }]
    const rows = dayRows(source(planned), { layout: 'board' })
    expect(rows.map((r) => [r.key, r.date, r.from, r.to])).toEqual([['p1', null, 'Wetlina', 'Solina']])
    expect(recordedDays(planned.parts, planned.trackDays)).toEqual([])
  })

  it('tells two rides on one date apart by the hour', () => {
    const later = leg([2026, 6, 12], 50).map((p) => ({ ...p, time: p.time! + 6 * 3_600_000 }))
    const rows = dayRows({ ...source(files(leg([2026, 6, 12]), later)), photos: [photo(1, at(2026, 6, 12, 15))] })
    expect(rows.map((r) => r.picture)).toEqual(['route', 1])
  })

  it('falls back when the chosen photo is gone', () => {
    expect(dayRows(trip(), { edits: { p1: { picture: 99 } } })[0].picture).toBe('route')
  })
})

describe('edits', () => {
  it('stay with their day when files come and go', () => {
    const edits = { p2: { name: 'Deszcz i pierogi', km: 9 } }
    const name = (s: TripSource) => dayRows(s, { edits }).find((r) => r.key === 'p2')?.name
    const four = source(files(leg([2026, 6, 12]), leg([2026, 6, 13], 50), leg([2026, 6, 14], 51), leg([2026, 6, 11], 52)))
    expect(name(trip())).toBe('Deszcz i pierogi')
    expect(name(four)).toBe('Deszcz i pierogi')
    expect(dayRows(four, { edits }).map((r) => r.key)).toEqual(['p4', 'p1', 'p2', 'p3'])
  })

  it('come back to the automatic value, and an empty figure is hidden', () => {
    let p = withDayEdit({}, 'p1', { km: null, name: 'x' })
    expect(dayRows(trip(), p)[0]).toMatchObject({ km: null, name: 'x' })
    p = withDayEdit(withDayEdit(p, 'p1', { km: undefined }), 'p1', { name: undefined })
    expect(p.edits).toEqual({})
  })

  it('leaves a hidden day out of the count, the order and the totals', () => {
    const rows = dayRows(trip(), { edits: { p2: { hidden: true } } })
    expect(rows.map((r) => r.n)).toEqual([1, 0, 2])
    expect(dayTotals(rows).days).toBe(2)
  })
})

describe('dates', () => {
  it('move with the first day, except one typed in', () => {
    const edits = { p2: { date: '2026-06-20' } }
    expect(dates(trip(), { firstDate: '2026-06-30', edits })).toEqual(['2026-06-20', '2026-06-30', '2026-07-02'])
    expect(autoFirstDate(trip())).toBe('2026-06-12')
  })

  it('cross a month, a year and the clock change', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26')
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2)
    expect(dates(source(files(leg([2026, 3, 28]), leg([2026, 3, 30], 50))), { firstDate: '2026-12-30' })).toEqual(['2026-12-30', '2027-01-01'])
  })

  it('count up from the first day when the route has none', () => {
    expect(dates(source(files(leg(null), leg(null, 50))), { firstDate: '2026-08-02' })).toEqual(['2026-08-02', '2026-08-03'])
  })

  it('read as on the slide', () => {
    expect([dateLine('2026-06-12', 1), dateLine('2026-06-12', 1, 'weekday'), dateLine('2026-06-12', 1, 'number'), dateLine(null, 2)]).toEqual(['12 CZE', 'PT 12', 'DZIEŃ 1', 'DZIEŃ 2'])
    expect(dateSpan(['2026-06-16', '2026-06-12'])).toBe('12–16 czerwca')
    expect(yearSpan(['2026-12-31', '2027-01-01'])).toBe('2026/27')
    expect([isIsoDate('0002-01-01'), isIsoDate(''), isIsoDate('2026-02-01')]).toEqual([false, false, true])
  })
})

describe('days without a route', () => {
  it('get the next date, also in a moved trip', () => {
    const added = withExtraDay({ firstDate: '2026-07-01' }, trip())
    expect(dates(trip(), added.poster)[3]).toBe('2026-07-04')
    expect(dates(trip(), { ...added.poster, firstDate: undefined })[3]).toBe('2026-06-15')
  })

  it('make the whole slide without a GPX', () => {
    let { poster } = withExtraDay({}, source())
    poster = withDayEdit(poster, 'x1', { date: '2026-08-02', name: 'Prom', km: 12 })
    const second = withExtraDay(poster, source())
    expect(dates(source(), second.poster)).toEqual(['2026-08-02', '2026-08-03'])
    expect(dayTotals(dayRows(source(), second.poster))).toEqual({ days: 2, km: 12, gain: null })
    expect(dayRows(source(), withoutDay(second.poster, 'x1'))).toHaveLength(1)
  })

  it('come from the dates of the photos, once', () => {
    const s = source({ photos: [photo(1, at(2026, 8, 3)), photo(2, at(2026, 8, 2)), photo(3, at(2026, 8, 2, 8))] })
    const poster = withPhotoDays({}, s)
    expect(dayRows(s, poster).map((r) => [r.date, r.picture, r.auto.dateFrom])).toEqual([
      ['2026-08-02', 3, 'photos'],
      ['2026-08-03', 1, 'photos'],
    ])
    expect(withPhotoDays(poster, s)).toBe(poster)
  })

  it('fill seven rows a slide', () => {
    let p: DaysPoster = {}
    for (let i = 0; i < 12; i++) p = withExtraDay(p, source()).poster
    const rows = dayRows(source(), p)
    expect([pageRows(rows).length, pageRows(rows, 1).length]).toEqual([7, 5])
  })
})
