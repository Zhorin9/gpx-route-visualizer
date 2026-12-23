import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { pickDocument } from '../../store/document'
import { useAppStore } from '../../store/useAppStore'
import { usePreferences } from '../../store/preferences'
import { lookChanged, templatePartsFor } from '../../store/slices/templatesSlice'
import type { StyleTemplate } from '../../types'

// Worked out again only when the document changes, not on every store update (playback, hover, selection).
export default function useLookChanged(template: StyleTemplate | undefined): boolean {
  const doc = useAppStore(useShallow(pickDocument))
  const activeSlide = useAppStore((s) => s.activeSlide)
  const templateParts = usePreferences((p) => p.templateParts)
  const photoOnlyParts = useAppStore((s) => s.photoOnlyParts)
  return useMemo(() => {
    if (!template) return false
    const s = { ...doc, activeSlide, photoOnlyParts }
    return lookChanged(s, template, templatePartsFor(s, template, templateParts))
  }, [doc, activeSlide, templateParts, photoOnlyParts, template])
}
