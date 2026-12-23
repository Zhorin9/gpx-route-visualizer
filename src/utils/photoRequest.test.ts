import { describe, expect, it } from 'vitest'
import type { Photo, Slide } from '../types'
import { opensLibrary } from './photoRequest'

const photo = (id: number, missing = false) => ({ id, name: `${id}.jpg`, thumb: '', image: null, missing }) as unknown as Photo
const slides = (photoId?: number): Slide[] => [{ id: 'a', layoutKey: 'g1', slots: photoId ? { 0: { photoId, zoom: 1, offsetX: 0, offsetY: 0 } } : {} }]

describe('opensLibrary', () => {
  it('opens the library when it has a photo to pick', () => {
    expect(opensLibrary({ photos: [photo(1)], slides: slides() }, { slide: 0, index: 0 })).toBe(true)
    expect(opensLibrary({ photos: [photo(1), photo(2)], slides: slides(1) }, { slide: 0, index: 0 })).toBe(true)
  })

  it('goes to disk when asked, when nothing is usable, or when the slot wants its missing file', () => {
    expect(opensLibrary({ photos: [photo(1)], slides: slides() }, { slide: 0, index: 0, disk: true })).toBe(false)
    expect(opensLibrary({ photos: [], slides: slides() }, { slide: 0, index: 0 })).toBe(false)
    expect(opensLibrary({ photos: [photo(1, true)], slides: slides() }, { slide: 0, index: 0 })).toBe(false)
    expect(opensLibrary({ photos: [photo(1, true), photo(2)], slides: slides(1) }, { slide: 0, index: 0 })).toBe(false)
  })
})
