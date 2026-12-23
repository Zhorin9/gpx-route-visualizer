import { Group, Line, Rect, Text } from 'react-konva'
import DraggableElement from '../../../core/canvas/DraggableElement'
import { useViewTransform } from '../../../core/route/view'
import { useTrackFit } from '../../../store/selectors'
import { useAppStore } from '../../../store/useAppStore'
import { toneOf } from '../../../utils/color'
import { IMAGE_ONLY } from '../../../utils/exportImage'
import { konvaFontStyle } from '../../../utils/fonts'
import { SCALE_BAR_KIND, scaleBarOf, type ScaleBarVariant } from '../../../core/model/map'
import { formatScaleValue, metresPerPixel, scaleLength, type ScaleLength } from './model'
import { scaleBarHeight, useScaleBarBox } from './useScaleBar'

// Wide enough for any label centred on a point.
const LABEL_BOX = 12

interface Look {
  color: string
  fontFamily: string
  fontStyle: string
  size: number
  shadow: { shadowColor: string; shadowBlur: number; shadowOffsetY: number; shadowOpacity: number } | null
}

function Label({ text, x, y, align, look }: { text: string; x: number; y: number; align: 'left' | 'center'; look: Look }) {
  const box = look.size * LABEL_BOX
  return (
    <Text
      text={text}
      x={align === 'left' ? x : x - box / 2}
      y={y}
      width={box}
      align={align}
      fontSize={look.size}
      fontFamily={look.fontFamily}
      fontStyle={look.fontStyle}
      fill={look.color}
      listening={false}
      perfectDrawEnabled={false}
      {...look.shadow}
    />
  )
}

// Drawn in a box `length` wide (the bar itself, from x = 0) and the element's height.
function Bar({ variant, length, look }: { variant: ScaleBarVariant; length: ScaleLength; look: Look }) {
  const S = look.size
  const stroke = Math.max(1, scaleBarHeight(S) / 12)
  const L = length.pixels
  const half = stroke / 2
  const common = { stroke: look.color, strokeWidth: stroke, listening: false, perfectDrawEnabled: false, ...look.shadow }
  const whole = `${formatScaleValue(length.value)} ${length.unit}`
  const middle = formatScaleValue(length.value / 2)

  if (variant === 'checker') {
    const top = half
    const bar = S * 0.45
    const cell = L / 4
    return (
      <>
        <Rect x={half} y={top} width={L - stroke} height={bar} {...common} />
        <Rect x={half} y={top} width={cell} height={bar} fill={look.color} {...common} />
        <Rect x={half + cell * 2} y={top} width={cell} height={bar} fill={look.color} {...common} />
        <Label text="0" x={0} y={top + bar + S * 0.3} align="left" look={look} />
        <Label text={middle} x={L / 2} y={top + bar + S * 0.3} align="center" look={look} />
        <Label text={whole} x={L} y={top + bar + S * 0.3} align="center" look={look} />
      </>
    )
  }
  if (variant === 'ticks') {
    const base = S * 0.7
    const tick = (x: number, h: number) => <Line key={x} points={[x, base, x, base - h]} {...common} />
    const x0 = half
    const x1 = L - half
    return (
      <>
        <Line points={[x0, base, x1, base]} lineCap="square" {...common} />
        {tick(x0, S * 0.6)}
        {tick(x0 + (x1 - x0) / 4, S * 0.3)}
        {tick(x0 + (x1 - x0) / 2, S * 0.45)}
        {tick(x0 + ((x1 - x0) * 3) / 4, S * 0.3)}
        {tick(x1, S * 0.6)}
        <Label text="0" x={0} y={base + S * 0.3} align="left" look={look} />
        <Label text={middle} x={L / 2} y={base + S * 0.3} align="center" look={look} />
        <Label text={whole} x={L} y={base + S * 0.3} align="center" look={look} />
      </>
    )
  }
  const base = S * 0.6
  return (
    <>
      <Line points={[half, half, half, base, L - half, base, L - half, half]} lineJoin="miter" {...common} />
      <Label text={whole} x={L / 2} y={base + S * 0.3} align="center" look={look} />
    </>
  )
}

export default function ScaleBarNode() {
  const settings = scaleBarOf(useAppStore((s) => s.map))
  const fontFamily = useAppStore((s) => s.statsStyle.fontFamily)
  const textColor = useAppStore((s) => s.statsStyle.color)
  const units = useAppStore((s) => s.statsContent.units)
  useAppStore((s) => s.fontsVersion)
  const fit = useTrackFit()
  const transform = useViewTransform()
  const height = scaleBarHeight(settings.size)
  const box = useScaleBarBox(settings.width, height)
  if (!fit) return null
  // Measured where the bar stands: its middle, on whichever slide that is.
  const length = scaleLength(settings.width, metresPerPixel(fit, transform, { x: box.x + settings.width / 2, y: box.y + height / 2 }), units)
  if (!length) return null

  const color = settings.color ?? textColor
  // A halo of the opposite tone, so a bar in the text colour reads over any part of the map.
  const glow = toneOf(color) === 'light' ? '#000000' : '#ffffff'
  const look: Look = {
    color,
    fontFamily,
    fontStyle: konvaFontStyle(fontFamily),
    size: settings.size,
    shadow: settings.shadow ? { shadowColor: glow, shadowBlur: settings.size * 0.3, shadowOffsetY: settings.size * 0.06, shadowOpacity: 0.6 } : null,
  }
  return (
    <DraggableElement kind={SCALE_BAR_KIND} width={settings.width} height={height} defaultX={box.defaultX} defaultY={box.defaultY}>
      <Group name={IMAGE_ONLY} listening={false}>
        <Bar variant={settings.variant} length={length} look={look} />
      </Group>
    </DraggableElement>
  )
}
