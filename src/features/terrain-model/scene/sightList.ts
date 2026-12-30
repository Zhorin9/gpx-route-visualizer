import { toWorld } from '../data/block'
import type { Land } from '../data/land'
import { isTower, namedAtFirst, type Sight } from '../data/sights'
import { shortName } from '../data/sightNames'
import type { Standing } from '../data/standing'
import { LOOKS } from '../looks'
import { prominentSights } from '../looks/kraina/sights'
import type { SightChoice } from '../types'

export interface FoundSight extends Standing {
  // As on the map, with the place: how a choice remembers it.
  name: string
  also: readonly string[]
  lat: number
  lon: number
  text: string
  kind: 'castle' | 'ruin' | 'church' | 'orthodox' | 'tower' | 'viewpoint' | 'sailship'
  // From the ride.
  km: number
  // Has its name written while nobody has decided otherwise.
  labelled: boolean
  // There was room for it.
  standing: boolean
}

const ORDER: readonly FoundSight['kind'][] = ['sailship', 'castle', 'ruin', 'tower', 'viewpoint', 'church', 'orthodox']

function kindOf(s: Sight): FoundSight['kind'] {
  if (s.kind === 'keep') return 'castle'
  if (s.kind === 'tower') return isTower(s) ? 'tower' : 'viewpoint'
  return s.kind === 'church' && s.make === 'eastern' ? 'orthodox' : s.kind
}

function awayFrom(line: Float32Array, x: number, z: number) {
  let away = Infinity
  for (let i = 0; i < line.length; i += 2) away = Math.min(away, Math.hypot(line[i] - x, line[i + 1] - z))
  return away
}

// Every sight on the block, kind by kind, from the nearest.
export function sightsOf(land: Land, choices: readonly SightChoice[] = [], look: keyof typeof LOOKS = 'kraina'): FoundSight[] {
  const { block, line } = land
  const usual = new Set(LOOKS[look].sights(land).map((p) => p.sight))
  const prominent = new Set(prominentSights(land, LOOKS[look].room?.(land)).map((p) => p.sight))
  const standing = new Set(LOOKS[look].sights(land, choices).map((p) => p.sight))
  return land.sights
    .filter((s) => Math.abs(s.x) < block.hx && Math.abs(s.z) < block.hz)
    .map(
      (s): FoundSight => ({
        name: s.name,
        also: s.also ?? [],
        ...toWorld(block, s.x, s.z),
        text: shortName(s.name),
        kind: kindOf(s),
        km: (awayFrom(line, s.x, s.z) * block.metresPerUnit) / 1000,
        usual: usual.has(s),
        prominent: prominent.has(s),
        labelled: namedAtFirst(s),
        standing: standing.has(s),
      }),
    )
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.km - b.km)
}
