import { Group, Line } from 'react-konva'
import { badgeOutline } from '../utils/badge'
import { measureTextWidth } from '../utils/measureText'
import { STICKER_INK } from '../utils/sticker'
import type { BadgeShape, TextBadge } from '../types'

export interface BadgeBackProps {
  badge: TextBadge
  color: string
  text: string
  // The text's own placement and look, so the badge sits under its letters.
  x: number
  y: number
  rotation: number
  opacity: number
  fontSize: number
  fontFamily: string
  fontStyle: string
  letterSpacing: number
  // A title is laid out across this width, centred.
  width?: number
}

// A badge shape around a w × h box centred on (cx, cy): a hard ink shadow, then the shape in its colour with an ink outline.
// `scale` is the size the shadow and the outline follow: a text's font size, an icon's half width.
export function BadgeShapeLines({ shape, color, w, h, cx, cy, scale }: { shape: BadgeShape; color: string; w: number; h: number; cx: number; cy: number; scale: number }) {
  const points = badgeOutline(shape, w, h)
  const shadow = scale * 0.12
  return (
    <>
      <Line points={points} closed x={cx + shadow} y={cy + shadow} fill={STICKER_INK} listening={false} perfectDrawEnabled={false} />
      <Line points={points} closed x={cx} y={cy} fill={color} stroke={STICKER_INK} strokeWidth={Math.max(2, scale * 0.08)} lineJoin="round" listening={false} perfectDrawEnabled={false} />
    </>
  )
}

// The shape under a badge's text.
export default function BadgeBack({ badge, color, text, x, y, rotation, opacity, fontSize, fontFamily, fontStyle, letterSpacing, width }: BadgeBackProps) {
  const lines = text.split('\n')
  const w = Math.max(...lines.map((line) => measureTextWidth(line, fontFamily, fontSize, fontStyle) + letterSpacing * line.length))
  const h = lines.length * fontSize
  return (
    <Group x={x} y={y} rotation={rotation} opacity={opacity} listening={false}>
      <BadgeShapeLines shape={badge.shape} color={color} w={w} h={h} cx={(width ?? w) / 2} cy={h / 2} scale={fontSize} />
    </Group>
  )
}
