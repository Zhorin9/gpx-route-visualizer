import i18n from '../../i18n'
import { boxOf } from '../map-sticker/countries'
import { haversineKm, inCountry, routeKey, type LonLat } from './geo'
import type { Park } from './marks'

const uiLanguage = () => i18n.language?.slice(0, 2) || 'en'

// The tiles' name fields, the UI's language first; the style's filter picks names the same way.
export const parkNameFields = () => [`name:${uiLanguage()}`, 'name:latin', 'name']

// Parks found for a route, by its key and the language their names are in.
export const parkKey = (route: LonLat[]) => `${routeKey(route)}|${uiLanguage()}`

interface ParkFeature {
  properties: Record<string, unknown> | null
  geometry: { type: string; coordinates: unknown }
}

const NEAR_KM = 1
const PARK_CLASSES = new Set(['national_park', 'protected_area', 'nature_reserve'])

// The parks the route passes through or comes within a kilometre of, from the tiles' pieces, joined by name.
export function parksOnRoute(features: ParkFeature[], route: LonLat[]): Park[] {
  const step = Math.max(1, Math.ceil(route.length / 300))
  const samples = route.filter((_, i) => i % step === 0)
  const byName = new Map<string, LonLat[][]>()
  const fields = parkNameFields()
  for (const f of features) {
    const p = f.properties ?? {}
    const name = fields.map((k) => p[k]).find((v) => v != null) as string | undefined
    if (!name || !PARK_CLASSES.has(String(p.class))) continue
    const g = f.geometry
    if (g.type !== 'Polygon' && g.type !== 'MultiPolygon') continue
    const polygons = (g.type === 'Polygon' ? [g.coordinates] : g.coordinates) as LonLat[][][]
    const rings = polygons.map((poly) => poly[0])
    const list = byName.get(name) ?? []
    list.push(...rings)
    byName.set(name, list)
  }
  const parks: Park[] = []
  for (const [name, rings] of byName) {
    const shape = { code: name, name, rings, box: boxOf(rings) }
    const touches = samples.some((s) => inCountry(shape, s)) || rings.some((ring) => ring.some((v, i) => i % 4 === 0 && samples.some((s) => haversineKm(s, v) < NEAR_KM)))
    if (touches) parks.push({ name, rings })
  }
  return parks.sort((a, b) => a.name.localeCompare(b.name))
}
