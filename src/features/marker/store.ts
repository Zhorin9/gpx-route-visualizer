import { FORMATS } from '../../core/formats/registry'
import { nextId } from '../../store/defaults'
import { dropElement, selected } from '../../store/elements'
import { settled } from '../../core/model/place'
import type { SliceContext } from '../../store/types'
import type { SlideId, TextNode } from '../../types'
import { defaultFontForSlide, drawingCentre, isHandFont, markerKind, movePoints, type MarkerDrawing, type MarkerStroke, type PenSettings } from '../../core/model/marker'
import { markerPenPref, setMarkerPenPref } from './penPref'

export interface MarkerSlice {
  // Drawing with the marker on a slide: the pointer draws on the card. Outside the history.
  // A font picked before the slide has a drawing waits here for the first stroke.
  markerMode: { slide: number; font?: string } | null
  // The pen in hand, kept between sessions.
  pen: PenSettings
  // The stroke picked within a selected drawing.
  markerStroke: { drawing: number; stroke: number } | null
  startMarker: (slide?: number) => void
  endMarker: () => void
  setMarkerModeFont: (font: string) => void
  setPen: (patch: Partial<PenSettings>) => void
  selectMarkerStroke: (drawing: number, stroke: number | null) => void
  // A stroke on the given slide's drawing (made with its first stroke), one undo step; the drawing's id.
  addMarkerStroke: (slide: SlideId, stroke: Omit<MarkerStroke, 'id' | 'font'>) => number
  updateMarkerStroke: (drawing: number, stroke: number, patch: Partial<Pick<MarkerStroke, 'pen' | 'color' | 'size'>>) => void
  moveMarkerStroke: (drawing: number, stroke: number, dx: number, dy: number) => void
  // Within the drawing only: the drawing is one layer.
  reorderMarkerStroke: (drawing: number, stroke: number, to: 'front' | 'back') => void
  // A copy 30 px right and down, selected.
  duplicateMarkerStroke: (drawing: number, stroke: number) => void
  // The drawing goes with its last stroke.
  removeMarkerStroke: (drawing: number, stroke: number) => void
  // The drawing's font and the handwritten texts of its slide (not the title), in one step.
  setMarkerFont: (drawing: number, font: string) => void
  setMarkerLinked: (drawing: number, linked: boolean) => void
  removeMarker: (drawing: number) => void
}

const STROKE_SHIFT = 30

// Every drawing gesture is a step of its own, even two quick strokes in a row.
let gesture = 0

// The handwritten texts of a slide (not the title, not icons) in the drawing's font: the ring and the note look like one pen.
const restyledTexts = (texts: TextNode[], slide: SlideId, font: string): TextNode[] =>
  texts.map((t) => (t.role !== 'title' && !t.icon && t.slide === slide && isHandFont(t.fontFamily) && t.fontFamily !== font ? { ...t, fontFamily: font } : t))

function withStrokes(markers: MarkerDrawing[], id: number, change: (strokes: MarkerDrawing['strokes']) => MarkerDrawing['strokes']): MarkerDrawing[] {
  return markers.map((d) => (d.id === id ? { ...d, strokes: change(d.strokes) } : d))
}

export function createMarkerSlice({ set, get, commit }: SliceContext): MarkerSlice {
  return {
    markerMode: null,
    pen: markerPenPref(),
    markerStroke: null,
    // Draws on the slide in view; the pen bar and the panel take over until Esc or Gotowe.
    startMarker: (slide) => {
      get().keepPreview()
      set((s) => ({
        markerMode: { slide: slide ?? Math.min(s.activeSlide, s.slides.length - 1) },
        activeSlide: slide ?? s.activeSlide,
        selection: null,
        markerStroke: null,
        addingWaypoint: false,
        routeEditable: false,
        activeTab: 'texts',
      }))
    },
    endMarker: () => set({ markerMode: null }),
    setMarkerModeFont: (font) => set((s) => (s.markerMode ? { markerMode: { ...s.markerMode, font } } : {})),
    setPen: (patch) =>
      set((s) => {
        const pen = { ...s.pen, ...patch }
        setMarkerPenPref(pen)
        return { pen }
      }),
    selectMarkerStroke: (drawing, stroke) => {
      get().select({ kind: 'element', element: `marker:${drawing}` })
      set({ markerStroke: stroke == null ? null : { drawing, stroke } })
    },
    addMarkerStroke: (slide, stroke) => {
      const s = get()
      const existing = s.markers.find((d) => d.strokes.length && d.slide === slide)
      // A font picked before the first stroke goes to the new drawing and its slide's texts.
      const picked = existing ? undefined : s.markerMode?.font
      const drawing: MarkerDrawing = existing ?? { id: nextId(s.markers), slide, strokes: [], font: picked ?? defaultFontForSlide(s.texts, slide), linked: true }
      const added = { ...stroke, id: nextId(drawing.strokes), font: drawing.font }
      const next = { ...drawing, strokes: [...drawing.strokes, added] }
      commit(`marker:stroke:${++gesture}`, {
        markers: existing ? s.markers.map((d) => (d.id === drawing.id ? next : d)) : [...s.markers, next],
        ...(picked ? { texts: restyledTexts(s.texts, slide, picked) } : null),
      })
      return drawing.id
    },
    updateMarkerStroke: (drawing, stroke, patch) =>
      commit(`marker:${drawing}:${stroke}:${Object.keys(patch).join()}`, (s) => ({
        markers: withStrokes(s.markers, drawing, (strokes) => strokes.map((st) => (st.id === stroke ? { ...st, ...patch } : st))),
      })),
    moveMarkerStroke: (drawing, stroke, dx, dy) => {
      const s = get()
      const target = s.markers.find((d) => d.id === drawing)
      if (!target || (dx === 0 && dy === 0)) return
      const moved = (by: number) => ({ ...target, strokes: target.strokes.map((st) => (st.id === stroke ? { ...st, points: movePoints(st.points, by, dy) } : st)) })
      // The drawing stays on its slide (one per slide): a stroke dragged past the border stops where the middle of
      // the drawing would cross it.
      const strays = (by: number) => {
        const next = moved(by)
        return settled(next, drawingCentre(next)?.x ?? 0, s.slides, FORMATS[s.aspectKey].w, (d) => d) !== next
      }
      let x = dx
      if (strays(x)) {
        let lo = 0
        for (let i = 0; i < 24; i++) {
          const mid = (lo + x) / 2
          if (strays(mid)) x = mid
          else lo = mid
        }
        x = lo
      }
      if (x === 0 && dy === 0) return
      const next = moved(x)
      commit(`marker:move:${++gesture}`, { markers: s.markers.map((d) => (d.id === drawing ? next : d)) })
    },
    reorderMarkerStroke: (drawing, stroke, to) =>
      commit(`marker:order:${++gesture}`, (s) => ({
        markers: withStrokes(s.markers, drawing, (strokes) => {
          const picked = strokes.find((st) => st.id === stroke)
          if (!picked) return strokes
          const rest = strokes.filter((st) => st !== picked)
          return to === 'front' ? [...rest, picked] : [picked, ...rest]
        }),
      })),
    duplicateMarkerStroke: (drawing, stroke) => {
      const s = get()
      const source = s.markers.find((d) => d.id === drawing)?.strokes.find((st) => st.id === stroke)
      if (!source) return
      const id = nextId(s.markers.find((d) => d.id === drawing)!.strokes)
      commit(`marker:add:${++gesture}`, {
        markers: withStrokes(s.markers, drawing, (strokes) => [...strokes, { ...source, id, points: movePoints(source.points, STROKE_SHIFT, STROKE_SHIFT) }]),
        ...selected(markerKind(drawing)),
        markerStroke: { drawing, stroke: id },
      })
    },
    removeMarkerStroke: (drawing, stroke) => {
      // A stroke already gone (an undo took it) leaves no empty step behind.
      if (!get().markers.some((d) => d.id === drawing && d.strokes.some((st) => st.id === stroke))) return
      commit('marker:remove', (s) => {
        const target = s.markers.find((d) => d.id === drawing)
        if (!target) return {}
        const strokes = target.strokes.filter((st) => st.id !== stroke)
        if (strokes.length) return { markers: s.markers.map((d) => (d.id === drawing ? { ...d, strokes } : d)), markerStroke: null }
        return { markers: s.markers.filter((d) => d.id !== drawing), markerStroke: null, ...dropElement(s, markerKind(drawing)) }
      })
    },
    setMarkerFont: (drawing, font) =>
      commit(`marker:font:${++gesture}`, (s) => {
        const target = s.markers.find((d) => d.id === drawing)
        if (!target) return {}
        return {
          markers: s.markers.map((d) => (d.id === drawing ? { ...d, font } : d)),
          texts: restyledTexts(s.texts, target.slide, font),
        }
      }),
    setMarkerLinked: (drawing, linked) => commit(`marker:linked:${++gesture}`, (s) => ({ markers: s.markers.map((d) => (d.id === drawing ? { ...d, linked } : d)) })),
    removeMarker: (drawing) => commit('marker:remove', (s) => ({ markers: s.markers.filter((d) => d.id !== drawing), markerStroke: null, ...dropElement(s, markerKind(drawing)) })),
  }
}
