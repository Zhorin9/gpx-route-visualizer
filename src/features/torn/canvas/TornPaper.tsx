import { Group, Shape } from 'react-konva'
import type Konva from 'konva'
import { edgeAngle, edgeShape } from '../../../core/torn/edge'
import type { TornEdge } from '../../../core/torn/model'
import { sizedFor } from '../../../utils/image'
import { bakeEdge } from '../bake'

interface Props {
  edges: TornEdge[]
  // Where the photo's box starts on the slide.
  top: number
  w: number
  h: number
  part: 'paper' | 'light'
}

// The torn edges of a photo: the paper goes under the picture, the light over it.
export default function TornPaper({ edges, top, w, h, part }: Props) {
  return (
    <Group clipX={0} clipY={-top} clipWidth={w} clipHeight={h} listening={false}>
      {edges.map((edge) => {
        const { image, x, y, w: width, h: height } = bakeEdge(edgeShape(edge, w))[part]
        return (
          <Group key={edge.side} x={w / 2} y={edge.y - top} rotation={edgeAngle(edge)}>
            <Shape
              listening={false}
              perfectDrawEnabled={false}
              sceneFunc={(ctx) => {
                const t = ctx._context.getTransform()
                ctx.drawImage(sizedFor(image, width * Math.hypot(t.a, t.b)), x, y, width, height)
              }}
            />
          </Group>
        )
      })}
    </Group>
  )
}

// The picture's side of every tear.
export function tornClip(edges: TornEdge[], top: number, w: number) {
  return (() => {
    const path = new Path2D()
    for (const edge of edges) path.addPath(bakeEdge(edgeShape(edge, w)).picture, new DOMMatrix().translate(w / 2, edge.y - top).rotate(edgeAngle(edge)))
    return [path]
  }) as unknown as (ctx: Konva.Context) => void
}
