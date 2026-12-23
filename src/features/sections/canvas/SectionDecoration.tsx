import { Fragment } from 'react'
import { Group, Line } from 'react-konva'
import { useStretchAnimation } from '../../../core/animation/layers'
import type { RouteGeometry } from '../../../core/route/geometry'
import { useWorldView } from '../../../core/route/providers'
import { steadyStyle } from '../../../core/route/view'
import { useAppStore } from '../../../store/useAppStore'
import { UI_ONLY } from '../../../utils/exportImage'
import { useSectionData, useSectionsUi } from '../data'
import { clipToRange, gradeColor, type TrackSection } from '../../../core/model/sections'
import { colourRuns, drawnSlices } from './geometry'

const ROUND = { lineCap: 'round', lineJoin: 'round', listening: false, perfectDrawEnabled: false } as const
// The editor's selection colour (water), never exported.
const PREVIEW = '#1d6fa5'

function SectionStroke({ section, geometry, coreWidth, grade }: { section: TrackSection; geometry: RouteGeometry; coreWidth: number; grade: Float32Array }) {
  const range = useAppStore((s) => s.range)
  const opacity = useStretchAnimation(section.startIdx, section.endIdx)
  const clipped = clipToRange(section.startIdx, section.endIdx, range)
  if (!clipped) return null
  const slices = drawnSlices(geometry.segments, clipped[0], clipped[1])
  if (!slices.length) return null
  const scale = section.lineScale ?? 1
  const width = (section.style === 'thick' ? Math.max(coreWidth * 2, coreWidth + 6) : Math.max(coreWidth, 3)) * scale
  // Just over the route's width, so the gradient reads on top of it without swelling past it.
  const gradeWidth = Math.max(coreWidth * 1.2, coreWidth + 2) * scale
  return (
    <Group opacity={opacity} listening={false}>
      {slices.map((line, i) => (
        <Fragment key={i}>
          {section.style === 'glow' && (
            <Line
              points={line.points}
              stroke={section.color}
              strokeWidth={width * 3.2}
              opacity={0.55}
              shadowColor={section.color}
              shadowBlur={width * 4}
              shadowOpacity={1}
              {...ROUND}
            />
          )}
          {section.style === 'grade' ? (
            // Runs shorter than a few widths join their neighbour: a gradient that flips point by point
            // otherwise draws a string of round caps, beads instead of a line.
            colourRuns(line, (idx) => gradeColor(grade[idx] ?? 0), gradeWidth * 3).map((run, j) => (
              <Line key={j} points={run.points} stroke={run.colour} strokeWidth={gradeWidth} {...ROUND} />
            ))
          ) : (
            <Line points={line.points} stroke={section.color} strokeWidth={width} {...ROUND} />
          )}
        </Fragment>
      ))}
    </Group>
  )
}

// The range being picked on the cross-section, or the row under the pointer, lit on the map.
function Preview({ geometry, coreWidth }: { geometry: RouteGeometry; coreWidth: number }) {
  const draft = useSectionsUi((s) => s.draft)
  const hover = useSectionsUi((s) => s.hover)
  const range = useAppStore((s) => s.range)
  const lit = draft ?? hover
  if (!lit) return null
  const clipped = clipToRange(lit.startIdx, lit.endIdx, range)
  if (!clipped) return null
  // The whole stretch, drawn or not yet: it is a preview of what will be added.
  const segments = geometry.segments.map((s) => ({ ...s, role: 'completed' as const }))
  return (
    <Group name={UI_ONLY} listening={false}>
      {drawnSlices(segments, clipped[0], clipped[1]).map((line, i) => (
        <Fragment key={i}>
          <Line points={line.points} stroke={PREVIEW} strokeWidth={coreWidth * 3 + 14} opacity={0.28} {...ROUND} />
          <Line points={line.points} stroke={PREVIEW} strokeWidth={Math.max(2, coreWidth * 0.6)} dash={[10, 8]} {...ROUND} />
        </Fragment>
      ))}
    </Group>
  )
}

export default function SectionDecoration({ geometry }: { geometry: RouteGeometry }) {
  const sections = useAppStore((s) => s.sections)
  const ownStyle = useAppStore((s) => s.routeStyle)
  const zoom = useWorldView()?.zoom ?? 1
  const data = useSectionData()
  if (!data) return null
  const { coreWidth } = steadyStyle(ownStyle, zoom)
  return (
    <>
      {sections.map((section) => (
        <SectionStroke key={section.id} section={section} geometry={geometry} coreWidth={coreWidth} grade={data.grade} />
      ))}
      <Preview geometry={geometry} coreWidth={coreWidth} />
    </>
  )
}
