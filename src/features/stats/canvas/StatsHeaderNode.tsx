import { Fragment } from 'react'
import { Line, Text } from 'react-konva'
import DraggableElement from '../../../core/canvas/DraggableElement'
import { useAppStore } from '../../../store/useAppStore'
import { useClothHalo, useStickerColor } from '../../../store/selectors'
import { onTornPhoto, tornInk } from '../../../store/tornInk'
import { defaultStatsY, textColumn } from '../../../core/formats/registry'
import { konvaFontStyle } from '../../../utils/fonts'
import { measureTextWidth } from '../../../utils/measureText'
import { fittedTitleSize } from '../../../utils/title'
import type { ArrangeInput } from '../../../core/stats/arrangements'
import { arrangementFor } from '../../../core/stats/registry'
import { useStatsChips } from '../useStatsChips'
import { textShadow } from '../../../core/canvas/shadows'
import { STATS_KIND, statsYBelowTitle } from '../../../core/stats/header'
import { useTextHalo } from '../../map/sketch/useTextHalo'


// In a side column the figures shrink until none is cut short by its cell.
function arrangeInColumn(input: ArrangeInput) {
  const { arrange } = arrangementFor(input.style.arrangement)
  const box = arrange(input)
  const overflow = Math.max(1, ...box.texts.map((t) => (t.width ? input.measure(t.text, input.style.fontFamily, t.fontSize, input.fontStyle) / t.width : 1)))
  return overflow > 1 ? arrange({ ...input, style: { ...input.style, fontSize: Math.floor(input.style.fontSize / overflow) } }) : box
}

export default function StatsHeaderNode() {
  const chips = useStatsChips()
  const ownStyle = useAppStore((s) => s.statsStyle)
  const sticker = useStickerColor(0)
  const slide = useAppStore((s) => s.placements[STATS_KIND]?.slide ?? s.slides[0].id)
  const inked = useAppStore((s) => tornInk(s, 'stats', s.statsStyle.color, slide))
  const color = sticker ?? inked
  const style = color === ownStyle.color ? ownStyle : { ...ownStyle, color }
  const title = useAppStore((s) => s.texts.find((t) => t.role === 'title'))
  const chipOffsets = useAppStore((s) => s.statsLayout.chipOffsets)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const setChipOffset = useAppStore((s) => s.setChipOffset)
  // Re-measure once web fonts arrive; earlier widths came from a fallback font.
  useAppStore((s) => s.fontsVersion)
  const drawnHalo = useTextHalo(style.color)
  const clothHalo = useClothHalo(style.color, useAppStore((s) => onTornPhoto(s, slide)))
  const halo = clothHalo?.color ?? drawnHalo
  const clearing = clothHalo && !style.outline ? clothHalo : null

  if (!chips.length) return null

  // Laid out across the frame, or across the side column of a landscape format.
  const column = textColumn(aspectKey)
  const fontStyle = konvaFontStyle(style.fontFamily)
  const input = { chips, style, fontStyle, frameW: column.w, chipOffsets, measure: measureTextWidth }
  const box = column.x > 0 ? arrangeInColumn(input) : arrangementFor(style.arrangement).arrange(input)
  const defaultY = title ? statsYBelowTitle({ y: title.y, fontSize: fittedTitleSize(title, column.w), lines: title.text.split('\n').length }) : defaultStatsY(aspectKey)

  const glyphsOf = (t: (typeof box.texts)[number]) => ({
    text: t.text,
    x: t.x,
    y: t.y,
    width: t.width,
    wrap: t.width ? 'none' : undefined,
    ellipsis: Boolean(t.width),
    fontFamily: style.fontFamily,
    fontStyle,
    fontSize: t.fontSize,
    letterSpacing: t.letterSpacing,
    opacity: t.opacity,
    perfectDrawEnabled: false,
  })

  return (
    <DraggableElement kind={STATS_KIND} width={box.width} height={box.height} defaultX={column.x + (column.w - box.width) / 2} defaultY={defaultY} rotation={style.rotation}>
      {box.dividers.map((d, i) => (
        <Line key={`d${i}`} points={[d.x1, d.y1, d.x2, d.y2]} stroke={style.color} strokeWidth={2} opacity={0.4} listening={false} />
      ))}
      {/* All of them under all the figures: a wide one would cover the label next to it. */}
      {clearing &&
        box.texts.map((t) => (
          <Text
            key={`c${t.id}`}
            {...glyphsOf(t)}
            fill={clearing.color}
            stroke={clearing.color}
            strokeWidth={Math.max(8, t.fontSize * clearing.width)}
            lineJoin="round"
            opacity={1}
            listening={false}
          />
        ))}
      {box.texts.map((t) => {
        const base = t.dragBase
        const glyphs = glyphsOf(t)
        const { hardShadow: hard, outline } = style
        const stroke = outline ? outline.width * 2 : 0
        return (
          <Fragment key={t.id}>
            {hard && <Text {...glyphs} x={t.x + hard.dx} y={t.y + hard.dy} fill={hard.color} stroke={hard.color} strokeWidth={stroke} lineJoin="round" listening={false} />}
            {outline && <Text {...glyphs} fill={outline.color} stroke={outline.color} strokeWidth={stroke} lineJoin="round" listening={false} />}
            <Text
              {...glyphs}
              fill={style.color}
              listening={Boolean(base)}
              draggable={Boolean(base)}
              onDragEnd={base ? (e) => setChipOffset(t.chipKey, { dx: e.target.x() - base.x, dy: e.target.y() - base.y }) : undefined}
              {...(style.shadow && !hard && !halo && t.shadow ? textShadow(style.color) : null)}
              // On the letters themselves, so it goes wherever a figure is dragged. A look with its own outline keeps it.
              {...(halo && !outline ? { stroke: halo, strokeWidth: Math.max(8, t.fontSize * 0.36), lineJoin: 'round' as const, fillAfterStrokeEnabled: true } : null)}
            />
          </Fragment>
        )
      })}
    </DraggableElement>
  )
}
