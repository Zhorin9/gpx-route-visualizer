import type { LatLon } from '../../../utils/gpx'
import { readyBelt } from '../data/belt'
import { loadLand as fetchLand, type Land } from '../data/land'
import { addPhoto } from '../data/photo'
import { addPrint } from '../data/print'
import { LOOKS } from '../looks'
import type { LookId } from '../types'
import { DETAIL } from './model'

type Detail = keyof typeof DETAIL

// `sheet`: land for a look that stands on a printed map.
export async function loadLand(points: readonly LatLon[], area = 1, sheet = false, detail: Detail = 'high'): Promise<Land> {
  const land = await fetchLand(points, area, sheet)
  if (sheet) await readyBelt(land, DETAIL[detail].belt)
  return land
}

// Fetches what only this look draws from; at once when there is nothing more to fetch.
export async function completeLand(land: Land, look: LookId, detail: Detail = 'high'): Promise<Land> {
  if (LOOKS[look].photo) await addPhoto(land, DETAIL[detail].ground)
  if (LOOKS[look].sheet) await addPrint(land, DETAIL[detail].sheet)
  return land
}
