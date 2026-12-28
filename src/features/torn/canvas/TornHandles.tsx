import { Circle, Group, Line } from 'react-konva'
import type Konva from 'konva'
import { CHROME_ACCENT } from '../../../core/canvas/chrome'
import SlideBox from '../../../core/canvas/SlideBox'
import { FORMATS } from '../../../core/formats/registry'
import { MAX_TILT, isTorn, rise, tornLines, type TornLine } from '../../../core/torn/model'
import { useActiveSlide, usePanorama } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import { isPhotoSlide } from '../../../utils/series'
import { clamp } from '../../../utils/math'
import { UI_ONLY } from '../../../utils/exportImage'
import { useTornDrag } from '../drag'

const R = 24
// The end handles stand this far in from the slide's sides.
const INSET = 0.07
const EDGE = 0.04

const cursor = (name: string) => (e: Konva.KonvaEventObject<MouseEvent>) => {
  e.target.getStage()!.container().style.cursor = name
}

function moved(line: TornLine, part: 'left' | 'middle' | 'right', y: number, w: number, h: number): TornLine {
  const at = (v: number) => clamp(v / h, EDGE, 1 - EDGE)
  if (part === 'middle') return { ...line, at: at(y) }
  const half = 0.5 - INSET
  const reach = half * w
  const other = line.at * h + (part === 'left' ? 1 : -1) * rise(line.tilt, w) * half
  const slope = part === 'left' ? (other - y) / (2 * reach) : (y - other) / (2 * reach)
  const tilt = clamp((Math.atan(slope) * 180) / Math.PI, -MAX_TILT, MAX_TILT)
  // The far end stays where it is, also at the steepest tilt.
  return { at: at(other + (part === 'left' ? -1 : 1) * rise(tilt, w) * half), tilt }
}

// The tears as lines to take hold of: the middle moves one, an end tilts it.
export default function TornHandles() {
  const slide = useActiveSlide()
  const own = useAppStore((s) => s.slides[slide])
  const { w, h } = FORMATS[useAppStore((s) => s.aspectKey)]
  const editing = useAppStore((s) => s.activeTab === 'media' && !s.previewLayoutKey && !s.exporting)
  const updateTorn = useAppStore((s) => s.updateTorn)
  const panorama = usePanorama()
  const drag = useTornDrag()
  if (!isPhotoSlide(own) || !isTorn(own.layoutKey) || !editing || panorama) return null

  const { layoutKey, torn } = own
  const lines = (drag.slide === slide && drag.lines) || tornLines(layoutKey, torn, w, h)
  const grab = (i: number, part: 'left' | 'middle' | 'right') => {
    const line = lines[i]
    const share = part === 'middle' ? 0.5 : part === 'left' ? INSET : 1 - INSET
    const x = share * w
    const y = line.at * h + (share - 0.5) * rise(line.tilt, w)
    const follow = (e: Konva.KonvaEventObject<DragEvent>) => {
      const next = lines.map((l, k) => (k === i ? moved(l, part, e.target.y(), w, h) : l))
      const to = next[i]
      e.target.position({ x, y: to.at * h + (share - 0.5) * rise(to.tilt, w) })
      return next
    }
    return (
      <Group
        key={part}
        name={`${UI_ONLY} torn-handle`}
        x={x}
        y={y}
        draggable
        onDragMove={(e) => useTornDrag.setState({ slide, lines: follow(e) })}
        onDragEnd={(e) => {
          updateTorn(slide, { lines: { ...torn?.lines, [layoutKey]: follow(e) } })
          useTornDrag.setState({ slide: null, lines: null })
        }}
        onMouseEnter={cursor('ns-resize')}
        onMouseLeave={cursor('')}
      >
        <Circle radius={part === 'middle' ? R * 1.25 : R} fill="#ffffff" stroke={CHROME_ACCENT} strokeWidth={5} hitStrokeWidth={34} shadowColor="#2d2b2b" shadowBlur={8} shadowOpacity={0.3} />
        {part === 'middle' && <Line points={[-8, -5, 0, -14, 8, -5]} stroke={CHROME_ACCENT} strokeWidth={4} lineCap="round" lineJoin="round" listening={false} />}
        {part === 'middle' && <Line points={[-8, 5, 0, 14, 8, 5]} stroke={CHROME_ACCENT} strokeWidth={4} lineCap="round" lineJoin="round" listening={false} />}
      </Group>
    )
  }

  return (
    <SlideBox slide={slide}>
      {lines.map((line, i) => (
        <Group key={i} name={UI_ONLY}>
          <Line points={[0, line.at * h - rise(line.tilt, w) / 2, w, line.at * h + rise(line.tilt, w) / 2]} stroke={CHROME_ACCENT} strokeWidth={1.5} strokeScaleEnabled={false} dash={[8, 6]} opacity={0.8} listening={false} />
          {(['left', 'right', 'middle'] as const).map((part) => grab(i, part))}
        </Group>
      ))}
    </SlideBox>
  )
}
