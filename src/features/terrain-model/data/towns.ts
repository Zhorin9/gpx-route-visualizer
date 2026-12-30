import type { TileLayers } from '../../map/sketch/tiles'
import { toWorld, type Block } from './block'

export interface Town {
  name: string
  lat: number
  lon: number
  // 0 for the greatest of them.
  order: number
}

interface Found {
  name: string
  // The larger the kind of place, the sooner it comes.
  kind: number
  rank: number
  x: number
  z: number
}

// How far from the ride a place still counts as visited: its name stands at its middle.
const KINDS: [kind: string, metres: number][] = [['city', 3500], ['town', 2200], ['village', 1200], ['suburb', 900], ['hamlet', 500]]
const REACH = 0.045
const APART = 0.24
const MOST = 6

type Place = (px: number, py: number) => [number, number]

export function readTowns(tile: TileLayers, place: Place): Found[] {
  const layer = tile.layers.place
  const out: Found[] = []
  for (let i = 0; i < (layer?.length ?? 0); i++) {
    const feature = layer.feature(i)
    const p = feature.properties
    const at = feature.loadGeometry()[0]?.[0]
    const kind = KINDS.findIndex(([k]) => k === p.class)
    const name = p['name:pl'] ?? p.name
    if (kind < 0 || typeof name !== 'string' || !name || !at) continue
    const [x, z] = place(at.x / layer.extent, at.y / layer.extent)
    out.push({ name, kind, rank: Number(p.rank) || 99, x, z })
  }
  return out
}

// What the ride's start and end are called after: the greatest place it is in there, or else the nearest. Hamlets are names few know.
export function rideEnds(found: readonly Found[], line: Float32Array, block: Block): readonly [string, string] | undefined {
  const known = found.filter((t) => KINDS[t.kind][0] !== 'hamlet')
  const at = (x: number, z: number) => {
    const all = (known.length ? known : found).map((t) => {
      const away = Math.hypot(t.x - x, t.z - z)
      return { name: t.name, away, kind: away * block.metresPerUnit <= KINDS[t.kind][1] ? t.kind : KINDS.length }
    })
    return all.reduce((a, b) => (b.kind - a.kind || b.away - a.away) < 0 ? b : a).name
  }
  return found.length ? [at(line[0], line[1]), at(line[line.length - 2], line[line.length - 1])] : undefined
}

// The places worth a board, spread over the ride and in its order; each stands where the ride comes closest.
export function townsAlong(found: readonly Found[], line: Float32Array, block: Block): Town[] {
  const near = found
    .map((t) => {
      let [at, away] = [0, Infinity]
      for (let i = 0; i < line.length; i += 2) {
        const d = Math.hypot(line[i] - t.x, line[i + 1] - t.z)
        if (d < away) [at, away] = [i, d]
      }
      return { ...t, at, away, x: line[at], z: line[at + 1] }
    })
    .filter((t) => t.away <= Math.max(REACH, KINDS[t.kind][1] / block.metresPerUnit))
    .sort((a, b) => a.kind - b.kind || a.rank - b.rank || a.away - b.away || a.name.localeCompare(b.name))
  const chosen: typeof near = []
  for (const t of near) {
    if (chosen.length >= MOST) break
    if (!chosen.some((c) => c.name === t.name || Math.hypot(c.x - t.x, c.z - t.z) < APART)) chosen.push(t)
  }
  return chosen
    .map((t, order) => ({ ...t, order }))
    .sort((a, b) => a.at - b.at)
    .map(({ name, order, x, z }) => ({ name, order, ...toWorld(block, x, z) }))
}
