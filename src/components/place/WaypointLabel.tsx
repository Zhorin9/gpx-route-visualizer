import { useRef, useState } from 'react'
import { Circle, Group } from 'react-konva'
import type Konva from 'konva'
import { useAnimationPlaying, usePlacePhotoAnimation, usePointAnimation } from '../../core/animation/layers'
import { useAppStore } from '../../store/useAppStore'
import { useStickerColor } from '../../store/selectors'
import { STICKER_INK } from '../../utils/sticker'
import { applyTransform, invertTransform, nearestPointNear, pointAt } from '../../utils/geometry'
import type { RouteRange, RouteTransform, Waypoint } from '../../types'
import AnchorSymbol from './AnchorSymbol'
import LeaderLine from './LeaderLine'
import PinnedPhoto from './PinnedPhoto'
import PlaceName from './PlaceName'
import { iconLabel, placeLayout } from './placeLayout'
import { pointLook } from '../../utils/pointLook'
import LabelIcon from './LabelIcon'
import { offerClockSync } from './clockSync'

export interface WaypointLabelProps {
  waypoint: Waypoint
  // The projected track, in the route group's coordinates, and how that group sits on the frame.
  projected: ArrayLike<number>
  transform: RouteTransform
  range: RouteRange
}

// Stage pixels: a grip wider than the dot itself.
const GRIP_RADIUS = 28
// How far the pointer may stray from the route (stage pixels) before the search leaves the dot's own stretch.
const STRAY = 40

function setCursor(e: Konva.KonvaEventObject<Event>, cursor: string) {
  const stage = e.target.getStage()
  if (stage) stage.container().style.cursor = cursor
}

// Outside the route group, so the label moves with the route but its text stays upright.
export default function WaypointLabel({ waypoint, projected, transform, range }: WaypointLabelProps) {
  const photo = useAppStore((s) => s.photos.find((p) => p.id === waypoint.photoId))
  const pointStyle = useAppStore((s) => s.pointStyle)
  const selected = useAppStore((s) => s.selection?.kind === 'waypoint' && s.selection.id === waypoint.id)
  const select = useAppStore((s) => s.select)
  const updateWaypoint = useAppStore((s) => s.updateWaypoint)
  const animation = usePointAnimation(waypoint.trackPos)
  const photoOpacity = usePlacePhotoAnimation(waypoint.id) ?? animation.opacity
  const sticker = useStickerColor(0)
  const [dragged, setDragged] = useState<{ x: number; y: number } | null>(null)
  // Where the dot is while it is dragged; the store hears of it once, when it is let go.
  const [moving, setMoving] = useState<number | null>(null)
  const moveWaypoint = useAppStore((s) => s.moveWaypoint)
  const adding = useAppStore((s) => s.addingWaypoint)
  const routeEditable = useAppStore((s) => s.routeEditable)
  const playing = useAnimationPlaying()
  const riding = useAppStore((s) => s.routeTransform !== transform)
  const movable = !adding && !routeEditable && !playing
  const groupRef = useRef<Konva.Group>(null)
  // Konva's events can outrun React's render: the latest position, read without waiting for one.
  const movingRef = useRef<number | null>(null)

  const trackPos = moving ?? waypoint.trackPos
  const anchor = applyTransform(pointAt(projected, trackPos), transform)

  const layout = placeLayout(waypoint, photo, pointLook(waypoint, pointStyle))
  const labelIcon = iconLabel(waypoint)
  const offset = dragged ?? { x: waypoint.dx, y: waypoint.dy }
  const selectThis = () => select({ kind: 'waypoint', id: waypoint.id })

  function followPointer(e: Konva.KonvaEventObject<DragEvent>) {
    e.cancelBubble = true
    // Konva only follows the pointer; the dot itself stays on the route.
    e.target.position({ x: 0, y: 0 })
    const pointer = groupRef.current?.getParent()?.getRelativePointerPosition()
    if (!pointer) return
    const p = invertTransform(pointer, transform)
    const around = movingRef.current ?? waypoint.trackPos
    const hit = nearestPointNear(projected, p.x, p.y, around, STRAY / Math.abs(transform.scaleX || 1), range)
    if (!hit || hit.pos === around) return
    movingRef.current = hit.pos
    setMoving(hit.pos)
  }

  return (
    <Group ref={groupRef} x={anchor.x} y={anchor.y + animation.offsetY}>
      <Group opacity={animation.opacity}>
        <LeaderLine element={layout.leader} offset={offset} color={sticker ? STICKER_INK : waypoint.color} shadow={waypoint.shadowEnabled ?? true} />
      </Group>
      <Group
        opacity={animation.opacity}
        listening={movable}
        draggable={movable}
        onMouseDown={selectThis}
        onTouchStart={selectThis}
        onMouseEnter={(e) => setCursor(e, 'grab')}
        onMouseLeave={(e) => setCursor(e, '')}
        onDragStart={(e) => {
          e.cancelBubble = true
          setCursor(e, 'grabbing')
        }}
        onDragMove={followPointer}
        onDragEnd={(e) => {
          e.cancelBubble = true
          e.target.position({ x: 0, y: 0 })
          setCursor(e, 'grab')
          const pos = movingRef.current
          movingRef.current = null
          if (pos != null) {
            moveWaypoint(waypoint.id, pos)
            // A photo set down by hand where it was taken can tell how wrong its camera's clock is.
            if (waypoint.photoId !== undefined) offerClockSync(waypoint.photoId, pos)
          }
          setMoving(null)
        }}
      >
        <Circle radius={GRIP_RADIUS} fill="#000000" opacity={0} />
        <AnchorSymbol kind={labelIcon ? 'point' : waypoint.kind} color={sticker ?? waypoint.color} icon={waypoint.icon} iconSize={waypoint.iconSize} />
      </Group>
      <Group
        x={offset.x}
        y={offset.y}
        draggable
        onMouseDown={selectThis}
        onTouchStart={selectThis}
        onDragMove={(e) => setDragged({ x: e.target.x(), y: e.target.y() })}
        onDragEnd={(e) => {
          updateWaypoint(waypoint.id, { dx: e.target.x(), dy: e.target.y() })
          setDragged(null)
        }}
      >
        {layout.marker && (
          <Group opacity={photoOpacity}>
            <PinnedPhoto pinned={layout.marker} waypoint={waypoint} />
          </Group>
        )}
        <Group opacity={animation.opacity}>
          {labelIcon ? (
            <LabelIcon icon={labelIcon} size={layout.name.w} color={sticker ?? waypoint.color} selected={selected} />
          ) : (
            <PlaceName waypoint={waypoint} layout={layout} selected={selected} riding={riding} />
          )}
        </Group>
      </Group>
    </Group>
  )
}
