import type { ArrowNode } from './arrow'

type Size = { w: number; h: number }

export function moveArrow(arrow: ArrowNode, dx: number, dy: number): ArrowNode {
  return dx === 0 && dy === 0 ? arrow : { ...arrow, x1: arrow.x1 + dx, y1: arrow.y1 + dy, x2: arrow.x2 + dx, y2: arrow.y2 + dy }
}

// Into another format: every point keeps its place relative to the slide, and a round trip brings the arrow back.
export function rescaleArrows(arrows: ArrowNode[], from: Size, to: Size): ArrowNode[] {
  if (from.w === to.w && from.h === to.h) return arrows
  const sx = to.w / from.w
  const sy = to.h / from.h
  return arrows.map((a) => ({ ...a, x1: a.x1 * sx, y1: a.y1 * sy, x2: a.x2 * sx, y2: a.y2 * sy }))
}
