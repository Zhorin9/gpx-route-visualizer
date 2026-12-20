import { forwardRef, useRef } from 'react'
import { Shape } from 'react-konva'
import type Konva from 'konva'
import { textShadow } from '../core/canvas/shadows'
import { channels } from '../utils/color'
import type { WarpedLine } from '../utils/warp'
import type { PhotoPlacement } from '../utils/photoFill'
import type { TextNode } from '../types'

type ShapeProps = Omit<Konva.ShapeConfig, 'sceneFunc' | 'hitFunc'>

export interface WarpedTextProps extends ShapeProps {
  node: TextNode
  line: WarpedLine
  // Letters past this count are not drawn yet (typing); the layout is the whole text's.
  shown: number
  fontSize: number
  fontStyle: string
  color: string
  photo?: { image: HTMLCanvasElement; place: PhotoPlacement } | null
}

// Letters on a curve, drawn one by one: hard shadow, outline, then the letters themselves.
const WarpedText = forwardRef<Konva.Shape, WarpedTextProps>(function WarpedText({ node, line, shown, fontSize, fontStyle, color, photo, ...rest }, ref) {
  const glyphs = line.glyphs.slice(0, shown)
  // createPattern copies its source, so make one per photo and canvas, not one per frame.
  const patternCache = useRef<{ c: CanvasRenderingContext2D; image: HTMLCanvasElement; pattern: CanvasPattern | null } | null>(null)

  function patternFor(c: CanvasRenderingContext2D, image: HTMLCanvasElement) {
    const cached = patternCache.current
    if (cached?.c === c && cached.image === image) return cached.pattern
    const pattern = c.createPattern(image, 'no-repeat')
    patternCache.current = { c, image, pattern }
    return pattern
  }

  function paint(c: CanvasRenderingContext2D, pass: { dx: number; dy: number; fill: string; stroke?: string; width?: number; soft?: boolean; pattern?: CanvasPattern | null }) {
    for (const g of glyphs) {
      c.save()
      c.translate(g.x + pass.dx, g.y + pass.dy)
      c.rotate((g.rotation * Math.PI) / 180)
      c.scale(1, g.scaleY)
      if (pass.stroke && pass.width) {
        c.lineJoin = 'round'
        c.lineWidth = pass.width
        c.strokeStyle = pass.stroke
        c.strokeText(g.ch, 0, 0)
      }
      if (pass.soft) {
        const shadow = textShadow(pass.fill)
        c.shadowColor = `rgba(${channels(shadow.shadowColor).join(',')},${shadow.shadowOpacity})`
        c.shadowBlur = shadow.shadowBlur
      }
      c.fillStyle = pass.fill
      if (pass.pattern && photo) {
        // Undo the letter's own rotation and stretch so the photo stays continuous across the line.
        const { place } = photo
        pass.pattern.setTransform(
          new DOMMatrix()
            .scaleSelf(1, 1 / g.scaleY)
            .rotateSelf(-g.rotation)
            .translateSelf(-g.x - pass.dx, -g.y - pass.dy)
            .translateSelf(place.x, place.y)
            .scaleSelf(place.scale),
        )
        c.fillStyle = pass.pattern
      }
      c.fillText(g.ch, 0, 0)
      c.restore()
    }
  }

  return (
    <Shape
      ref={ref}
      {...rest}
      width={line.width}
      height={line.height}
      sceneFunc={(ctx) => {
        const c = ctx._context
        c.font = `${fontStyle} ${fontSize}px "${node.fontFamily}"`
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        const outline = node.outlineEnabled ? node.outlineWidth * 2 : 0
        const hard = node.hardShadow
        if (hard) paint(c, { dx: hard.dx, dy: hard.dy, fill: hard.color, stroke: hard.color, width: outline })
        if (outline) paint(c, { dx: 0, dy: 0, fill: node.outlineColor, stroke: node.outlineColor, width: outline })
        const pattern = photo ? patternFor(c, photo.image) : null
        paint(c, { dx: 0, dy: 0, fill: color, soft: node.shadowEnabled && !hard, pattern })
      }}
      hitFunc={(ctx, shape) => {
        ctx.beginPath()
        ctx.rect(0, 0, line.width, line.height)
        ctx.closePath()
        ctx.fillStrokeShape(shape)
      }}
    />
  )
})

export default WarpedText
