import { Group, Rect } from 'react-konva'
import { useLayerAnimation } from '../../core/animation/layers'
import { CHROME_ACCENT, SELECTION_OUTLINE } from '../../core/canvas/chrome'
import { SNAP_TARGET, snapDragEnd, snapDragMove } from '../../core/canvas/snapDrag'
import { useSlideIndex, useStickerColor } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { UI_ONLY } from '../../utils/exportImage'
import SlideBox from '../../core/canvas/SlideBox'
import { elementNodeId } from '../../utils/exportElement'
import IconGlyph from './IconGlyph'
import useIconLook from './useIconLook'
import { BadgeShapeLines } from '../BadgeBack'
import { badgeOutline } from '../../utils/badge'
import type { TextNode } from '../../types'

const PAD = 8
// The box a shape rings, as shares of the icon's width. badgeOutline pads a box's height more than its width,
// so the box is a little flatter than square: a circle then comes out round, just around the drawing.
const BADGE_W = 0.74
const BADGE_H = BADGE_W * (1.08 / 1.25)

// A text whose glyphs are an icon: x and y are its centre, fontSize its width.
export default function LooseIcon({ node }: { node: TextNode }) {
  const selected = useAppStore((s) => s.selection?.kind === 'text' && s.selection.id === node.id)
  const select = useAppStore((s) => s.select)
  const updateText = useAppStore((s) => s.updateText)
  const animation = useLayerAnimation('header')
  const slide = useSlideIndex(node.slide)
  const sticker = useStickerColor(slide)
  const color = sticker ?? node.color
  const { finish, paper } = useIconLook()
  if (!node.icon) return null
  const size = node.fontSize
  const [bw, bh] = [size * BADGE_W, size * BADGE_H]
  // With a shape the element reaches as far as the shape does: clicks and the selection frame follow it.
  const outline = node.badge ? badgeOutline(node.badge.shape, bw, bh) : []
  const halfW = Math.max(size / 2, ...outline.filter((_, i) => i % 2 === 0).map(Math.abs))
  const halfH = Math.max(size / 2, ...outline.filter((_, i) => i % 2 === 1).map(Math.abs))
  const onSelect = () => select({ kind: 'text', id: node.id })

  return (
    <SlideBox slide={slide} id={elementNodeId({ kind: 'text', id: node.id })}>
      <Group
        x={node.x}
        y={node.y + animation.offsetY}
        rotation={node.rotation}
        opacity={node.opacity * animation.opacity}
        name={SNAP_TARGET}
        draggable
        onMouseDown={onSelect}
        onTouchStart={onSelect}
        onDragMove={snapDragMove}
        onDragEnd={(e) => {
          snapDragEnd(e)
          updateText(node.id, { x: e.target.x(), y: e.target.y() - animation.offsetY })
        }}
      >
        {/* Catches clicks between the strokes. */}
        <Rect x={-halfW} y={-halfH} width={halfW * 2} height={halfH * 2} fill="transparent" />
        {node.badge && <BadgeShapeLines shape={node.badge.shape} color={sticker ?? node.badge.color} w={bw} h={bh} cx={0} cy={0} scale={size * 0.5} />}
        <IconGlyph icon={node.icon} size={size} finish={finish} color={color} paper={paper} />
        {selected && <Rect name={UI_ONLY} x={-halfW - PAD} y={-halfH - PAD} width={(halfW + PAD) * 2} height={(halfH + PAD) * 2} stroke={CHROME_ACCENT} {...SELECTION_OUTLINE} />}
      </Group>
    </SlideBox>
  )
}
