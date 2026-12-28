import type { TileLayers } from '../../map/sketch/tiles'

// A `castle` is a large one, a `keep` a small one.
export type SightKind = 'castle' | 'keep' | 'ruin' | 'church' | 'tower' | 'sailship'

export interface Sight {
  kind: SightKind
  name: string
  x: number
  z: number
  // The tiles' importance, 1 first.
  rank: number
}

const CASTLE = /^(zamek|castle|château|burg|schloss|hrad|castello|castillo)\b/i
// The map also files palaces, colleges and arsenals under castles.
const CASTLE_WORD = /zam(ek|ku|czysk)|twierdz|warowni|castle|fortress|château|burg|schloss|festung|kasteel|hrad|zámek|castello|rocca|castillo|alcázar|castelo|slott?\b/i
const CHAPEL = /kaplic|chapel|kapelle|cmentarn/i
const SAILSHIP = /^dar (pomorza|młodzieży)|żaglowiec|sailing ship|tall ship|segelschiff|cutty sark/i

export function sightKind({ class: kind, subclass, name }: Record<string, unknown>): SightKind | null {
  if (typeof name !== 'string' || !name) return null
  if (SAILSHIP.test(name) && (kind === 'museum' || kind === 'attraction')) return 'sailship'
  if (kind === 'castle' && CASTLE_WORD.test(name) && (subclass === 'ruins' || /ruin/i.test(name))) return 'ruin'
  if (kind === 'castle' ? subclass === 'castle' && CASTLE_WORD.test(name) : (kind === 'attraction' || kind === 'museum') && CASTLE.test(name)) return 'castle'
  if (subclass === 'viewpoint') return 'tower'
  if (kind === 'place_of_worship' && subclass === 'christian' && !CHAPEL.test(name)) return 'church'
  return null
}

type Place = (px: number, py: number) => [number, number]

// `listed`: the map itself says it is a castle, not just its name.
interface Found extends Sight {
  listed: boolean
}

export interface Building {
  x: number
  z: number
  // In square metres; below 0 for a courtyard.
  area: number
}

export function readBuildings(tile: TileLayers, place: Place, metresPerUnit: number): Building[] {
  const layer = tile.layers.building
  const out: Building[] = []
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    for (const ring of layer.feature(i).loadGeometry()) {
      let twice = 0
      let sx = 0
      let sy = 0
      const points = ring.map((p) => place(p.x / layer.extent, p.y / layer.extent))
      points.forEach(([x, z], k) => {
        const [nx, nz] = points[(k + 1) % points.length]
        twice += x * nz - nx * z
        sx += ring[k].x
        sy += ring[k].y
      })
      const px = sx / ring.length / layer.extent
      const py = sy / ring.length / layer.extent
      // Tiles overlap a little, so each building counts only where its middle is.
      if (!(px >= 0 && px < 1 && py >= 0 && py < 1)) continue
      const [x, z] = place(px, py)
      out.push({ x, z, area: (twice / 2) * metresPerUnit ** 2 })
    }
  }
  return out
}

export const SITE = 80
const SAME_CASTLE = 300
// Measured on Polish castles: Malbork, Książ and Gniew have 3900 m² and more, Niedzica and Chęciny 1000 to 2200, Ogrodzieniec and Mirów under 200.
const LARGE = 3000
const LARGE_HOUSE = 1500
const STANDING = 300
export const CASTLES: readonly SightKind[] = ['castle', 'keep', 'ruin']

// The map calls everything from a palace to a bare wall a castle; how much of it is built up tells them apart.
export function judgeCastles(found: readonly Found[], buildings: readonly Building[], metresPerUnit: number): Sight[] {
  const castles: Sight[] = []
  for (const { listed, ...sight } of found) {
    if (!CASTLES.includes(sight.kind)) continue
    if (sight.kind === 'castle') {
      const site = buildings.filter((b) => Math.hypot(b.x - sight.x, b.z - sight.z) * metresPerUnit < SITE)
      const total = site.reduce((sum, b) => sum + b.area, 0)
      if (total < STANDING && !listed) continue
      // Many small houses close by are a town, not a large castle.
      const large = total >= LARGE && site.some((b) => b.area >= LARGE_HOUSE)
      sight.kind = large ? 'castle' : total >= STANDING ? 'keep' : 'ruin'
    }
    castles.push(sight)
  }
  castles.sort((a, b) => CASTLES.indexOf(a.kind) - CASTLES.indexOf(b.kind) || a.rank - b.rank || a.x - b.x || a.z - b.z)
  const single = castles.filter((c, i) => !castles.slice(0, i).some((o) => Math.hypot(o.x - c.x, o.z - c.z) * metresPerUnit < SAME_CASTLE))
  return [...single, ...found.filter((s) => !CASTLES.includes(s.kind))]
}

export function readSights(tile: TileLayers, place: Place): Found[] {
  const layer = tile.layers.poi
  const out: Found[] = []
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    const feature = layer.feature(i)
    const kind = sightKind(feature.properties)
    const at = feature.loadGeometry()[0]?.[0]
    if (!kind || !at) continue
    const [x, z] = place(at.x / layer.extent, at.y / layer.extent)
    out.push({ kind, name: String(feature.properties.name), x, z, rank: Number(feature.properties.rank) || 99, listed: feature.properties.class === 'castle' })
  }
  return out
}
