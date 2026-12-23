import type { MarkerDrawing } from './marker'

type Size = { w: number; h: number }

// Into another format, as arrows: every point keeps its place relative to its slide.
export function rescaleMarkers(markers: MarkerDrawing[], from: Size, to: Size): MarkerDrawing[] {
  if (from.w === to.w && from.h === to.h) return markers
  const sx = to.w / from.w
  const sy = to.h / from.h
  return markers.map((d) => ({ ...d, strokes: d.strokes.map((s) => ({ ...s, points: s.points.map(([x, y, p]) => [x * sx, y * sy, p] as [number, number, number]) })) }))
}
