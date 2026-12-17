import { useSyncExternalStore } from 'react'
import type { MercatorFit } from '../../utils/gpx'
import type { RouteTransform } from '../../types'
import { lngLatAt } from '../map/model/placement'
import { countriesIn } from './countries'
import { routeCountries, type Country, type Crossing, type LonLat } from './geo'
import type { Park } from './marks'

export type ViewBox = [number, number, number, number]

// The places at the frame's corners, as a lon/lat box.
export function viewOf(fit: MercatorFit, transform: RouteTransform, width: number, height: number): ViewBox {
  const corners = [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ].map(([x, y]) => lngLatAt(fit, transform, { x, y }))
  const xs = corners.map((c) => c[0])
  const ys = corners.map((c) => c[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

export interface BorderScene {
  // The countries in view.
  countries: Country[]
  visits: Map<string, number>
  visited: Set<string>
  crossings: Crossing[]
}

export const EMPTY_SCENE: BorderScene = { countries: [], visits: new Map(), visited: new Set(), crossings: [] }

// By route, so the map's whole route and a sticker's day don't push each other out.
const byRoute = new WeakMap<LonLat[], { all: Country[]; result: Omit<BorderScene, 'countries'> }>()

export function borderScene(route: LonLat[], all: Country[], view: ViewBox | null): BorderScene {
  if (!all.length) return EMPTY_SCENE
  let known = byRoute.get(route)
  if (!known || known.all !== all) {
    const { visits, crossings } = routeCountries(route, all)
    known = { all, result: { visits, crossings, visited: new Set(visits.keys()) } }
    byRoute.set(route, known)
  }
  const { result } = known
  const inView = view ? countriesIn(all, view) : all
  // A visited country stays listed even when the view has moved off it.
  const countries = [...inView, ...all.filter((c) => result.visited.has(c.code) && !inView.includes(c))]
  return { countries, ...result }
}

// Parks the route passes through, found by the live map in its tiles; the file draws the same ones.
let parks: { key: string; list: Park[] } = { key: '', list: [] }
const listeners = new Set<() => void>()

// The tiles hold only what is in view, so parks found earlier on the same route are kept, not replaced.
export function addParks(key: string, found: Park[]) {
  const known = parks.key === key ? parks.list : []
  const fresh = found.filter((p) => !known.some((k) => k.name === p.name))
  if (parks.key === key && !fresh.length) return
  parks = { key, list: [...known, ...fresh].sort((a, b) => a.name.localeCompare(b.name)) }
  listeners.forEach((l) => l())
}

export const currentParks = (key: string) => (parks.key === key ? parks.list : [])
const subscribeParks = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
export const useParks = (key: string) => useSyncExternalStore(subscribeParks, () => (parks.key === key ? parks.list : NO_PARKS))
// Whether the live map has read its tiles for this route yet: before that, no park found means only not looked.
export const useParksLooked = (key: string) => useSyncExternalStore(subscribeParks, () => parks.key === key)
const NO_PARKS: Park[] = []
