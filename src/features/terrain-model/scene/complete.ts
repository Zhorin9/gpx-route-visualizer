import type { Land } from '../data/land'
import { addPhoto } from '../data/photo'
import { addPrint } from '../data/print'
import { LOOKS } from '../looks'
import type { LookId } from '../types'
import { DETAIL } from './model'

// Fetches what only this look draws from; at once when there is nothing more to fetch.
export async function completeLand(land: Land, look: LookId, detail: keyof typeof DETAIL = 'high'): Promise<Land> {
  if (LOOKS[look].photo) await addPhoto(land, DETAIL[detail].ground)
  if (LOOKS[look].sheet) await addPrint(land, DETAIL[detail].sheet)
  return land
}
