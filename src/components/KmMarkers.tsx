import { Circle, Group, Label, Tag, Text } from 'react-konva'
import { useProjectedTrack, useTrackCumKm } from '../store/selectors'
import { useAppStore } from '../store/useAppStore'
import { usePointAnimation } from '../core/animation/layers'
import { distanceIn, distanceToKm, distanceUnit } from '../core/units'
import { applyTransform, pointAt, posAtDistance } from '../utils/geometry'
import { selectRouteDays } from '../store/derived'
import { RIDING_TURN } from '../core/canvas/ridingText'
import { useViewTransform } from '../core/route/view'

const LABEL_SIZE = 20

interface Mark {
  km: number
  pos: number
  x: number
  y: number
  color: string
}

function KmMark({ mark, label, fontFamily, riding }: { riding: boolean; mark: Mark; label: string; fontFamily: string }) {
  const animation = usePointAnimation(mark.pos)
  return (
    <Group x={mark.x} y={mark.y + animation.offsetY} opacity={animation.opacity} listening={false}>
      <Circle radius={7} fill="#f3f2f2" stroke={mark.color} strokeWidth={3} shadowColor="#000000" shadowBlur={6} shadowOpacity={0.4} />
      <Label x={12} y={-LABEL_SIZE} rotation={riding ? RIDING_TURN : 0}>
        <Tag fill="#f3f2f2" cornerRadius={3} shadowColor="#000000" shadowBlur={6} shadowOpacity={0.3} />
        <Text text={label} fontFamily={fontFamily} fontSize={LABEL_SIZE} fill="#2d2b2b" padding={5} />
      </Label>
    </Group>
  )
}

// Outside the route group, so turning the route carries the marks but the text stays upright.
export default function KmMarkers() {
  const interval = useAppStore((s) => s.kmInterval)
  const range = useAppStore((s) => s.range)
  const transform = useViewTransform()
  const riding = useAppStore((s) => s.routeTransform !== transform)
  const days = useAppStore(selectRouteDays)
  const color = useAppStore((s) => s.routeStyle.color)
  const fontFamily = useAppStore((s) => s.statsStyle.fontFamily)
  const units = useAppStore((s) => s.statsContent.units)
  const projected = useProjectedTrack()
  const cum = useTrackCumKm()

  if (!interval || !projected || !cum || range.end <= range.start) return null

  // The interval counts in the chosen unit: every 10 mi in miles, every 10 km in kilometres.
  const marks: Mark[] = []
  const first = distanceIn(cum[range.start], units)
  const last = distanceIn(cum[range.end], units)
  for (let km = Math.max(interval, Math.ceil(first / interval) * interval); km <= last; km += interval) {
    const pos = posAtDistance(cum, range.start, range.end, distanceToKm(km, units))
    const day = days.find((d) => pos >= d.startIdx && pos <= d.endIdx + 1)
    if (day && !day.visible) continue
    const anchor = applyTransform(pointAt(projected, pos), transform)
    marks.push({ km, pos, x: anchor.x, y: anchor.y, color: day?.color ?? color })
  }

  return (
    <>
      {marks.map((mark) => (
        <KmMark key={mark.km} mark={mark} label={`${distanceUnit(units)} ${mark.km}`} fontFamily={fontFamily} riding={riding} />
      ))}
    </>
  )
}
