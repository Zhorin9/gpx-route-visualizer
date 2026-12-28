import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { fetchInTime, LIST_MS, TILE_MS } from './fetchInTime'

const TILEJSON = 'https://tiles.openfreemap.org/planet'

let tileUrl: Promise<string> | null = null

export async function fetchVectorTile({ z, x, y }: { z: number; x: number; y: number }): Promise<VectorTile> {
  tileUrl ??= fetchInTime(TILEJSON, LIST_MS)
    .then((r) => r.json())
    .then((j: { tiles: string[] }) => j.tiles[0])
    .catch((err) => {
      tileUrl = null
      throw err
    })
  const template = await tileUrl
  const res = await fetchInTime(template.replace('{z}', `${z}`).replace('{x}', `${x}`).replace('{y}', `${y}`), TILE_MS)
  if (!res.ok) throw new Error(`OpenFreeMap ${res.status}`)
  return new VectorTile(new PbfReader(await res.arrayBuffer()))
}
