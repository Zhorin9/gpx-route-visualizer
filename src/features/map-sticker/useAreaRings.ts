import { useEffect, useState } from 'react'
import { countryShape, loadCountries, type LonLat } from './countries'
import { regionShape } from './region/resolve'
import type { RegionShape } from './region/shape'
import type { MapStickerRegionPart } from '../../core/model/mapSticker'
import type { GpxPoint } from '../../types'

export type AreaKind = 'country' | 'region'
export type AreaShape = Omit<RegionShape, 'codes'>

// Null while loading or off the land; the sticker then shows the route's surroundings.
export default function useAreaRings(points: GpxPoint[] | undefined, lo: number, hi: number, kind: AreaKind | null, part: MapStickerRegionPart): AreaShape | null {
  // Tagged with what it was made for, so a changed route, range, kind or part never shows the previous outline.
  const key = `${kind}:${part}:${lo}:${hi}`
  const [state, setState] = useState<{ key: string; points: GpxPoint[] | undefined; shape: AreaShape | null }>({ key: '', points: undefined, shape: null })
  useEffect(() => {
    if (!kind || !points) return
    let live = true
    const route = points.slice(lo, hi + 1).map((p): LonLat => [p.lon, p.lat])
    loadCountries()
      .then((topo): AreaShape | null | Promise<AreaShape | null> => {
        const country = countryShape(topo, route)
        if (!country) return null
        if (kind === 'country') return { names: country.names, rings: country.rings, innerBorders: [], island: false }
        return regionShape(topo, route, part)
      })
      .catch(() => null)
      .then((shape) => live && setState({ key, points, shape }))
    return () => {
      live = false
    }
  }, [points, lo, hi, kind, part, key])
  return kind && state.key === key && state.points === points ? state.shape : null
}
