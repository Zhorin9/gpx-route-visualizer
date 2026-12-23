import { useState } from 'react'
import { Circle, Group, Line } from 'react-konva'
import type Konva from 'konva'
import SlideBox from '../../core/canvas/SlideBox'
import { CHROME_ACCENT, SELECTION_OUTLINE } from '../../core/canvas/chrome'
import { useSlideIndex } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { UI_ONLY } from '../../utils/exportImage'
import { elementNodeId } from '../../utils/exportElement'
import { arrowPath, bendFromHandle, bendHandle } from './geometry'
import { arrowKind, type ArrowNode } from '../../core/model/arrow'

const HANDLE_R = 11

// Drawn from the arrow's own points (deterministic, see geometry.ts). The shaft drags the whole arrow;
// the handles, shown when selected, move one end or bend it. Edits are committed on drag end, one undo step each.
export default function ArrowDrawing({ arrow }: { arrow: ArrowNode }) {
  const select = useAppStore((s) => s.select)
  const update = useAppStore((s) => s.updateArrow)
  const selected = useAppStore((s) => s.selection?.kind === 'element' && s.selection.element === arrowKind(arrow.id))
  const [preview, setPreview] = useState<ArrowNode | null>(null)
  const shown = preview ?? arrow
  const path = arrowPath(shown)
  const slide = useSlideIndex(arrow.slide)
  const kind = arrowKind(arrow.id)
  const [bx, by] = bendHandle(shown)

  const style = {
    stroke: shown.color,
    strokeWidth: shown.width,
    lineCap: 'round' as const,
    lineJoin: 'round' as const,
    opacity: shown.opacity,
    dash: shown.dashed ? [shown.width * 2.2, shown.width * 1.6] : undefined,
    hitStrokeWidth: 28,
    tension: 0,
    perfectDrawEnabled: false,
  }

  function commitMove(e: Konva.KonvaEventObject<DragEvent>) {
    const dx = e.target.x()
    const dy = e.target.y()
    e.target.position({ x: 0, y: 0 })
    if (dx === 0 && dy === 0) return
    update(arrow.id, { x1: arrow.x1 + dx, y1: arrow.y1 + dy, x2: arrow.x2 + dx, y2: arrow.y2 + dy })
  }

  const handle = (x: number, y: number, key: string, onMove: (x: number, y: number) => ArrowNode, onEnd: (x: number, y: number) => void) => (
    <Circle
      key={key}
      name={UI_ONLY}
      x={x}
      y={y}
      radius={HANDLE_R}
      fill="#ffffff"
      stroke={CHROME_ACCENT}
      strokeWidth={2.5}
      strokeScaleEnabled={false}
      draggable
      onDragStart={(e) => (e.cancelBubble = true)}
      onDragMove={(e) => {
        e.cancelBubble = true
        setPreview(onMove(e.target.x(), e.target.y()))
      }}
      onDragEnd={(e) => {
        e.cancelBubble = true
        onEnd(e.target.x(), e.target.y())
        setPreview(null)
      }}
    />
  )

  return (
    <SlideBox slide={slide} id={elementNodeId({ kind: 'element', element: kind })}>
      <Group
        onMouseDown={() => select({ kind: 'element', element: kind })}
        onTouchStart={() => select({ kind: 'element', element: kind })}
      >
        <Group draggable onDragEnd={commitMove}>
          <Line points={path.line} {...style} />
          {path.head.map((points, i) => (
            <Line key={i} points={points} {...style} />
          ))}
        </Group>
        {selected && (
          <Group>
            <Line name={UI_ONLY} points={[shown.x1, shown.y1, shown.x2, shown.y2]} stroke={CHROME_ACCENT} {...SELECTION_OUTLINE} listening={false} strokeWidth={2} />
            {handle(
              shown.x1,
              shown.y1,
              'start',
              (x, y) => ({ ...arrow, x1: x, y1: y }),
              (x, y) => update(arrow.id, { x1: x, y1: y }),
            )}
            {handle(
              shown.x2,
              shown.y2,
              'end',
              (x, y) => ({ ...arrow, x2: x, y2: y }),
              (x, y) => update(arrow.id, { x2: x, y2: y }),
            )}
            {handle(
              bx,
              by,
              'bend',
              (x, y) => ({ ...arrow, bend: bendFromHandle(arrow, x, y) }),
              (x, y) => update(arrow.id, { bend: bendFromHandle(arrow, x, y) }),
            )}
          </Group>
        )}
      </Group>
    </SlideBox>
  )
}
