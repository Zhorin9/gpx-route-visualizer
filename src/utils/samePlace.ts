import { kmBetween, type LatLon } from './gpx'

export interface NamedPlace extends LatLon {
  name: string
}

// The map moves a place a little from one of its editions to the next, and may hold it under more than one name.
const SAME_KM = 0.4

export const samePlace = (a: NamedPlace, b: NamedPlace & { also?: readonly string[] }) => (a.name === b.name || !!b.also?.includes(a.name)) && kmBetween(a, b) < SAME_KM
