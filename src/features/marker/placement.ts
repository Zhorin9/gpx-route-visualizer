import { drawingCentre, moveDrawing, type MarkerDrawing } from './model'

type Size = { w: number; h: number }

// Runs a rule written for texts (which move by their x) on drawings: the drawing's centre decides, and every
// point moves by the same shift, so a stroke across a slide border never splits. A drawing the rule drops is dropped.
export function markersAsTexts(markers: MarkerDrawing[], rule: <T extends { x: number }>(items: T[]) => T[]): MarkerDrawing[] {
  const items = markers.map((drawing) => {
    const x = drawingCentre(drawing)?.x ?? 0
    return { x, from: x, drawing }
  })
  return rule(items).map(({ x, from, drawing }) => moveDrawing(drawing, x - from, 0))
}

// Into another format, as arrows: every point keeps its place relative to its slide.
export function rescaleMarkers(markers: MarkerDrawing[], from: Size, to: Size): MarkerDrawing[] {
  if (from.w === to.w && from.h === to.h) return markers
  const sx = to.w / from.w
  const sy = to.h / from.h
  return markers.map((d) => ({ ...d, strokes: d.strokes.map((s) => ({ ...s, points: s.points.map(([x, y, p]) => [x * sx, y * sy, p] as [number, number, number]) })) }))
}
