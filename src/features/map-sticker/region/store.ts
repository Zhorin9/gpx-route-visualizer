import type { LonLat } from '../countries'

export interface StoredRegion {
  // The OSM object (R224459).
  code: string
  name: string
  rings: LonLat[][]
  box: [number, number, number, number]
}

const STORAGE_KEY = 'gpxVisualizer.regions.v2'
const OLD_KEYS = ['tripcard.regions.v1']
// The origin's storage is shared with the app's own settings; regions must leave them room.
const MAX_BYTES = 1_500_000

let kept: StoredRegion[] | null = null

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

// Oldest regions are dropped until the rest fits the budget and the storage takes it.
function save() {
  const store = storage()
  if (!store || !kept) return
  let json = JSON.stringify(kept)
  for (;;) {
    if (json.length <= MAX_BYTES || kept.length <= 1) {
      try {
        store.setItem(STORAGE_KEY, json)
        return
      } catch {
        if (kept.length <= 1) return store.removeItem(STORAGE_KEY)
      }
    }
    kept = kept.slice(0, -1)
    json = JSON.stringify(kept)
  }
}

export function keptRegions(): StoredRegion[] {
  if (!kept) {
    for (const key of OLD_KEYS) storage()?.removeItem(key)
    try {
      kept = JSON.parse(storage()?.getItem(STORAGE_KEY) ?? '[]') as StoredRegion[]
    } catch {
      kept = []
    }
  }
  return kept
}

export function keepRegion(region: StoredRegion): void {
  kept = [region, ...keptRegions().filter((r) => r.code !== region.code)]
  save()
}

// Least recently used regions fall out first.
export function touchRegions(codes: string[]): void {
  const all = keptRegions()
  if (all.slice(0, codes.length).every((r) => codes.includes(r.code))) return
  kept = [...all.filter((r) => codes.includes(r.code)), ...all.filter((r) => !codes.includes(r.code))]
  save()
}
