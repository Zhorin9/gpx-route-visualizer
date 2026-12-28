import { useState } from 'react'
import { Circle, Group, Line, Rect, Text } from 'react-konva'
import { useStretchAnimation } from '../../../core/animation/layers'
import { RIDING_TURN } from '../../../core/canvas/ridingText'
import { FORMATS } from '../../../core/formats/registry'
import { useRouteGeometry } from '../../../core/route/useRouteGeometry'
import { useAppStore } from '../../../store/useAppStore'
import { toneOf } from '../../../utils/color'
import { konvaFontStyle } from '../../../utils/fonts'
import { applyTransform, posAtDistance, type Point2D } from '../../../utils/geometry'
import { measureTextWidth } from '../../../utils/measureText'
import type { RouteTransform } from '../../../types'
import { climbCategory } from '../../../utils/climbs'
import { sectionStatsOf, useSectionData, useSectionsUi, SECTIONS_HOST_PAGE, type SectionData } from '../data'
import { labelFigures, sectionName } from '../format'
import { clipToRange, GRADE_COLORS, type TrackSection } from '../../../core/model/sections'
import { flatBounds } from '../../../utils/gpx'
import { pointOnSegments } from './geometry'
import { osmGuess, useTopLookup } from '../names'

const PLATE_INK = '#1c1e1c'
const PLATE_PAPER = '#ffffff'

interface Box {
  width: number
  height: number
}

// The nearest point of the label's box to the anchor, so the leader ends at its edge.
function edgePoint(box: Box, offset: { dx: number; dy: number }): Point2D {
  const x = Math.min(Math.max(0, offset.dx), offset.dx + box.width)
  const y = Math.min(Math.max(0, offset.dy), offset.dy + box.height)
  return { x, y }
}

interface Look {
  size: number
  fontFamily: string
  bold: string
  regular: string
  ink: string
  halo: string
}

function measure(look: Look, text: string, size: number, bold: boolean) {
  return measureTextWidth(text, look.fontFamily, size, bold ? look.bold : look.regular)
}

// Figures in rows: in pairs on a tall story, else all in one row (two rows when there are many).
function figureRows(figures: string[], tall: boolean, sep: string): string[] {
  if (!figures.length) return []
  const perRow = tall ? 2 : figures.length > 4 ? Math.ceil(figures.length / 2) : figures.length
  const rows: string[] = []
  for (let i = 0; i < figures.length; i += perRow) rows.push(figures.slice(i, i + perRow).join(sep))
  return rows
}

interface Content {
  name: string
  figures: string[]
  summit: string | null
  colour: string
  grade: boolean
  tall: boolean
}

// A pass sign: a white plate with a frame, the name in capitals, the height large.
function Plate({ content, look }: { content: Content; look: Look }) {
  const S = look.size
  const pad = S * 0.6
  const border = Math.max(2, S * 0.12)
  const name = content.name.toUpperCase()
  const nameSize = S * 1.05
  const heroSize = S * 1.6
  const figSize = S * 0.78
  const figLines = figureRows(content.figures, content.tall, '  ·  ')
  const inner = Math.max(measure(look, name, nameSize, true), content.summit ? measure(look, content.summit, heroSize, true) : 0, ...figLines.map((l) => measure(look, l, figSize, false)))
  const width = inner + pad * 2
  let y = pad
  const rows: { text: string; size: number; bold: boolean; y: number }[] = []
  rows.push({ text: name, size: nameSize, bold: true, y })
  y += nameSize * 1.25
  if (content.summit) {
    rows.push({ text: content.summit, size: heroSize, bold: true, y })
    y += heroSize * 1.15
  }
  for (const line of figLines) {
    rows.push({ text: line, size: figSize, bold: false, y })
    y += figSize * 1.35
  }
  const height = y + pad * 0.6
  return {
    box: { width, height },
    node: (
      <>
        <Rect width={width} height={height} fill={PLATE_PAPER} stroke={PLATE_INK} strokeWidth={border} cornerRadius={S * 0.18} shadowColor="#000" shadowBlur={S * 0.5} shadowOffsetY={S * 0.15} shadowOpacity={0.3} />
        <Rect x={border * 2.2} y={border * 2.2} width={width - border * 4.4} height={height - border * 4.4} stroke={content.colour} strokeWidth={border * 0.6} cornerRadius={S * 0.1} listening={false} />
        {rows.map((r, i) => (
          <Text key={i} text={r.text} x={0} y={r.y} width={width} align="center" fontSize={r.size} fontFamily={look.fontFamily} fontStyle={r.bold ? look.bold : look.regular} fill={PLATE_INK} listening={false} />
        ))}
      </>
    ),
  }
}

// A map legend entry: a sample of the line, the name, the figures.
function Legend({ content, look }: { content: Content; look: Look }) {
  const S = look.size
  const sample = S * 1.6
  const gap = S * 0.5
  const nameSize = S
  const figSize = S * 0.78
  const lines = figureRows(content.figures, content.tall, '   ')
  const textW = Math.max(measure(look, content.name, nameSize, true), ...lines.map((l) => measure(look, l, figSize, false)))
  const width = sample + gap + textW
  const height = nameSize * 1.2 + lines.length * figSize * 1.3
  const halo = { shadowColor: look.halo, shadowBlur: S * 0.35, shadowOpacity: 0.7 }
  const stroke = Math.max(4, S * 0.28)
  const sampleY = nameSize * 0.6
  const step = sample / GRADE_COLORS.length
  return {
    box: { width, height },
    node: (
      <>
        {content.grade ? (
          GRADE_COLORS.map((c, i) => <Line key={c} points={[i * step + (i ? 0 : stroke / 2), sampleY, (i + 1) * step - (i === GRADE_COLORS.length - 1 ? stroke / 2 : 0), sampleY]} stroke={c} strokeWidth={stroke} lineCap={i === 0 || i === GRADE_COLORS.length - 1 ? 'round' : 'butt'} listening={false} />)
        ) : (
          <Line points={[stroke / 2, sampleY, sample - stroke / 2, sampleY]} stroke={content.colour} strokeWidth={stroke} lineCap="round" listening={false} {...halo} />
        )}
        <Text text={content.name} x={sample + gap} y={0} fontSize={nameSize} fontFamily={look.fontFamily} fontStyle={look.bold} fill={look.ink} listening={false} {...halo} />
        {lines.map((l, i) => (
          <Text key={i} text={l} x={sample + gap} y={nameSize * 1.2 + i * figSize * 1.3} fontSize={figSize} fontFamily={look.fontFamily} fontStyle={look.regular} fill={look.ink} listening={false} {...halo} />
        ))}
      </>
    ),
  }
}

// A dot, the name and the first figure, for a busy card.
function Minimal({ content, look }: { content: Content; look: Look }) {
  const S = look.size
  const text = content.figures[0] ? `${content.name} · ${content.figures[0]}` : content.name
  const r = S * 0.32
  const width = r * 2 + S * 0.4 + measure(look, text, S, true)
  const height = S * 1.2
  const halo = { shadowColor: look.halo, shadowBlur: S * 0.35, shadowOpacity: 0.7 }
  return {
    box: { width, height },
    node: (
      <>
        <Circle x={r} y={height / 2} radius={r} fill={content.grade ? GRADE_COLORS[3] : content.colour} listening={false} {...halo} />
        <Text text={text} x={r * 2 + S * 0.4} y={(height - S) / 2} fontSize={S} fontFamily={look.fontFamily} fontStyle={look.bold} fill={look.ink} listening={false} {...halo} />
      </>
    ),
  }
}

// Away from the middle of the route, so a fresh label doesn't sit on the line.
function outward(active: number[], transform: RouteTransform, anchor: Point2D, distance: number): { dx: number; dy: number } {
  if (active.length < 4) return { dx: 0, dy: -distance }
  const b = flatBounds(active)
  const centre = applyTransform({ x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 }, transform)
  const vx = anchor.x - centre.x
  const vy = anchor.y - centre.y
  const length = Math.hypot(vx, vy)
  if (length < 1) return { dx: 0, dy: -distance }
  return { dx: Math.round((vx / length) * distance), dy: Math.round((vy / length) * distance) }
}

// A label stays whole on the slide its anchor is on (the nearest slide, when the map took the anchor off the card):
// dragged too far or left behind by a moved map, it would be out of reach.
function insideSlide(offset: { dx: number; dy: number }, anchor: Point2D, box: Box, w: number, h: number, slides: number, margin: number): { dx: number; dy: number } {
  const left = Math.min(Math.max(Math.floor(anchor.x / w), 0), slides - 1) * w
  const cx = Math.min(Math.max(anchor.x + offset.dx, left + margin + box.width / 2), left + w - margin - box.width / 2)
  const cy = Math.min(Math.max(anchor.y + offset.dy, margin + box.height / 2), h - margin - box.height / 2)
  return { dx: Math.round(cx - anchor.x), dy: Math.round(cy - anchor.y) }
}

interface LabelProps {
  section: TrackSection
  index: number
  data: SectionData
  transform: RouteTransform
}

function SectionLabel({ section, index, data, transform }: LabelProps) {
  const range = useAppStore((s) => s.range)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const slides = useAppStore((s) => s.slides.length)
  const fontFamily = useAppStore((s) => s.statsStyle.fontFamily)
  const textColor = useAppStore((s) => s.statsStyle.color)
  const units = useAppStore((s) => s.statsContent.units)
  const updateSection = useAppStore((s) => s.updateSection)
  useAppStore((s) => s.fontsVersion)
  const geometry = useRouteGeometry()
  const opacity = useStretchAnimation(section.startIdx, section.endIdx)
  const riding = useAppStore((s) => s.routeTransform !== transform)
  const [dragged, setDragged] = useState<{ dx: number; dy: number } | null>(null)
  const guess = osmGuess(section, useTopLookup(data, section.startIdx, section.endIdx))

  const clipped = clipToRange(section.startIdx, section.endIdx, range)
  const stats = sectionStatsOf(data, section)
  if (!clipped || !stats) return null
  const midKm = (data.cumKm[clipped[0]] + data.cumKm[clipped[1]]) / 2
  const mid = posAtDistance(data.cumKm, clipped[0], clipped[1], midKm)
  const local = pointOnSegments(geometry.segments, mid)
  if (!local) return null
  const anchor = applyTransform(local, transform)

  const { w, h } = FORMATS[aspectKey]
  const look: Look = {
    size: Math.round((Math.min(w, h) / 1080) * 40 * (section.labelScale ?? 1)),
    fontFamily,
    bold: konvaFontStyle(fontFamily, { bold: true }),
    regular: konvaFontStyle(fontFamily),
    ink: textColor,
    halo: toneOf(textColor) === 'light' ? '#000000' : '#ffffff',
  }
  const category = climbCategory(stats)
  const summitEle = stats.summitEle
  const figures = labelFigures(section.labelFields.filter((f) => !(section.labelVariant === 'plate' && f === 'summit')), stats, category, summitEle, units).map((f) => f.text)
  const summitShown = section.labelVariant === 'plate' && section.labelFields.includes('summit')
  const content: Content = {
    name: guess?.name ?? sectionName(section, index, stats, data.cumKm[section.startIdx], units),
    figures,
    summit: summitShown ? (labelFigures(['summit'], stats, category, summitEle, units)[0]?.text ?? null) : null,
    colour: section.color,
    grade: section.style === 'grade',
    // A story is tall and narrow: figures stack instead of running across.
    tall: h / w > 1.5,
  }
  const drawn = section.labelVariant === 'plate' ? Plate({ content, look }) : section.labelVariant === 'minimal' ? Minimal({ content, look }) : Legend({ content, look })
  const keep = (o: { dx: number; dy: number }) => insideSlide(o, anchor, drawn.box, w, h, slides, look.size)
  const offset = keep(dragged ?? section.labelOffset ?? outward(geometry.active, transform, anchor, Math.max(drawn.box.width, drawn.box.height) * 0.5 + look.size * 3))
  // The stored offset is where the label's centre stands from the anchor.
  const box = { dx: offset.dx - drawn.box.width / 2, dy: offset.dy - drawn.box.height / 2 }
  const end = edgePoint(drawn.box, box)
  const leaderColour = section.labelVariant === 'plate' ? PLATE_INK : section.style === 'grade' ? GRADE_COLORS[3] : section.color
  const open = () => {
    useSectionsUi.getState().setOpenId(section.id)
    const app = useAppStore.getState()
    app.setActiveTab('route')
    app.setSubTab('route', SECTIONS_HOST_PAGE)
  }

  return (
    <Group x={anchor.x} y={anchor.y} opacity={opacity}>
      <Line points={[0, 0, end.x, end.y]} stroke={leaderColour} strokeWidth={Math.max(2, look.size * 0.08)} opacity={0.9} listening={false} shadowColor={look.halo} shadowBlur={4} shadowOpacity={0.5} />
      <Circle radius={Math.max(4, look.size * 0.18)} fill={leaderColour} stroke={PLATE_PAPER} strokeWidth={Math.max(1.5, look.size * 0.06)} listening={false} />
      <Group
        x={box.dx}
        y={box.dy}
        rotation={riding ? RIDING_TURN : 0}
        draggable
        onMouseDown={open}
        onTouchStart={open}
        onDragMove={(e) => {
          const kept = keep({ dx: e.target.x() + drawn.box.width / 2, dy: e.target.y() + drawn.box.height / 2 })
          e.target.position({ x: kept.dx - drawn.box.width / 2, y: kept.dy - drawn.box.height / 2 })
          setDragged(kept)
        }}
        onDragEnd={(e) => {
          updateSection(section.id, { labelOffset: keep({ dx: e.target.x() + drawn.box.width / 2, dy: e.target.y() + drawn.box.height / 2 }) })
          setDragged(null)
        }}
      >
        <Rect width={drawn.box.width} height={drawn.box.height} fill="#000" opacity={0} />
        {drawn.node}
      </Group>
    </Group>
  )
}

// Outside the route group, so the text stays upright while the label follows the route.
export default function SectionLabels({ transform }: { transform: RouteTransform }) {
  const sections = useAppStore((s) => s.sections)
  const data = useSectionData()
  if (!data) return null
  return (
    <>
      {sections.map((section, i) =>
        section.label ? <SectionLabel key={section.id} section={section} index={i} data={data} transform={transform} /> : null,
      )}
    </>
  )
}
