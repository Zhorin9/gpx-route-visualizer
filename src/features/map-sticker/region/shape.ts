import { topology } from 'topojson-server'
import { merge, mesh } from 'topojson-client'
import type { FeatureCollection, MultiPolygon } from 'geojson'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { MIN_SHARE, inside, onIsland, outerRings, type CountryTopology, type LonLat } from '../countries'
import { sampledByDistance } from '../sampling'
import type { MapStickerRegionPart } from '../../../core/model/mapSticker'
import type { StoredRegion } from './store'

export interface RegionShape {
  names: string[]
  codes: string[]
  rings: LonLat[][]
  innerBorders: LonLat[][]
  island: boolean
}

export const SAMPLES = 400
// Share of the route one ring must hold to be the land the route is on.
const ON_LAND = 0.95

const inBox = ([x, y]: LonLat, [minX, minY, maxX, maxY]: StoredRegion['box']) => x >= minX && x <= maxX && y >= minY && y <= maxY

export const regionHas = (region: StoredRegion, p: LonLat) => inBox(p, region.box) && region.rings.some((ring) => inside(p, ring))

type RegionTopology = Topology<{ regions: GeometryCollection<{ code: string }> }>

function merged(regions: StoredRegion[]): Pick<RegionShape, 'rings' | 'innerBorders'> {
  const collection: FeatureCollection<MultiPolygon, { code: string }> = {
    type: 'FeatureCollection',
    features: regions.map((r) => ({ type: 'Feature', properties: { code: r.code }, geometry: { type: 'MultiPolygon', coordinates: r.rings.map((ring) => [ring]) } })),
  }
  const topo = topology({ regions: collection }, 1e6) as unknown as RegionTopology
  const geometries = topo.objects.regions.geometries as Parameters<typeof merge>[1]
  return {
    rings: outerRings(merge(topo, geometries)) as LonLat[][],
    innerBorders: mesh(topo, topo.objects.regions, (a, b) => a !== b).coordinates as LonLat[][],
  }
}

// The regions a route crosses, picked by the same rule as countries; null when it crosses none.
export function regionShapeIn(regions: StoredRegion[], countries: CountryTopology, route: LonLat[], part: MapStickerRegionPart): RegionShape | null {
  const samples = sampledByDistance(route, SAMPLES)
  const hits = regions.map((region) => samples.filter((p) => regionHas(region, p)).length)
  const most = Math.max(0, ...hits)
  if (most === 0) return null
  const chosen = regions.filter((_, i) => hits[i] > 0 && (hits[i] === most || hits[i] >= samples.length * MIN_SHARE))
  const names = chosen.map((r) => r.name)
  const codes = chosen.map((r) => r.code)

  const onRoute = samples.filter((p) => chosen.some((r) => regionHas(r, p)))
  const land = chosen.flatMap((r) => r.rings).find((ring) => onRoute.filter((p) => inside(p, ring)).length >= onRoute.length * ON_LAND)
  const at = land && onRoute.find((p) => inside(p, land))
  const island = !!at && onIsland(countries, at)

  if (island && land && part === 'island') {
    const owner = chosen.find((r) => r.rings.includes(land))!
    return { names: [owner.name], codes: [owner.code], rings: [land], innerBorders: [], island }
  }
  if (chosen.length === 1) return { names, codes, rings: chosen[0].rings, innerBorders: [], island }
  return { names, codes, ...merged(chosen), island }
}
