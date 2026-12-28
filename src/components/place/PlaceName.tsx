import { useRef } from 'react'
import { Group, Line, Text } from 'react-konva'
import type Konva from 'konva'
import useInlineTextEditor from '../../hooks/useInlineTextEditor'
import { useAppStore } from '../../store/useAppStore'
import { konvaFontStyle } from '../../utils/fonts'
import type { Waypoint } from '../../types'
import SelectionOutline from '../SelectionOutline'
import type { PlaceLayout } from './placeLayout'
import { RIDING_TURN } from '../../core/canvas/ridingText'
import { textShadow } from '../../core/canvas/shadows'
import { useClothHalo, useStickerColor, type ClothHalo } from '../../store/selectors'
import { STICKER_INK } from '../../utils/sticker'

const PRINT_INK = '#2b2620'
const RULE_GAP = 8

function writtenOnMarker(area: NonNullable<PlaceLayout['nameOnMarker']>, fontSize: number) {
  return {
    x: area.x,
    y: area.y,
    width: area.w,
    height: area.h,
    fontSize: Math.min(fontSize, area.h * 0.75),
    fill: PRINT_INK,
    align: 'center',
    verticalAlign: 'middle',
    wrap: 'none',
    ellipsis: true,
  }
}

// In a sticker style a name is written in its colour with a thick ink edge, as on the board.
function standingFree(waypoint: Waypoint, sticker: string | null, halo: ClothHalo | null) {
  if (sticker) return { fontSize: waypoint.fontSize, fill: sticker, stroke: STICKER_INK, strokeWidth: waypoint.fontSize * 0.18, lineJoin: 'round' as const, fillAfterStrokeEnabled: true }
  if (halo) return { fontSize: waypoint.fontSize, fill: waypoint.color, stroke: halo.color, strokeWidth: Math.max(8, waypoint.fontSize * 0.36), lineJoin: 'round' as const, fillAfterStrokeEnabled: true }
  return { fontSize: waypoint.fontSize, fill: waypoint.color, ...textShadow(waypoint.color), shadowEnabled: waypoint.shadowEnabled ?? true }
}

export default function PlaceName({ waypoint, layout, selected, riding = false }: { waypoint: Waypoint; layout: PlaceLayout; selected: boolean; riding?: boolean }) {
  const updateWaypoint = useAppStore((s) => s.updateWaypoint)
  const { hidden, edit } = useInlineTextEditor()
  const textRef = useRef<Konva.Text>(null)
  const area = layout.nameOnMarker
  const sticker = useStickerColor(0)
  const halo = useClothHalo(waypoint.color)

  function startEditing(e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) {
    edit(e.target as Konva.Text, { value: waypoint.text, onCommit: (text) => updateWaypoint(waypoint.id, { text }) })
  }

  return (
    <Group y={area?.top} rotation={area?.rotation ?? (riding ? RIDING_TURN : 0)}>
      {layout.underlined && <Line points={[0, -RULE_GAP, layout.name.w, -RULE_GAP]} stroke={waypoint.color} strokeWidth={1.5} listening={false} />}
      <Text
        ref={textRef}
        text={waypoint.text}
        fontFamily={waypoint.fontFamily}
        fontStyle={konvaFontStyle(waypoint.fontFamily)}
        {...(area ? writtenOnMarker(area, waypoint.fontSize) : standingFree(waypoint, sticker, halo))}
        perfectDrawEnabled={false}
        visible={!hidden}
        onDblClick={startEditing}
        onDblTap={startEditing}
      />
      <SelectionOutline targetRef={textRef} visible={selected && !hidden} />
    </Group>
  )
}
