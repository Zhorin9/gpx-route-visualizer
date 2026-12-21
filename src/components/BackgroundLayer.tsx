import { memo } from 'react'
import { Group, Layer, Rect, Shape } from 'react-konva'
import type Konva from 'konva'
import { selectSeed } from '../store/derived'
import { useAppStore } from '../store/useAppStore'
import { FORMATS } from '../core/formats/registry'
import { backgroundKind } from '../core/background/registry'
import { gradientLine } from '../utils/color'
import { noiseTile } from '../utils/image'
import { takesOverride } from '../utils/layouts'
import type { BackgroundPattern, CollageStyle } from '../types'

const GRID_STEP = 72
const CONTOUR_STEP = 60

// The part of a collage style that paints a background; a slide's own background has the same shape.
type Bg = Pick<CollageStyle, 'bgKind' | 'bgColor' | 'gradient'>

function Pattern({ kind, width, height, slideWidth }: { kind: BackgroundPattern; width: number; height: number; slideWidth: number }) {
  const color = useAppStore((s) => s.statsStyle.color)
  if (kind === 'none') return null
  function sceneFunc(context: Konva.Context) {
    const ctx = context._context
    ctx.strokeStyle = color
    ctx.beginPath()
    if (kind === 'grid') {
      ctx.globalAlpha = 0.1
      ctx.lineWidth = 1.5
      for (let x = 0; x <= width; x += GRID_STEP) {
        ctx.moveTo(x, 0)
        ctx.lineTo(x, height)
      }
      for (let y = 0; y <= height; y += GRID_STEP) {
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
      }
    } else {
      ctx.globalAlpha = 0.14
      ctx.lineWidth = 3
      const reach = Math.hypot(slideWidth, height)
      for (let left = 0; left < width; left += slideWidth) {
        for (let r = CONTOUR_STEP; r < reach; r += CONTOUR_STEP) {
          ctx.moveTo(left + slideWidth * 0.3 + r, height * 0.7)
          ctx.arc(left + slideWidth * 0.3, height * 0.7, r, 0, Math.PI * 2)
        }
      }
    }
    ctx.stroke()
  }
  return <Shape sceneFunc={sceneFunc} perfectDrawEnabled={false} />
}

// A colour or gradient filling a rectangle from its own origin; a gradient runs across this rectangle only.
function Fill({ bg, width, height, slideWidth, seed }: { bg: Bg; width: number; height: number; slideWidth: number; seed: number }) {
  if (bg.bgKind === 'color') return <Rect width={width} height={height} fill={bg.bgColor} />
  if (bg.bgKind !== 'gradient') {
    const Added = backgroundKind(bg.bgKind)?.Fill
    return Added ? <Added width={width} height={height} slideWidth={slideWidth} /> : null
  }
  const { gradient } = bg
  const { start, end } = gradientLine(gradient.angle, width, height)
  // Dithering is the same noise at a whisper, enough to break up banding.
  const grainOpacity = Math.min(1, (gradient.grain / 100) * 0.6 + (gradient.smooth ? 0.04 : 0))
  return (
    <>
      <Rect
        width={width}
        height={height}
        fillLinearGradientStartPoint={start}
        fillLinearGradientEndPoint={end}
        fillLinearGradientColorStops={[0, gradient.from, 1, gradient.to]}
      />
      <Pattern kind={gradient.pattern ?? 'none'} width={width} height={height} slideWidth={slideWidth} />
      {grainOpacity > 0 && <Rect width={width} height={height} fillPatternImage={noiseTile(seed) as unknown as HTMLImageElement} fillPatternRepeat="repeat" opacity={grainOpacity} />}
    </>
  )
}

// The project's background across the whole ribbon. A photo slide with its own background (not a map, which lies under the stage)
// gets that background on its own slide; runs of the other slides keep the shared gradient continuous.
function BackgroundLayer() {
  const collage = useAppStore((s) => s.collage)
  const slides = useAppStore((s) => s.slides)
  const carouselKind = useAppStore((s) => s.carouselKind)
  const mode = useAppStore((s) => s.mode)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const seed = useAppStore(selectSeed)

  const { w, h } = FORMATS[aspectKey]
  const slideCount = slides.length
  const width = w * slideCount
  const own = slides.map((slide, i) => (takesOverride({ slides, carouselKind, mode }, i) ? (slide.collageOverride?.background ?? null) : null))
  const shared: Bg | null = collage.bgKind === 'color' || collage.bgKind === 'gradient' || backgroundKind(collage.bgKind)?.Fill ? collage : null

  if (!own.some(Boolean)) {
    if (!shared) return null
    return (
      <Layer listening={false}>
        <Fill bg={shared} width={width} height={h} slideWidth={w} seed={seed} />
      </Layer>
    )
  }

  // Consecutive slides without their own background, as [from, to) ranges.
  const runs: { from: number; to: number }[] = []
  own.forEach((bg, i) => {
    if (bg) return
    const last = runs[runs.length - 1]
    if (last && last.to === i) last.to = i + 1
    else runs.push({ from: i, to: i + 1 })
  })

  return (
    <Layer listening={false}>
      {shared &&
        runs.map(({ from, to }) => (
          <Group key={`run-${from}`} clipX={from * w} clipY={0} clipWidth={(to - from) * w} clipHeight={h}>
            <Fill bg={shared} width={width} height={h} slideWidth={w} seed={seed} />
          </Group>
        ))}
      {own.map((bg, i) =>
        bg ? (
          <Group key={`slide-${i}`} x={i * w}>
            <Fill bg={bg} width={w} height={h} slideWidth={w} seed={seed} />
          </Group>
        ) : null,
      )}
    </Layer>
  )
}

export default memo(BackgroundLayer)
