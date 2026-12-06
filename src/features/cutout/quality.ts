import { useSyncExternalStore } from 'react'

// How hard the cutout works. Both levels cut out people with the same model: 8-bit weights for the
// smallest download, full ones for cleaner edges.
export type CutoutQuality = 'fast' | 'better'
export const CUTOUT_QUALITIES: CutoutQuality[] = ['fast', 'better']

const KEY = 'gpx.cutoutQuality'
const listeners = new Set<() => void>()

function saved(): CutoutQuality {
  try {
    // A level saved before 'best' was dropped reads as the larger one that is left.
    const value = localStorage.getItem(KEY)
    return value === 'best' ? 'better' : (CUTOUT_QUALITIES.find((q) => q === value) ?? 'fast')
  } catch {
    return 'fast'
  }
}

let quality = saved()

export function setCutoutQuality(next: CutoutQuality) {
  quality = next
  listeners.forEach((l) => l())
  try {
    localStorage.setItem(KEY, next)
  } catch {
    return
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const useCutoutQuality = (): CutoutQuality => useSyncExternalStore(subscribe, () => quality)
