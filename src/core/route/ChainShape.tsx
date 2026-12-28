import { useMemo } from 'react'
import { Shape } from 'react-konva'
import type Konva from 'konva'
import type { RouteStyle } from '../../types'
import { contrastRatio, mixHex } from '../../utils/color'
import { CHAIN_STEP, layLoop, layStitch, STITCH_TONES } from '../canvas/stitches'
import type { RouteColoring } from './coloring'
import { chainLoops } from './chain'
import { colorRuns } from './colorRuns'
import { dashPattern } from './dash'
import type { RouteSegment } from './geometry'
import type { Sewn } from './RoutePainter'

// A thread less unlike the cloth than this gets a dark edge, or it can't be told from it.
const READABLE = 1.6

// The canvas's own pixels per one of the shape's, turned with it.
function toPixels(ctx: CanvasRenderingContext2D) {
  const { a, b, c, d, e, f } = ctx.getTransform()
  return { a, b, c, d, e, f }
}

// The route in chain stitch.
export default function ChainShape({ segment, style, coloring, sewn: { strand, cloth, ink } }: { segment: RouteSegment; style: RouteStyle; coloring: RouteColoring; sewn: Sewn }) {
  const dashed = segment.day ? segment.day.dashed : style.dashed
  const dotted = !segment.day && style.dotted
  const loops = useMemo(() => chainLoops(segment.points, strand * CHAIN_STEP, dashPattern({ dashed, dotted }, strand * 1.2)), [segment.points, strand, dashed, dotted])
  const runs = useMemo(
    () => (coloring.kind === 'solid' ? [{ color: coloring.color(segment), from: 0, to: segment.points.length / 2 - 1 }] : colorRuns(segment.positions, coloring.at)),
    [segment, coloring],
  )

  function sceneFunc(context: Konva.Context, shape: Konva.Shape) {
    const ctx = context._context
    const m = toPixels(ctx)
    ctx.save()
    // The shadow falls down the card however the route is turned.
    const scale = shape.getAbsoluteScale()
    const px = context.canvas.getPixelRatio() * Math.abs(scale.x) * strand
    ctx.setTransform(m.a, m.b, m.c, m.d, m.e + px * 0.25, m.f + px * 0.6)
    ctx.beginPath()
    for (const { ax, ay, bx, by } of loops) {
      ctx.moveTo(ax, ay)
      ctx.lineTo(bx, by)
    }
    ctx.lineCap = 'round'
    ctx.lineWidth = strand * 1.9
    ctx.strokeStyle = 'rgba(40,20,8,.3)'
    ctx.stroke()
    const faint = runs.map((r) => contrastRatio(r.color, cloth) < READABLE)
    if (faint.includes(true)) {
      ctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f)
      ctx.beginPath()
      let k = 0
      for (const { ax, ay, bx, by, at } of loops) {
        while (k < runs.length - 1 && runs[k].to <= at) k++
        if (!faint[k]) continue
        ctx.moveTo(ax, ay)
        ctx.lineTo(bx, by)
      }
      ctx.lineWidth = strand * 2.7
      ctx.strokeStyle = mixHex(cloth, ink, 0.55)
      ctx.stroke()
    }
    let run = 0
    loops.forEach(({ ax, ay, bx, by, at }, i) => {
      while (run < runs.length - 1 && runs[run].to <= at) run++
      layLoop(ctx, m, ax, ay, bx, by, strand, runs[run].color, i % STITCH_TONES)
    })
    ctx.restore()
  }

  return <Shape sceneFunc={sceneFunc} listening={false} perfectDrawEnabled={false} />
}

const PETALS = 12

export function FlowerShape({ x, y, strand, color, heart }: { x: number; y: number; strand: number; color: string; heart: string }) {
  function sceneFunc(context: Konva.Context) {
    const ctx = context._context
    const m = toPixels(ctx)
    ctx.save()
    const petal = (from: number, to: number, turn: number, w: number, ink: string, tone: number) => {
      const [c, s] = [Math.cos(turn) * strand, Math.sin(turn) * strand]
      layStitch(ctx, m, c * from, s * from, c * to, s * to, w * strand, ink, tone)
    }
    const under = mixHex(color, '#000000', 0.18)
    for (let i = 0; i < PETALS; i++) petal(0.9, 3.1, ((i + 0.5) / PETALS) * Math.PI * 2, 1.2, under, i)
    for (let i = 0; i < PETALS; i++) petal(0.8, 3.5, (i / PETALS) * Math.PI * 2, 1.15, color, i)
    for (let i = 0; i < 7; i++) petal(-0.9, 0.9, i * 0.9, 0.68, heart, i)
    ctx.restore()
  }
  return <Shape x={x} y={y} sceneFunc={sceneFunc} listening={false} perfectDrawEnabled={false} />
}
