import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'

const TILEJSON = 'https://tiles.openfreemap.org/planet'

let tileUrl: Promise<string> | null = null

export async function fetchVectorTile({ z, x, y }: { z: number; x: number; y: number }): Promise<VectorTile> {
  tileUrl ??= fetch(TILEJSON)
    .then((r) => r.json())
    .then((j: { tiles: string[] }) => j.tiles[0])
    .catch((err) => {
      tileUrl = null
      throw err
    })
  const template = await tileUrl
  const res = await fetch(template.replace('{z}', `${z}`).replace('{x}', `${x}`).replace('{y}', `${y}`))
  if (!res.ok) throw new Error(`OpenFreeMap ${res.status}`)
  return new VectorTile(new PbfReader(await res.arrayBuffer()))
}
