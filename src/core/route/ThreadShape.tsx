import { useMemo } from 'react'
import { Shape } from 'react-konva'
import type Konva from 'konva'
import type { RouteStyle } from '../../types'
import { mixHex, toneOf } from '../../utils/color'
import { colorRuns } from './colorRuns'
import type { RouteColoring } from './coloring'
import { coreDash } from './dash'
import type { RouteSegment } from './geometry'
import { threadTwists } from './thread'

const SHADE = 'rgba(16,16,14,.5)'

// All in shares of the line's width: thicker than the plain line, with a darker rim.
const RIM = 1.8
const BODY = 1.4
const TWIST = 0.34

// Canvas shadows are measured in the canvas's own pixels and always fall down and right, however the route is turned.
function castShadow(context: Konva.Context, shape: Konva.Shape, blur: number, dx: number, dy: number) {
  const scale = shape.getAbsoluteScale()
  const k = context.canvas.getPixelRatio() * Math.min(Math.abs(scale.x), Math.abs(scale.y))
  const ctx = context._context
  ctx.shadowColor = SHADE
  ctx.shadowBlur = blur * k
  ctx.shadowOffsetX = dx * k
  ctx.shadowOffsetY = dy * k
}

export default function ThreadShape({ segment, style, coloring }: { segment: RouteSegment; style: RouteStyle; coloring: RouteColoring }) {
  const width = style.coreWidth
  const dash = coreDash(style, segment)
  const dashKey = dash?.join()
  const runs = useMemo(
    () => (coloring.kind === 'solid' ? [{ color: coloring.color(segment), from: 0, to: segment.points.length / 2 - 1 }] : colorRuns(segment.positions, coloring.at)),
    [segment, coloring],
  )
  const twists = useMemo(() => threadTwists(segment.points, width, dashKey?.split(',').map(Number)), [segment.points, width, dashKey])

  function sceneFunc(context: Konva.Context, shape: Konva.Shape) {
    const ctx = context._context
    const { points } = segment
    const along = (from: number, to: number) => {
      ctx.beginPath()
      ctx.moveTo(points[from * 2], points[from * 2 + 1])
      for (let i = from + 1; i <= to; i++) ctx.lineTo(points[i * 2], points[i * 2 + 1])
    }
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (dash) ctx.setLineDash(dash)
    castShadow(context, shape, width * 1.4, width, width * 1.4)
    ctx.lineWidth = width * RIM
    ctx.strokeStyle = mixHex(runs[0].color, '#000000', 0.25)
    along(0, points.length / 2 - 1)
    ctx.stroke()
    ctx.shadowColor = 'transparent'
    for (const share of [RIM, BODY]) {
      ctx.lineWidth = width * share
      for (const run of runs) {
        if (share === RIM && runs.length === 1) continue
        ctx.strokeStyle = share === RIM ? mixHex(run.color, '#000000', 0.25) : run.color
        ctx.lineDashOffset = -twists.along[run.from]
        along(run.from, run.to)
        ctx.stroke()
      }
    }
    ctx.setLineDash([])
    ctx.lineWidth = width * TWIST
    ctx.lineCap = 'butt'
    let i = 0
    for (const run of runs) {
      ctx.beginPath()
      for (; i < twists.at.length && twists.at[i] < run.to; i++) {
        ctx.moveTo(twists.lines[i * 4], twists.lines[i * 4 + 1])
        ctx.lineTo(twists.lines[i * 4 + 2], twists.lines[i * 4 + 3])
      }
      ctx.strokeStyle = toneOf(run.color) === 'light' ? mixHex(run.color, '#000000', 0.16) : mixHex(run.color, '#ffffff', 0.45)
      ctx.stroke()
    }
    ctx.restore()
  }

  return <Shape sceneFunc={sceneFunc} listening={false} perfectDrawEnabled={false} />
}

export function ThreadPin({ x, y, width, color }: { x: number; y: number; width: number; color: string }) {
  const r = width * 3
  function sceneFunc(context: Konva.Context, shape: Konva.Shape) {
    const ctx = context._context
    // The highlight stays at the top left of the page while the route is turned.
    const turn = (-shape.getAbsoluteRotation() * Math.PI) / 180
    ctx.save()
    ctx.rotate(turn)
    const shine = ctx.createRadialGradient(-r / 3, -r * 0.4, r / 15, 0, 0, r * 1.07)
    shine.addColorStop(0, '#ffffff')
    shine.addColorStop(0.35, mixHex(color, '#ffffff', 0.25))
    shine.addColorStop(1, mixHex(color, '#000000', 0.3))
    castShadow(context, shape, width * 2, width * 1.8, width * 2.4)
    ctx.fillStyle = shine
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  return <Shape x={x} y={y} sceneFunc={sceneFunc} listening={false} perfectDrawEnabled={false} />
}
