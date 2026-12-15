import { Group, Rect, Shape } from 'react-konva'
import type Konva from 'konva'
import SlideBox from '../../components/SlideBox'
import { CHROME_ACCENT, SELECTION_OUTLINE } from '../../core/canvas/chrome'
import { useSlideAt } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { UI_ONLY } from '../../utils/exportImage'
import { elementNodeId } from '../../utils/exportElement'
import { drawingCentre, markerKind, strokeFont, type MarkerDrawing as Drawing, type MarkerStroke } from './model'
import { paintStroke, strokeOutline } from './outline'
import { strokeNodeId } from './hooks'

// Around a thin stroke the pointer still finds it: the outline is widened by this much for hits, in frame pixels.
const HIT_WIDTH = 28
const HIT_PX = 18
const OUTLINE_PAD = 10

function Stroke({ drawing, stroke, selected, listening }: { drawing: Drawing; stroke: MarkerStroke; selected: boolean; listening: boolean }) {
  const selectStroke = useAppStore((s) => s.selectMarkerStroke)
  const move = useAppStore((s) => s.moveMarkerStroke)
  const font = strokeFont(stroke, drawing)
  const outline = strokeOutline(stroke, font)
  if (!outline) return null

  // Moved by the group while dragged; the points change once, on release, as one undo step.
  function commitMove(e: Konva.KonvaEventObject<DragEvent>) {
    const dx = e.target.x()
    const dy = e.target.y()
    e.target.position({ x: 0, y: 0 })
    move(drawing.id, stroke.id, dx, dy)
  }

  const pick = () => selectStroke(drawing.id, stroke.id)
  const { box } = outline
  return (
    <Group id={strokeNodeId(drawing.id, stroke.id)} draggable={listening} listening={listening} onMouseDown={pick} onTouchStart={pick} onDragEnd={commitMove}>
      {/* Placed and sized to the stroke's box, so the card knows where it is (the bars over it, a PNG of it);
          the outline is drawn in frame coordinates, so the box's corner is taken off again. */}
      <Shape
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        perfectDrawEnabled={false}
        sceneFunc={(context) => {
          context._context.translate(-box.x, -box.y)
          paintStroke(context._context, stroke, font, outline)
        }}
        hitFunc={(context, shape) => {
          const ctx = context._context
          ctx.translate(-box.x, -box.y)
          ctx.fillStyle = shape.colorKey
          ctx.strokeStyle = shape.colorKey
          // At least HIT_PX on screen, however far the card is zoomed out.
          const { a, b } = ctx.getTransform()
          ctx.lineWidth = Math.max(HIT_WIDTH, HIT_PX / (Math.hypot(a, b) || 1))
          ctx.lineJoin = 'round'
          ctx.fill(outline.path)
          ctx.stroke(outline.path)
        }}
      />
      {selected && (
        <Rect
          name={UI_ONLY}
          x={box.x - OUTLINE_PAD}
          y={box.y - OUTLINE_PAD}
          width={box.w + OUTLINE_PAD * 2}
          height={box.h + OUTLINE_PAD * 2}
          stroke={CHROME_ACCENT}
          {...SELECTION_OUTLINE}
        />
      )}
    </Group>
  )
}

// One drawing: its strokes in order, each its own shape. The drawing is one layer of the card; a stroke picked on
// the card can be dragged, and is outlined while selected. While drawing, the strokes take no pointer: the pen does.
export default function MarkerDrawing({ drawing }: { drawing: Drawing }) {
  const kind = markerKind(drawing.id)
  const slide = useSlideAt(drawingCentre(drawing)?.x ?? 0)
  const penDown = useAppStore((s) => s.markerMode != null)
  const picked = useAppStore((s) => (s.selection?.kind === 'element' && s.selection.element === kind && s.markerStroke?.drawing === drawing.id ? s.markerStroke.stroke : null))
  return (
    <SlideBox slide={slide} id={elementNodeId({ kind: 'element', element: kind })}>
      {drawing.strokes.map((stroke) => (
        <Stroke key={stroke.id} drawing={drawing} stroke={stroke} selected={picked === stroke.id} listening={!penDown} />
      ))}
    </SlideBox>
  )
}
