import { kmBetween } from '../../../utils/gpx'
import type { SummitKind } from '../../../core/model/sections'

// Names for the tops of climbs, from OpenStreetMap through Photon (komoot): the geocoder the trip
// planner already asks, so no new service sees the route. Asked only when the Odcinki page opens,
// never on import, one top at a time.
const PHOTON_REVERSE = 'https://photon.komoot.io/reverse'
const RADIUS_KM = 0.3
const OSM_TAGS = ['mountain_pass', 'natural:saddle', 'natural:peak', 'natural:volcano', 'tourism:alpine_hut', 'tourism:wilderness_hut', 'tourism:viewpoint']
// Photon has no Polish; local names ("Przełęcz Salmopolska", "Passo Giau") read right in a Polish post.
const PHOTON_LANGS = new Set(['en', 'de', 'fr', 'it'])

export interface SummitQuery {
  key: string
  lat: number
  lon: number
}

export interface SummitCandidate {
  name: string
  kind: SummitKind
  // From the top of the climb.
  distanceM: number
}

export interface PhotonReverseAnswer {
  features?: {
    geometry?: { coordinates?: [number, number] }
    properties?: { name?: string; osm_key?: string; osm_value?: string }
  }[]
}

// A road pass is what a cyclist names a climb by; then a saddle on a trail, a summit, a hut, a viewpoint.
const KIND_RANK: SummitKind[] = ['pass', 'saddle', 'peak', 'hut', 'viewpoint']

function kindOf(key: string | undefined, value: string | undefined): SummitKind | null {
  if (key === 'mountain_pass' && value !== 'no') return 'pass'
  if (key === 'natural' && value === 'saddle') return 'saddle'
  if (key === 'natural' && (value === 'peak' || value === 'volcano')) return 'peak'
  if (key === 'tourism' && (value === 'alpine_hut' || value === 'wilderness_hut')) return 'hut'
  if (key === 'tourism' && value === 'viewpoint') return 'viewpoint'
  return null
}

export function reverseUrl(q: SummitQuery, lang: string): string {
  const tags = OSM_TAGS.map((t) => `&osm_tag=${t}`).join('')
  return `${PHOTON_REVERSE}?lat=${q.lat.toFixed(5)}&lon=${q.lon.toFixed(5)}&radius=${RADIUS_KM}&limit=8&lang=${PHOTON_LANGS.has(lang) ? lang : 'default'}${tags}`
}

// Best first: by kind, then by distance. One name met twice (the pass as a point and as a road) counts once.
export function summitCandidates(answer: PhotonReverseAnswer, at: SummitQuery): SummitCandidate[] {
  const list: SummitCandidate[] = []
  for (const f of answer.features ?? []) {
    const name = f.properties?.name?.trim()
    const kind = kindOf(f.properties?.osm_key, f.properties?.osm_value)
    const coords = f.geometry?.coordinates
    if (!name || !kind || !coords) continue
    const distanceM = kmBetween({ lat: coords[1], lon: coords[0] }, at) * 1000
    if (distanceM > RADIUS_KM * 1000 * 1.05) continue
    const same = list.find((c) => c.name === name)
    if (!same) list.push({ name, kind, distanceM })
    else {
      if (KIND_RANK.indexOf(kind) < KIND_RANK.indexOf(same.kind)) same.kind = kind
      same.distanceM = Math.min(same.distanceM, distanceM)
    }
  }
  return list.sort((a, b) => KIND_RANK.indexOf(a.kind) - KIND_RANK.indexOf(b.kind) || a.distanceM - b.distanceM)
}

// Rounded to about 100 m, so a top found once is not asked again this session.
export const summitKey = (lat: number, lon: number) => `${lat.toFixed(3)},${lon.toFixed(3)}`

export async function fetchSummit(q: SummitQuery, lang: string, signal: AbortSignal): Promise<SummitCandidate[]> {
  const response = await fetch(reverseUrl(q, lang), { signal })
  if (!response.ok) throw new Error(`photon ${response.status}`)
  return summitCandidates((await response.json()) as PhotonReverseAnswer, q)
}
