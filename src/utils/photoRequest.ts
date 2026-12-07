import type { AppState, PhotoRequest } from '../store/types'

// A slot's request opens the library when there is anything in it to pick; otherwise, when asked for the disk, or
// when the slot's own photo is missing (its file is what's wanted), it goes straight to the file dialog.
export function opensLibrary(s: Pick<AppState, 'photos' | 'slides'>, request: PhotoRequest): boolean {
  if (request.disk || !s.photos.some((p) => !p.missing)) return false
  const current = s.slides[request.slide]?.slots[request.index]
  return !current || !s.photos.find((p) => p.id === current.photoId)?.missing
}

// Whether the library tray is on screen: a request the library should answer falls back to the file dialog
// when no tray showed up for it (its slot's bar isn't drawn).
let trayShown = false
export const trayIsShown = () => trayShown
export const setTrayShown = (shown: boolean) => {
  trayShown = shown
}
