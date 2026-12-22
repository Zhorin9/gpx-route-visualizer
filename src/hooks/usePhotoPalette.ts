import { useEffect, useReducer } from 'react'
import { photoPalette, type PhotoPalette } from '../utils/photoPalette'
import type { Photo } from '../types'

// The last result, kept while no panel shows it: the library only changes when photos are added or removed.
let cached: { photos: Photo[]; palette: PhotoPalette } | null = null

export default function usePhotoPalette(photos: Photo[], onFresh?: () => void): PhotoPalette | null {
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (!photos.length || cached?.photos === photos) return
    const timer = setTimeout(() => {
      cached = { photos, palette: photoPalette(photos.map((p) => p.image)) }
      onFresh?.()
      refresh()
    }, 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photos])
  return cached?.photos === photos && photos.length ? cached.palette : null
}
