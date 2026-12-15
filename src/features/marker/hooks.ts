import { useAppStore } from '../../store/useAppStore'
import { elementNodeId } from '../../utils/exportElement'
import { markerIdOf, markerKind } from './model'

export const strokeNodeId = (drawing: number, stroke: number) => `${elementNodeId({ kind: 'element', element: markerKind(drawing) })}-stroke-${stroke}`

// Whether the marker takes the whole of Teksty: while drawing, or with a stroke picked.
export function useMarkerTakesPanel(): boolean {
  return useAppStore((s) => s.markerMode != null || (s.selection?.kind === 'element' && s.markerStroke != null && markerIdOf(s.selection.element) === s.markerStroke.drawing))
}
