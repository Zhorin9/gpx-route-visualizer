import { useEffect } from 'react'
import { settlePending } from '../store/pendingChange'
import { useAppStore } from '../store/useAppStore'
import { clamp } from '../utils/math'
import { distanceToKm } from '../core/units'
import { moveSelectedLayer } from '../core/canvas/moveLayer'

function isEditingField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

export default function useKeyboardShortcuts(): void {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (isEditingField(e.target)) return
      settlePending()
      const s = useAppStore.getState()
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()

      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) s.redo()
        else s.undo()
        return
      }
      if (mod && (e.code === 'BracketRight' || e.code === 'BracketLeft') && s.selection) {
        e.preventDefault()
        const up = e.code === 'BracketRight'
        moveSelectedLayer(e.shiftKey ? (up ? 'front' : 'back') : up ? 'up' : 'down')
        return
      }
      if (mod && key === 'y') {
        e.preventDefault()
        s.redo()
        return
      }
      // A stroke picked within a drawing: Ctrl+D copies it, Delete removes only it.
      const stroke = s.selection?.kind === 'element' && s.markerStroke && s.selection.element === `marker:${s.markerStroke.drawing}` ? s.markerStroke : null
      if (stroke && mod && key === 'd') {
        e.preventDefault()
        s.duplicateMarkerStroke(stroke.drawing, stroke.stroke)
        return
      }
      if (stroke && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault()
        s.removeMarkerStroke(stroke.drawing, stroke.stroke)
        return
      }
      // A selected text or sticker: Ctrl+D copies it beside itself.
      if (mod && key === 'd' && s.selection?.kind === 'text') {
        e.preventDefault()
        s.duplicateText(s.selection.id)
        return
      }
      // In a series, with nothing selected on the frame: arrows walk the strip, Delete removes
      // the slide, Ctrl+D duplicates it.
      const series = s.carouselKind === 'slides' && s.slides.length > 1
      const slide = Math.min(s.activeSlide, s.slides.length - 1)
      if (series && !s.selection) {
        if (mod && key === 'd') {
          e.preventDefault()
          s.duplicateSlide(slide)
          return
        }
        if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(e.target as HTMLElement).closest?.('[role="tablist"], [role="radiogroup"], input')) {
          e.preventDefault()
          s.setActiveSlide(clamp(slide + (e.key === 'ArrowLeft' ? -1 : 1), 0, s.slides.length - 1))
          return
        }
        // With a day open Delete reads as "this day", not the whole slide.
        if (e.key === 'Delete' && slide > 0 && !s.markerMode && !(s.openDay && s.activeTab === 'days')) {
          e.preventDefault()
          s.removeSlide(slide)
          return
        }
      }
      if (e.key === 'Escape') {
        if (s.markerMode) s.endMarker()
        else if (s.templatePreview) s.endPreview()
        else if (s.addingWaypoint) s.setAddingWaypoint(false)
        else if (s.routeEditable) s.setRouteEditable(false)
        else if (s.openDay && s.activeTab === 'days' && !s.selection) s.setOpenDay(null)
        else s.select(null)
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.selection) {
        e.preventDefault()
        s.deleteSelection()
        return
      }
      const arrow = ARROWS[e.key]
      // A selected place: ←/→ move it along the route (0.1, with Shift 1 of the project's unit); with Alt they move its label.
      if (arrow && arrow[0] && !e.altKey && s.selection?.kind === 'waypoint') {
        e.preventDefault()
        s.stepWaypoint(s.selection.id, arrow[0] * distanceToKm(e.shiftKey ? 1 : 0.1, s.statsContent.units))
        return
      }
      if (arrow && s.selection) {
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        s.nudgeSelection(arrow[0] * step, arrow[1] * step)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
}
