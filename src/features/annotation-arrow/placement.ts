import type { ArrowNode } from './model'

type Size = { w: number; h: number }

export function moveArrow(arrow: ArrowNode, dx: number, dy: number): ArrowNode {
  return dx === 0 && dy === 0 ? arrow : { ...arrow, x1: arrow.x1 + dx, y1: arrow.y1 + dy, x2: arrow.x2 + dx, y2: arrow.y2 + dy }
}

// Runs a rule written for texts (which move by their x) on arrows: the start decides, both ends move with it.
// An arrow the rule drops is dropped.
export function asTexts(arrows: ArrowNode[], rule: <T extends { x: number }>(items: T[]) => T[]): ArrowNode[] {
  return rule(arrows.map((arrow) => ({ x: arrow.x1, arrow }))).map(({ x, arrow }) => moveArrow(arrow, x - arrow.x1, 0))
}

// Into another format: slides sit side by side, so scaling the ribbon keeps every point on its slide, at the
// same place relative to it; a round trip through formats brings the arrow back.
export function rescaleArrows(arrows: ArrowNode[], from: Size, to: Size): ArrowNode[] {
  if (from.w === to.w && from.h === to.h) return arrows
  const sx = to.w / from.w
  const sy = to.h / from.h
  return arrows.map((a) => ({ ...a, x1: a.x1 * sx, y1: a.y1 * sy, x2: a.x2 * sx, y2: a.y2 * sy }))
}
