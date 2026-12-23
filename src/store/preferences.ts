import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { StyleTemplate, TemplateParts } from '../types'
import type { EditorPlacement, SheetMapMode } from './types'

// How a person likes to work, the same in every project: no part of a document, of undo or of a saved project.
export interface Preferences {
  previewBackdrop: string
  // The map of the route's area under the preview: never exported.
  sheetMap: SheetMapMode
  editorPlacement: EditorPlacement
  showSafeZones: boolean
  customTemplates: StyleTemplate[]
  // The parts "Tylko…" applies.
  templateParts: TemplateParts
  styleNewElements: boolean
  recentTemplates: string[]
  favoriteTemplates: string[]
}

const DEFAULTS: Preferences = {
  previewBackdrop: 'checkerboard',
  sheetMap: 'dim',
  editorPlacement: 'auto',
  showSafeZones: true,
  customTemplates: [],
  templateParts: { fonts: true, route: true, frame: true, colors: true, layout: false, points: true, effects: true, photo: false },
  styleNewElements: true,
  recentTemplates: [],
  favoriteTemplates: [],
}

export const usePreferences = create<Preferences>()(
  persist((): Preferences => DEFAULTS, {
    name: 'gpxVisualizer.store',
    version: 4,
    // The key also held the last look once; only what belongs here is read back.
    merge: (persisted, current) => {
      const saved = (persisted ?? {}) as Partial<Preferences>
      const own = Object.fromEntries(Object.keys(DEFAULTS).flatMap((key) => (key in saved ? [[key, saved[key as keyof Preferences]]] : [])))
      return { ...current, ...own, templateParts: { ...current.templateParts, ...saved.templateParts } }
    },
  }),
)

export const setPreferences = (patch: Partial<Preferences>) => usePreferences.setState(patch)

const RECENT_LIMIT = 6

export const rememberTemplate = (id: string) =>
  usePreferences.setState((p) => ({ recentTemplates: [id, ...p.recentTemplates.filter((other) => other !== id)].slice(0, RECENT_LIMIT) }))

export const toggleFavoriteTemplate = (id: string) =>
  usePreferences.setState((p) => ({ favoriteTemplates: p.favoriteTemplates.includes(id) ? p.favoriteTemplates.filter((f) => f !== id) : [...p.favoriteTemplates, id] }))

export const deleteTemplate = (id: string) => usePreferences.setState((p) => ({ customTemplates: p.customTemplates.filter((t) => t.id !== id) }))
