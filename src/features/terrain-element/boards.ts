import { FORMATS } from '../../core/formats/registry'
import { DEFAULT_TERRAIN_SETTINGS, TERRAIN_BACKGROUND, type TerrainSettings } from '../../core/model/terrainModel'
import { DEFAULT_SLOT_CROP } from '../../store/defaults'
import { selectTrack } from '../../store/derived'
import type { AppState } from '../../store/types'
import type { GpxPoint, Photo, RouteRange, Waypoint } from '../../types'
import { fontWeight } from '../../utils/fonts'
import { kmBetween, nearestIndex, type LatLon } from '../../utils/gpx'
import { memoOne } from '../../utils/memo'
import { roomOf, slidesAcross, textsArea, type Subject } from './scenes'
import type { Board, TerrainModel, Town } from '../terrain-model'

type Clear = NonNullable<Parameters<TerrainModel['setBoards']>[2]>

export interface BoardSet {
  list: readonly Board[]
  size: number
  key: string
  // Where on the track each of them stands.
  at: readonly number[]
  clear?: Clear
}

export const NO_BOARDS: BoardSet = { list: [], size: 1, key: '', at: [] }

type Places = Omit<BoardSet, 'size'>
type Shown = TerrainSettings['boards']

function placeAt(points: readonly GpxPoint[], pos: number): LatLon {
  const a = points[Math.floor(pos)]
  const b = points[Math.min(points.length - 1, Math.ceil(pos))]
  const t = pos - Math.floor(pos)
  // Over the date line the nearer end is close enough.
  if (Math.abs(a.lon - b.lon) > 180) return t < 0.5 ? a : b
  return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (b.lon - a.lon) * t }
}

let images = 0
const numbers = new WeakMap<object, number>()
// A photo keeps its id when its file is added again, but not its image.
function numberOf(image: object) {
  if (!numbers.has(image)) numbers.set(image, ++images)
  return numbers.get(image)
}

function boardsOf(shown: Shown, waypoints: readonly Waypoint[], photos: readonly Photo[], points: readonly GpxPoint[] | undefined, range: RouteRange): Places {
  if (shown === 'none' || !points) return NO_BOARDS
  const list: Board[] = []
  const keys: string[] = []
  const at: number[] = []
  for (const w of waypoints) {
    if (w.trackPos < range.start || w.trackPos > range.end || w.trackPos > points.length - 1) continue
    const name = shown === 'photos' ? '' : w.text.replace(/\s+/g, ' ').trim()
    const photo = shown === 'names' ? undefined : photos.find((p) => p.id === w.photoId)
    if (!name && !photo) continue
    const { lat, lon } = placeAt(points, w.trackPos)
    const font = { family: w.fontFamily, weight: fontWeight(w.fontFamily) }
    const crop = w.photoCrop ?? DEFAULT_SLOT_CROP
    const { zoom, offsetX, offsetY } = crop
    list.push({ lat, lon, name, font, ...(photo && { photo: { image: photo.image, width: photo.image.width, height: photo.image.height, zoom, offsetX, offsetY } }) })
    at.push(w.trackPos)
    keys.push(JSON.stringify([lat, lon, name, name && w.fontFamily, photo && [numberOf(photo.image), zoom, offsetX, offsetY]]))
  }
  return { list, key: keys.join(), at }
}

// Slides and models may each show their own; each kind remembers its last answer.
const kept = { none: memoOne(boardsOf), names: memoOne(boardsOf), photos: memoOne(boardsOf), both: memoOne(boardsOf) } satisfies Record<Shown, typeof boardsOf>

const MIST = 70

const withClear = memoOne((places: Places, x: number, y: number, w: number, h: number): Places => ({ ...places, key: `${places.key}:${[x, y, w, h].map((v) => v.toFixed(3)).join()}`, clear: { x, y, w, h } }))

// The project's places on the route, as the model shows them; on the first slide, for the names of the sights too, clear of its title and stats, or of the photo they are on.
export function selectBoards(s: AppState, { key, settings }: Pick<Subject, 'key' | 'settings'>): Places {
  const shown = settings.boards ?? DEFAULT_TERRAIN_SETTINGS.boards
  const places = kept[shown](shown, s.waypoints, s.photos, selectTrack(s)?.points, s.range)
  const { w, h } = FORMATS[s.aspectKey]
  const room = roomOf(s, key)
  if (room) return withClear(places, 0, 0, 1, room.y / h)
  const texts = key === TERRAIN_BACKGROUND ? textsArea(s) : null
  if (!texts) return places
  const across = w * slidesAcross(s, key)
  // The mist under the texts would dim a board right below them.
  const below = texts.at === 'top' ? MIST : 0
  return withClear(places, texts.x / across, texts.y / h, texts.w / across, (texts.h + below) / h)
}

const NEARBY_KM = 1.5
const NEARBY_PART = 0.03

export interface TownPlaces {
  // Photos on the route that have no name yet, by the place's id.
  named: Map<number, string>
  added: { trackPos: number; text: string }[]
}

// Names from the map for the route: a nameless photo close by takes the name, elsewhere a new place does.
export function planTowns(towns: readonly Pick<Town, 'name' | 'lat' | 'lon'>[], waypoints: readonly Waypoint[], points: readonly GpxPoint[], range: RouteRange, routeKm: number): TownPlaces {
  const plan: TownPlaces = { named: new Map(), added: [] }
  const from = Math.floor(range.start)
  const part = points.slice(from, Math.ceil(range.end) + 1)
  const near = Math.max(NEARBY_KM, routeKm * NEARBY_PART)
  for (const town of towns) {
    if (waypoints.some((w) => w.text.trim() === town.name)) continue
    const at = nearestIndex(part, (p) => kmBetween(p, town))
    if (at == null) continue
    const photo = waypoints
      .filter((w) => w.photoId != null && !w.text.trim() && !plan.named.has(w.id) && points[Math.round(w.trackPos)])
      .map((w) => ({ id: w.id, km: kmBetween(points[Math.round(w.trackPos)], part[at]) }))
      .sort((a, b) => a.km - b.km)[0]
    if (photo && photo.km <= near) plan.named.set(photo.id, town.name)
    else plan.added.push({ trackPos: Math.min(range.end, Math.max(range.start, from + at)), text: town.name })
  }
  return plan
}
