import { Shape } from 'react-konva'
import type Konva from 'konva'
import { coreDash } from '../../../core/route/dash'
import type { RouteGeometry } from '../../../core/route/geometry'
import { useAppStore } from '../../../store/useAppStore'
import { channels } from '../../../utils/color'
import { newCanvas } from '../../../utils/image'
import { seededRandom } from '../../../utils/math'
import { sketchPalette } from './draw'

const TILE = 128
const grains = new Map<string, HTMLCanvasElement | null>()

// Specks of bare paper, as a crayon leaves them on a toothed sheet.
function grain(color: string): HTMLCanvasElement | null {
  if (grains.has(color)) return grains.get(color)!
  const { canvas, ctx } = newCanvas(TILE, TILE)
  if (ctx) {
    const [r, g, b] = channels(color)
    const random = seededRandom(33)
    const data = ctx.createImageData(TILE, TILE)
    for (let i = 0; i < data.data.length; i += 4) {
      const v = random()
      data.data.set([r, g, b, v > 0.62 ? (v - 0.62) * 640 : 0], i)
    }
    ctx.putImageData(data, 0, 0)
  }
  grains.set(color, ctx ? canvas : null)
  return grains.get(color)!
}

// Over the route's own line on a sketch map; it follows the line as far as it is drawn.
export default function Crayon({ geometry }: { geometry: RouteGeometry }) {
  const on = useAppStore((s) => s.collage.bgKind === 'map' && s.map.kind === 'sketch' && !!s.map.sketch.crayon && s.map.sketch.paper)
  const paper = useAppStore((s) => sketchPalette(s.map).paper)
  const style = useAppStore((s) => s.routeStyle)
  if (!on) return null

  function sceneFunc(context: Konva.Context, shape: Konva.Shape) {
    const ctx = context._context
    const tile = grain(paper)
    const pattern = tile && ctx.createPattern(tile, 'repeat')
    if (!pattern) return
    // The specks keep their size on the page however large the route is drawn.
    const scale = Math.abs(shape.getAbsoluteScale().x / (shape.getStage()?.scaleX() || 1)) || 1
    const width = style.coreWidth / scale
    pattern.setTransform(new DOMMatrix().scale(1.5 / scale))
    ctx.save()
    ctx.strokeStyle = pattern
    ctx.lineJoin = 'round'
    for (const segment of geometry.segments) {
      const { points } = segment
      if (segment.role === 'remaining' || points.length < 4) continue
      ctx.lineCap = segment.square ? 'square' : 'round'
      ctx.lineWidth = width * scale + 1 / scale
      ctx.setLineDash(coreDash(style, segment) ?? [])
      ctx.beginPath()
      ctx.moveTo(points[0], points[1])
      for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
      ctx.stroke()
    }
    ctx.restore()
  }

  return <Shape sceneFunc={sceneFunc} listening={false} perfectDrawEnabled={false} />
}
