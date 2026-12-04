import type { LonLat } from '../countries'

export interface StoredRegion {
  // ISO 3166-2 (PL-12, ES-IB) when OSM has it, else the OSM object (R224459).
  code: string
  name: string
  rings: LonLat[][]
  box: [number, number, number, number]
}

const STORAGE_KEY = 'tripcard.regions.v1'
const MAX_STORED = 40

let kept: StoredRegion[] | null = null

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function save() {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(kept))
  } catch {
    // Quota full: the next session fetches again.
  }
}

export function keptRegions(): StoredRegion[] {
  if (!kept) {
    try {
      kept = JSON.parse(storage()?.getItem(STORAGE_KEY) ?? '[]') as StoredRegion[]
    } catch {
      kept = []
    }
  }
  return kept
}

export function keepRegion(region: StoredRegion): void {
  kept = [region, ...keptRegions().filter((r) => r.code !== region.code)].slice(0, MAX_STORED)
  save()
}

// Least recently used regions fall out first.
export function touchRegions(codes: string[]): void {
  const all = keptRegions()
  if (all.slice(0, codes.length).every((r) => codes.includes(r.code))) return
  kept = [...all.filter((r) => codes.includes(r.code)), ...all.filter((r) => !codes.includes(r.code))]
  save()
}

export function forgetKeptRegions(): void {
  kept = []
  storage()?.removeItem(STORAGE_KEY)
}
