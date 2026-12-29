import { clamp01 } from '../../../utils/math'
import type { TileLayers } from '../../map/sketch/tiles'
import { LANDMARKS, type LandmarkKind, type OnMap } from './kinds'
import { inside } from './mapLayers'

// A building of a known kind, where the map has one.
export interface Place {
  kind: LandmarkKind
  x: number
  z: number
  weight: number
}

type At = (px: number, py: number) => [number, number]
type Ring = readonly { x: number; y: number }[]

const SHORE = 40
const SEA = ['ocean', 'dock']

const areaOf = (ring: Ring) => ring.reduce((sum, p, i) => sum + p.x * ring[(i + 1) % ring.length].y - ring[(i + 1) % ring.length].x * p.y, 0) / 2
const middle = (ring: Ring) => ({ x: ring.reduce((s, p) => s + p.x, 0) / ring.length, y: ring.reduce((s, p) => s + p.y, 0) / ring.length })

export function readPlaces(tile: TileLayers, at: At, metresPerTile: number): Place[] {
  const areas = (layer: string, is: (p: Record<string, unknown>) => boolean) => {
    const from = tile.layers[layer]
    return Array.from({ length: from?.length ?? 0 }, (_, i) => from.feature(i)).filter((f) => is(f.properties)).map((f) => f.loadGeometry().map((r) => r.map((p) => ({ x: p.x / from.extent, y: p.y / from.extent }))))
  }
  let sea: Ring[][] | undefined
  const uses = new Map<string, Ring[][]>()
  const wet = (x: number, y: number) => (sea ??= areas('water', (p) => SEA.includes(String(p.class)))).some((rings) => inside(rings, x, y))
  const used = (use: string, x: number, y: number) => {
    if (!uses.has(use)) uses.set(use, areas('landuse', (p) => p.class === use))
    return uses.get(use)!.some((rings) => inside(rings, x, y))
  }
  const shore = SHORE / metresPerTile
  // Water past the edge of the tile is another tile's.
  const onShore = ({ x, y }: Ring[number]) => [[shore, 0], [-shore, 0], [0, shore], [0, -shore]].some(([a, b]) => within(x + a, y + b) && wet(x + a, y + b))

  const out: Place[] = []
  for (const [kind, { on }] of Object.entries(LANDMARKS) as [LandmarkKind, { on: OnMap }][]) {
    const layer = tile.layers[on.layer]
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const feature = layer.feature(i)
      if (!on.is(feature.properties)) continue
      for (const raw of feature.loadGeometry()) {
        const ring = raw.map((p) => ({ x: p.x / layer.extent, y: p.y / layer.extent }))
        const area = on.area ? areaOf(ring) * metresPerTile ** 2 : 0
        if (!ring.length || (on.area && (area < on.area[0] || area > on.area[1]))) continue
        // Tiles overlap a little, so each counts only where its middle is.
        const spots = (on.bySea ? ring : [middle(ring)]).filter((p) => within(p.x, p.y) && (!on.bySea || onShore(p)) && (!on.within || used(on.within, p.x, p.y)))
        for (const { x, y } of spots) {
          const [a, b] = at(x, y)
          out.push({ kind, x: a, z: b, weight: clamp01(on.weight?.(feature.properties, area) ?? 0) })
        }
      }
    }
  }
  return out
}

const within = (x: number, y: number) => x >= 0 && x < 1 && y >= 0 && y < 1
