import { useSyncExternalStore } from 'react'
import type { CutoutMask } from './mask'

// Masks are the result of a computation, not an edit: they live outside the document, so they stay out of undo,
// templates and saved projects (like the photos themselves).
export type CutoutState = { status: 'running'; progress: number | null } | { status: 'error' }

let masks = new Map<number, CutoutMask>()
let states = new Map<number, CutoutState>()
const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
const notify = () => listeners.forEach((listener) => listener())

// The slot whose photo is being dragged right now, with where it is: its cutout follows before the offset is saved.
export type LivePan = { slide: number; index: number; offsetX: number; offsetY: number }
let livePan: LivePan | null = null
// Its own listeners: a drag moves it on every pixel, and only the cutouts follow it.
const panListeners = new Set<() => void>()
const subscribePan = (listener: () => void) => {
  panListeners.add(listener)
  return () => panListeners.delete(listener)
}

export function setLivePan(next: LivePan | null) {
  if (next === livePan) return
  livePan = next
  panListeners.forEach((listener) => listener())
}

// Ends a drag of this slot that never finished (the slot went away mid-drag, an undo), so its cutout goes back to the saved offset.
export function endLivePan(slide: number, index: number) {
  if (livePan?.slide === slide && livePan.index === index) setLivePan(null)
}

export const useLivePan = () => useSyncExternalStore(subscribePan, () => livePan)

export const maskOf = (photoId: number) => masks.get(photoId)

export function setMask(photoId: number, mask: CutoutMask) {
  masks = new Map(masks).set(photoId, mask)
  notify()
}

export function setState(photoId: number, state: CutoutState | null) {
  states = new Map(states)
  if (state) states.set(photoId, state)
  else states.delete(photoId)
  notify()
}

export function dropMasksExcept(photoIds: Set<number>) {
  if (![...masks.keys()].some((id) => !photoIds.has(id))) return
  masks = new Map([...masks].filter(([id]) => photoIds.has(id)))
  notify()
}

export const dropMask = (photoId: number) => dropMasksExcept(new Set([...masks.keys()].filter((id) => id !== photoId)))

export const useCutoutMask = (photoId: number | undefined) => useSyncExternalStore(subscribe, () => (photoId == null ? undefined : masks.get(photoId)))
export const useCutoutState = (photoId: number | undefined) => useSyncExternalStore(subscribe, () => (photoId == null ? undefined : states.get(photoId)))
export const useMaskedPhotoIds = () => useSyncExternalStore(subscribe, () => masks)
