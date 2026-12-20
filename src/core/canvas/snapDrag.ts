import Konva from 'konva'
import { useAppStore } from '../../store/useAppStore'
import { FORMATS } from '../formats/registry'
import { UI_ONLY } from '../../utils/exportImage'
import { slideBox } from '../../utils/wrappers'
import { CHROME_ACCENT } from './chrome'
import { snapBox, type Box } from './snap'
import { clamp } from '../../utils/math'

// Name of a draggable node others line up with; a child named SNAP_BOX, if any, stands for its bounds.
export const SNAP_TARGET = 'snap-target'
export const SNAP_BOX = 'snap-box'
const GUIDE = 'snap-guide'
// Snap distance in screen pixels, whatever the preview scale.
const SNAP_PX = 6

function boxOf(node: Konva.Node): Box {
  const shape = node instanceof Konva.Container ? (node.findOne(`.${SNAP_BOX}`) ?? node) : node
  return shape.getClientRect({ relativeTo: node.getStage() ?? undefined, skipShadow: true })
}

function clearGuides(stage: Konva.Stage) {
  stage.find(`.${GUIDE}`).forEach((guide) => guide.destroy())
}

// The boxes of what a person reads or placed on one slide (texts, stop labels, icons), in that slide's own
// coordinates. Helpers drawn only in the editor are left out.
export function targetsOnSlide(index: number, w: number): Box[] {
  const stage = Konva.stages.find((s) => s.findOne(`.${SNAP_TARGET}`))
  if (!stage) return []
  return stage
    .find((n: Konva.Node) => n.isVisible() && (n.hasName(SNAP_TARGET) || n.getClassName() === 'Text' || n.draggable()))
    .filter((n) => !n.hasName(UI_ONLY) && !n.findAncestor(`.${UI_ONLY}`))
    .map((n) => n.getClientRect({ relativeTo: stage, skipShadow: true }))
    .filter((b) => b.x + b.width / 2 >= index * w && b.x + b.width / 2 < (index + 1) * w)
    .map((b) => ({ ...b, x: b.x - index * w }))
}

// Alt drags freely.
export function snapDragMove(e: Konva.KonvaEventObject<DragEvent>) {
  const node = e.target
  const stage = node.getStage()
  const layer = node.getLayer()
  if (node !== e.currentTarget || !stage || !layer) return
  clearGuides(stage)
  if (e.evt.altKey) return
  const state = useAppStore.getState()
  const { w, h } = FORMATS[state.aspectKey]
  const box = boxOf(node)
  const slide = clamp(Math.floor((box.x + box.width / 2) / w), 0, state.slides.length - 1)
  // Under a wrapper the frame to line up with is the content's box, and the node moves at its scale.
  const frame = slideBox(state, slide, w, h) ?? { x: 0, y: 0, w, h }
  const scale = (node.getParent()?.getAbsoluteScale().x ?? stage.scaleX()) / stage.scaleX()
  const others = stage.find(`.${SNAP_TARGET}`).filter((n) => n !== node && n.isVisible()).map(boxOf)
  const snap = snapBox(box, [{ x: slide * w + frame.x, y: frame.y, width: frame.w, height: frame.h }, ...others], SNAP_PX / stage.scaleX())
  node.position({ x: node.x() + snap.dx / scale, y: node.y() + snap.dy / scale })
  for (const points of snap.guides) {
    layer.add(new Konva.Line({ name: `${GUIDE} ${UI_ONLY}`, points, stroke: CHROME_ACCENT, strokeWidth: 1.5, strokeScaleEnabled: false, dash: [6, 4], listening: false }))
  }
}

export function snapDragEnd(e: Konva.KonvaEventObject<DragEvent>) {
  const stage = e.target.getStage()
  if (e.target === e.currentTarget && stage) clearGuides(stage)
}
