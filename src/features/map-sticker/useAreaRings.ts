import { useEffect, useState } from 'react'
import { countryShape, loadCountries, type LonLat } from './countries'
import { regionShape, type RegionShape } from './regions'
import type { MapStickerRegionPart } from './model'
import type { GpxPoint } from '../../types'

// What the sticker's outline is made of: the country's outline, or the regions the route crosses
// (fetched from OpenStreetMap the first time, then kept in this browser).
export type AreaKind = 'country' | 'region'
export type AreaShape = RegionShape

// Returns the outline for the route, or null while it is loading, when the kind is off, or when the route is not on
// any known land (the caller then falls back to the route's surroundings).
export default function useAreaRings(points: GpxPoint[] | undefined, lo: number, hi: number, kind: AreaKind | null, part: MapStickerRegionPart): AreaShape | null {
  // The result is tagged with its kind and part, so switching them never shows the previous outline.
  const key = kind === 'region' ? `region:${part}` : kind ?? ''
  const [state, setState] = useState<{ key: string; shape: AreaShape | null }>({ key: '', shape: null })
  useEffect(() => {
    if (!kind || !points) return
    let live = true
    const route = points.slice(lo, hi + 1).map((p): LonLat => [p.lon, p.lat])
    loadCountries()
      .then((topo) => {
        const country = countryShape(topo, route)
        if (!country) return null
        if (kind === 'country') return { names: country.names, rings: country.rings, innerBorders: [], island: false }
        return regionShape(topo, route, part)
      })
      .catch(() => null)
      .then((shape) => live && setState({ key, shape }))
    return () => {
      live = false
    }
  }, [points, lo, hi, kind, part, key])
  return kind && state.key === key ? state.shape : null
}
