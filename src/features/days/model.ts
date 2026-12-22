import i18n from '../../i18n'
import { flatSpans, recordedDays } from '../../store/derived'
import { groundGain, kmBetween, mercatorX, mercatorY } from '../../utils/gpx'
import { memoOne } from '../../utils/memo'
import type { DocumentState } from '../../store/types'
import type { IconId } from '../../components/place/icons'
import { nearestTimeIndex, photoTime, trackTimeAt, type CameraClocks } from '../../utils/photoClock'
import { isDaysSlide, photoPlace, type SeriesRoute } from '../../utils/series'
import type { DayEdit, DaysPoster, ExtraDay, GpxPoint, Photo, RoutePart, Slide, TrackDay, Waypoint } from '../../types'
import { addDays, daysBetween, localIso } from './dates'

export const DAYS_PER_SLIDE = 7

export interface TripSource {
  route: SeriesRoute | null
  parts: RoutePart[]
  // The one file's calendar days; empty when it has one day or no times.
  trackDays: TrackDay[]
  waypoints: Waypoint[]
  photos: Photo[]
  clocks: CameraClocks
  title: string
}

export interface RouteShape {
  // x, y pairs from 0 to `w` and `h`; the longer side is 1.
  xy: number[]
  w: number
  h: number
}

// A day as the route tells it, before the user's edits.
interface RouteDay {
  key: string
  startIdx: number
  endIdx: number
  date: string | null
  // null: counted from the nearest day with a date.
  dateFrom: 'gpx' | 'photos' | null
  // Epoch ms of its start: two days on one date go in the order they were walked.
  start: number | null
  name: string
  stops: [string, string] | null
  km: number
  gain: number | null
  top: number | null
  // Metres over the day's lowest point, evenly along its distance.
  profile: number[] | null
  shape: RouteShape
}

export interface AutoDay {
  date: string | null
  dateFrom: 'gpx' | 'photos' | null
  name: string
  from: string
  to: string
  km: number | null
  gain: number | null
  picture: number | 'route' | null
}

export interface DayRow {
  key: string
  kind: 'day' | 'extra' | 'place'
  // 1-based among the days shown; 0 for a hidden one.
  n: number
  hidden: boolean
  date: string | null
  name: string
  from: string
  to: string
  km: number | null
  gain: number | null
  picture: number | 'route' | null
  auto: AutoDay
  edit: DayEdit
  // This day's own photos, in the order they were taken.
  photos: number[]
  top: number | null
  // A lake, a river or the like is marked on its route.
  water: boolean
  profile: number[] | null
  shape: RouteShape | null
  // Epoch ms at a place.
  time: number | null
  ele: number | null
}

const PROFILE_SAMPLES = 72
const SHAPE_POINTS = 140

function indexAtKm(cum: Float64Array, km: number, from: number, to: number): number {
  let lo = from
  let hi = to
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (cum[mid] < km) lo = mid + 1
    else hi = mid
  }
  return lo
}

const hasHeights = (points: GpxPoint[], from: number, to: number) => {
  for (let i = from; i <= to; i++) if (points[i].ele !== 0 && !points[i].noEle && Number.isFinite(points[i].ele)) return true
  return false
}

function profileOf(route: SeriesRoute, from: number, to: number): number[] {
  const a = route.cumKm[from]
  const span = route.cumKm[to] - a
  const heights = Array.from({ length: PROFILE_SAMPLES }, (_, i) => route.ele[indexAtKm(route.cumKm, a + (span * i) / (PROFILE_SAMPLES - 1), from, to)])
  const low = Math.min(...heights)
  return heights.map((v) => v - low)
}

function shapeOf(points: GpxPoint[], from: number, to: number): RouteShape {
  const step = Math.max(1, (to - from) / (SHAPE_POINTS - 1))
  const flat: [number, number][] = []
  for (let i = from; i < to; i += step) flat.push([mercatorX(points[Math.floor(i)].lon), mercatorY(points[Math.floor(i)].lat)])
  flat.push([mercatorX(points[to].lon), mercatorY(points[to].lat)])
  const xs = flat.map((p) => p[0])
  const ys = flat.map((p) => p[1])
  const x0 = Math.min(...xs)
  const y0 = Math.min(...ys)
  const w = Math.max(...xs) - x0
  const h = Math.max(...ys) - y0
  const side = Math.max(w, h) || 1
  return { xy: flat.flatMap(([x, y]) => [(x - x0) / side, (y - y0) / side]), w: w / side, h: h / side }
}

export const partKey = (id: number) => `p${id}`
const placeKey = (id: number) => `w${id}`

const routeDays = memoOne((route: SeriesRoute | null, parts: RoutePart[], trackDays: TrackDay[]): RouteDay[] => {
  if (!route || !parts.length) return []
  const { points, cumKm } = route
  const flat = flatSpans(parts)
  const day = (key: string, startIdx: number, endIdx: number, name: string, part: RoutePart): RouteDay => {
    let start: number | null = null
    if (!part.estimatedTime) for (let i = startIdx; i <= endIdx && start == null; i++) start = points[i].time
    const heights = part.groundElevation !== false && hasHeights(points, startIdx, endIdx)
    let top: number | null = null
    if (heights) for (let i = startIdx; i <= endIdx; i++) if (Number.isFinite(points[i].ele)) top = Math.max(top ?? -Infinity, points[i].ele)
    const whole = startIdx === part.startIdx && endIdx === part.endIdx
    const named = (whole && part.plan?.stops.filter((s) => !s.via && s.name)) || []
    return {
      key,
      startIdx,
      endIdx,
      date: start == null ? null : localIso(start),
      dateFrom: 'gpx',
      start,
      name,
      stops: named.length > 1 ? [named[0].name, named[named.length - 1].name] : null,
      km: cumKm[endIdx] - cumKm[startIdx],
      gain: heights ? Math.round(groundGain(points, startIdx, endIdx, flat)) : null,
      top,
      profile: heights ? profileOf(route, startIdx, endIdx) : null,
      shape: shapeOf(points, startIdx, endIdx),
    }
  }
  if (parts.length === 1 && recordedDays(parts, trackDays).length > 1) {
    const seen = new Map<string, number>()
    return trackDays.map((d) => {
      const key = `d${localIso(d.date.getTime())}`
      const n = (seen.get(key) ?? 0) + 1
      seen.set(key, n)
      return day(n > 1 ? `${key}#${n}` : key, d.startIdx, d.endIdx, '', parts[0])
    })
  }
  return parts.map((p) => day(partKey(p.id), p.startIdx, p.endIdx, p.name.trim(), p))
})

const WATER_ICONS: IconId[] = ['lake', 'river', 'waves', 'waterfall', 'dam', 'beach', 'ferry']

const isNamed = (w: Waypoint) => w.text.trim() !== '' && w.text !== i18n.t('newContent.place')

// A place this near to where a day starts or ends (km, or a share of the day) names it.
const END_KM = 1.5
const END_SHARE = 0.08

function nameNear(at: GpxPoint, points: GpxPoint[], places: Waypoint[], km: number): string {
  const reach = Math.max(END_KM, km * END_SHARE)
  let best = ''
  let bestKm = reach
  for (const place of places) {
    const p = points[Math.round(place.trackPos)]
    const away = p ? kmBetween(p, at) : Infinity
    if (away <= bestKm) [best, bestKm] = [place.text.trim(), away]
  }
  return best
}

// Days without a date count from the nearest one that has it, but never past the next one's.
function filledDates(days: RouteDay[]): RouteDay[] {
  if (!days.some((d) => d.date)) return days
  return days.map((d, i) => {
    if (d.date) return d
    let a = i - 1
    while (a >= 0 && !days[a].date) a--
    let b = i + 1
    while (b < days.length && !days[b].date) b++
    const before = days[a]?.date
    const after = days[b]?.date
    const up = before && addDays(before, i - a)
    const down = after && addDays(after, i - b)
    if (!up || !down) return { ...d, date: (up || down)!, dateFrom: null }
    // Files loaded out of order: there is no range to keep to.
    if (before! > after!) return { ...d, date: i - a <= b - i ? up : down, dateFrom: null }
    return { ...d, date: b - i < i - a && down > up ? down : up < after! ? up : after!, dateFrom: null }
  })
}

// The day each photo was taken on: by its date, then along the route when one date has several days or the photo has no time.
// A day without times in its file takes the date most of the photos taken along it have.
function tripDays(source: TripSource, extra: ExtraDay[]): { days: RouteDay[]; byDay: Map<string, number[]> } {
  const { route, photos, clocks } = source
  const taken = new Map<string, { id: number; time: number }[]>()
  let days = routeDays(route, source.parts, source.trackDays)
  if (route && days.some((d) => !d.date)) {
    const known = new Set([...days.map((d) => d.date), ...extra.map((e) => e.date)])
    const votes = new Map<string, Map<string, number>>()
    for (const photo of photos) {
      const time = photoTime(photo.geo, clocks)
      if (time === undefined || known.has(localIso(time))) continue
      const place = photoPlace(route.points, photo.geo, clocks)
      const day = place?.source === 'gps' ? days.find((d) => place.index >= d.startIdx && place.index <= d.endIdx) : undefined
      if (!day || day.date) continue
      const dates = votes.get(day.key) ?? new Map<string, number>()
      votes.set(day.key, dates.set(localIso(time), (dates.get(localIso(time)) ?? 0) + 1))
    }
    days = days.map((d) => {
      const dates = [...(votes.get(d.key) ?? [])].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
      return dates.length ? { ...d, date: dates[0][0], dateFrom: 'photos' } : d
    })
    days = filledDates(days)
  }
  for (const photo of photos) {
    const time = photoTime(photo.geo, clocks)
    const iso = time === undefined ? null : localIso(time)
    const sameDate = days.filter((d) => d.date && d.date === iso)
    const inside = (index: number | null | undefined) => (index == null ? undefined : days.find((d) => index >= d.startIdx && index <= d.endIdx))
    let day = sameDate[0]
    if (sameDate.length > 1 && route) {
      const near = inside((sameDate.some((d) => d.dateFrom === 'photos') ? photoPlace(route.points, photo.geo, clocks)?.index : null) ?? nearestTimeIndex(route.points, time!, Infinity))
      if (near && sameDate.includes(near)) day = near
    } else if (!day && time === undefined && route) day = inside(photoPlace(route.points, photo.geo, clocks)?.index) as RouteDay
    const key = day?.key ?? (iso && !days.some((d) => d.date === iso) ? `date:${iso}` : null)
    if (key) taken.set(key, [...(taken.get(key) ?? []), { id: photo.id, time: time ?? Infinity }])
  }
  return { days, byDay: new Map([...taken].map(([key, list]) => [key, list.sort((a, b) => a.time - b.time || a.id - b.id).map((p) => p.id)])) }
}

// A one-day trip has no days to list, so its places stand in for them.
export function showsPlaces(source: TripSource, poster: DaysPoster = {}): boolean {
  return (poster.layout ?? 'bars') === 'bars' && routeDays(source.route, source.parts, source.trackDays).length === 1 && !poster.extra?.length
}

function placeRows(source: TripSource, poster: DaysPoster): DayRow[] {
  const { route, waypoints } = source
  if (!route) return []
  let n = 0
  return [...waypoints]
    .filter((w) => isNamed(w) || w.photoId != null)
    .sort((a, b) => a.trackPos - b.trackPos)
    .map((w): DayRow => {
      const edit = poster.edits?.[placeKey(w.id)] ?? {}
      const i = Math.min(route.points.length - 1, Math.round(w.trackPos))
      const known = w.photoId != null && source.photos.some((p) => p.id === w.photoId)
      const auto: AutoDay = { date: null, dateFrom: null, name: isNamed(w) ? w.text.trim() : '', from: '', to: '', km: route.cumKm[i], gain: null, picture: known ? w.photoId! : null }
      return {
        key: placeKey(w.id),
        kind: 'place',
        n: edit.hidden ? 0 : ++n,
        hidden: !!edit.hidden,
        date: null,
        name: edit.name ?? auto.name,
        from: '',
        to: '',
        km: edit.km === undefined ? auto.km : edit.km,
        gain: null,
        picture: pictureOf(edit, auto, source.photos, null),
        auto,
        edit,
        photos: known ? [w.photoId!] : [],
        top: null,
        water: false,
        profile: null,
        shape: null,
        time: source.parts[0]?.estimatedTime ? null : trackTimeAt(route.points, w.trackPos),
        ele: route.hasElevation ? route.points[i].ele : null,
      }
    })
}

function pictureOf(edit: DayEdit, auto: AutoDay, photos: Photo[], shape: RouteShape | null): DayRow['picture'] {
  if (edit.picture === 'route') return shape ? 'route' : null
  if (edit.picture !== undefined && photos.some((p) => p.id === edit.picture)) return edit.picture
  return auto.picture
}

const smallest = (dates: (string | null | undefined)[]) => dates.reduce<string | null>((min, d) => (d && (!min || d < min) ? d : min), null)

// The first day by the route or by the dates given to added days, before the trip is moved.
export function autoFirstDate(source: TripSource, poster: DaysPoster = {}): string | null {
  return smallest([...tripDays(source, poster.extra ?? []).days.map((d) => d.date), ...(poster.extra ?? []).map((e) => e.date)])
}

// The route's days with the user's edits over them, in the order they are shown; hidden ones stay in the list.
export function dayRows(source: TripSource, poster: DaysPoster = {}): DayRow[] {
  if (showsPlaces(source, poster)) return placeRows(source, poster)
  const { route, waypoints, photos } = source
  const extra = poster.extra ?? []
  const { days, byDay } = tripDays(source, extra)
  const places = waypoints.filter(isNamed)
  const first = autoFirstDate(source, poster)
  const shift = poster.firstDate && first ? daysBetween(first, poster.firstDate) : 0
  // With no date anywhere the first day's date sets them all, one after another.
  const dated = (own: string | null | undefined, i: number) => (own ? addDays(own, shift) : !first && poster.firstDate ? addDays(poster.firstDate, i) : null)
  // On one date a day without a time goes right behind the file before it.
  const clockAt = (i: number): number => days[i].start ?? (i > 0 && days[i - 1].date === days[i].date ? clockAt(i - 1) : -Infinity)
  const at = (value: DayRow['picture'], shape: RouteShape | null) => value ?? (shape ? ('route' as const) : null)

  const rows = [
    ...days.map((d, i) => {
      const edit = poster.edits?.[d.key] ?? {}
      const from = d.stops?.[0] ?? (route ? nameNear(route.points[d.startIdx], route.points, places, d.km) : '')
      const to = d.stops?.[1] ?? (route ? nameNear(route.points[d.endIdx], route.points, places, d.km) : '')
      const own = byDay.get(d.key) ?? []
      const auto: AutoDay = {
        date: dated(d.date, i),
        dateFrom: d.date ? d.dateFrom : null,
        name: d.name || [...new Set([from, to].filter(Boolean))].join(' – '),
        from,
        to,
        km: d.km,
        gain: d.gain,
        picture: at(own[0], d.shape),
      }
      return { key: d.key, kind: 'day' as const, edit, auto, photos: own, top: d.top, water: waypoints.some((w) => w.icon && WATER_ICONS.includes(w.icon) && w.trackPos >= d.startIdx && w.trackPos <= d.endIdx), profile: d.profile, shape: d.shape, clock: clockAt(i) }
    }),
    ...extra.map((e, i) => {
      const edit = poster.edits?.[e.key] ?? {}
      const real = edit.date ? addDays(edit.date, -shift) : e.date
      const own = (real && byDay.get(`date:${real}`)) || []
      const auto: AutoDay = { date: dated(e.date, days.length + i), dateFrom: e.date && own.length ? 'photos' : null, name: '', from: '', to: '', km: null, gain: null, picture: own[0] ?? null }
      return { key: e.key, kind: 'extra' as const, edit, auto, photos: own, top: null, water: false, profile: null, shape: null, clock: null }
    }),
  ].map(({ clock, ...r }) => ({
    clock,
    row: {
      ...r,
      n: 0,
      hidden: !!r.edit.hidden,
      date: r.edit.date ?? r.auto.date,
      name: r.edit.name ?? r.auto.name,
      from: r.edit.from ?? r.auto.from,
      to: r.edit.to ?? r.auto.to,
      km: r.edit.km === undefined ? r.auto.km : r.edit.km,
      gain: r.edit.gain === undefined ? r.auto.gain : r.edit.gain,
      picture: pictureOf(r.edit, r.auto, photos, r.shape),
      time: null,
      ele: null,
    } satisfies DayRow as DayRow,
  }))

  // A day without a date stays behind the one it was added after.
  let last = ''
  const order = rows.map(({ row, clock }, i) => ({ row, i, date: (last = row.date ?? last), clock: clock ?? Infinity }))
  order.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.clock === b.clock ? a.i - b.i : a.clock - b.clock))
  let n = 0
  return order.map(({ row }) => ({ ...row, n: row.hidden ? 0 : ++n }))
}

export const shownRows = (rows: DayRow[]) => rows.filter((r) => !r.hidden)

export const pageRows = (rows: DayRow[], page = 0) => shownRows(rows).slice(page * DAYS_PER_SLIDE, (page + 1) * DAYS_PER_SLIDE)

export const isBlank = (slide: Slide, source: TripSource): boolean => isDaysSlide(slide) && !pageRows(dayRows(source, slide.days), slide.days?.page).length

export interface DayTotals {
  days: number
  km: number | null
  gain: number | null
}

// Of the whole trip as shown, on every slide it takes; null when no day has the figure.
export function dayTotals(rows: DayRow[]): DayTotals {
  const shown = shownRows(rows).filter((r) => r.kind !== 'place')
  const sum = (key: 'km' | 'gain') => {
    const values = shown.flatMap((r) => (r[key] == null ? [] : [r[key]]))
    return values.length ? values.reduce((a, b) => a + b, 0) : null
  }
  return { days: shown.length, km: sum('km'), gain: sum('gain') }
}

// The day of a one-day trip, whose totals the slide of its places carries.
export const tripTotals = (source: TripSource, poster: DaysPoster = {}): DayTotals =>
  dayTotals(dayRows(source, showsPlaces(source, poster) ? { ...poster, layout: 'board' } : poster))

// A field set to undefined goes back to its automatic value.
export function withDayEdit(poster: DaysPoster, key: string, patch: Partial<DayEdit>): DaysPoster {
  const next = Object.fromEntries(Object.entries({ ...poster.edits?.[key], ...patch }).filter(([, v]) => v !== undefined)) as DayEdit
  const edits = { ...poster.edits }
  if (Object.keys(next).length) edits[key] = next
  else delete edits[key]
  return { ...poster, edits }
}

const nextExtraKey = (extra: DaysPoster['extra'] = []) => 1 + extra.reduce((max, e) => Math.max(max, Number(e.key.slice(1))), 0)

export function withExtraDay(poster: DaysPoster, source: TripSource): { poster: DaysPoster; key: string } {
  const key = `x${nextExtraKey(poster.extra)}`
  const dates = dayRows(source, { ...poster, layout: 'board' }).flatMap((r) => (r.date ? [r.date] : []))
  const first = autoFirstDate(source, poster)
  const shift = poster.firstDate && first ? daysBetween(first, poster.firstDate) : 0
  const lastDate = dates.sort()[dates.length - 1]
  const inSequence = !first && poster.firstDate
  return { key, poster: { ...poster, extra: [...(poster.extra ?? []), { key, ...(lastDate && !inSequence ? { date: addDays(lastDate, 1 - shift) } : null) }] } }
}

export function withoutDay(poster: DaysPoster, key: string): DaysPoster {
  const { [key]: _, ...edits } = poster.edits ?? {}
  return { ...poster, edits, extra: poster.extra?.filter((e) => e.key !== key) }
}

// One day for every date with a photo that has no day yet.
export function withPhotoDays(poster: DaysPoster, source: TripSource): DaysPoster {
  const known = new Set([...tripDays(source, poster.extra ?? []).days.map((d) => d.date), ...(poster.extra ?? []).map((e) => e.date)])
  const dates = new Set(source.photos.flatMap((p) => photoTime(p.geo, source.clocks) ?? []).map(localIso))
  let n = nextExtraKey(poster.extra)
  const fresh = [...dates].filter((d) => !known.has(d)).sort().map((date) => ({ key: `x${n++}`, date }))
  return fresh.length ? { ...poster, extra: [...(poster.extra ?? []), ...fresh] } : poster
}

// What the user typed or added for the trip before; the layout and the look stay for the next one.
// Edits kept by a date can only meet that date again, as when the same file is loaded once more.
export const withoutTrip = (slides: Slide[]): Slide[] =>
  slides.map((slide) => {
    if (!slide.days) return slide
    const { title: _t, band: _b, note: _n, closing: _c, firstDate: _f, extra: _x, edits = {}, ...days } = slide.days
    return { ...slide, days: { ...days, edits: Object.fromEntries(Object.entries(edits).filter(([key]) => key.startsWith('d'))) } }
  })

type Keyed = Pick<DocumentState, 'waypoints' | 'routeSource' | 'slides' | 'parkedSlides'>

// The ids of removed places and files go to the next ones added, which mustn't get the old ones' names and photos.
export function withoutStaleEdits<T extends Partial<DocumentState>>(before: Keyed, patch: T): T {
  if (!patch.waypoints && patch.routeSource === undefined) return patch
  const { waypoints, routeSource, slides, parkedSlides } = { ...before, ...patch }
  const places = new Map(waypoints.map((w) => [w.id, w]))
  const parts = new Set(routeSource?.parts.map((p) => p.id))
  // One change to a journey can drop a stop's label and give its id to another stop's.
  const taken = (w: Waypoint) => places.get(w.id)?.stopId != null && places.get(w.id)!.stopId !== w.stopId
  const gone = new Set([
    ...before.waypoints.filter((w) => !places.has(w.id) || taken(w)).map((w) => placeKey(w.id)),
    ...(before.routeSource?.parts ?? []).filter((p) => !parts.has(p.id)).map((p) => partKey(p.id)),
  ])
  if (!gone.size) return patch
  const kept = { slides: withoutEdits(slides, gone), parkedSlides: withoutEdits(parkedSlides, gone) }
  return { ...patch, ...(kept.slides !== slides && { slides: kept.slides }), ...(kept.parkedSlides !== parkedSlides && { parkedSlides: kept.parkedSlides }) }
}

function withoutEdits(slides: Slide[], gone: ReadonlySet<string>): Slide[] {
  if (!slides.some((s) => Object.keys(s.days?.edits ?? {}).some((k) => gone.has(k)))) return slides
  return slides.map((s) => (s.days?.edits ? { ...s, days: { ...s.days, edits: Object.fromEntries(Object.entries(s.days.edits).filter(([k]) => !gone.has(k))) } } : s))
}
