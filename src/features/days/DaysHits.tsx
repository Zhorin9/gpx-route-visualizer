import type Konva from 'konva'
import { useRef } from 'react'
import { Group, Rect, Shape } from 'react-konva'
import SlideBox from '../../components/SlideBox'
import type { DaysField } from '../../store/types'
import { useAppStore } from '../../store/useAppStore'
import type { Slide } from '../../types'
import type { Box } from '../../utils/geometry'
import { coverLayout } from '../../utils/image'
import { barsLayout, picturePath, type BarRow } from './bars'
import { boardLayout } from './board'
import { bookLayout } from './book'
import { barsInput, type DaysScene } from './draw'
import { withDayEdit } from './model'

let measuring: CanvasRenderingContext2D | null = null
const measureContext = () => (measuring ??= document.createElement('canvas').getContext('2d')!)

type Over = Konva.KonvaEventObject<MouseEvent>
const cursor = (value: string) => (e: Over) => {
  e.target.getStage()!.container().style.cursor = value
}
const pointer = { onMouseEnter: cursor('pointer'), onMouseLeave: cursor('') }

// Invisible areas over the drawn slide: a row opens its day, a photo in it moves under the pointer.
export default function DaysHits({ slide, index, scene }: { slide: Slide; index: number; scene: DaysScene }) {
  const showDay = useAppStore((s) => s.showDay)
  const showDaysField = useAppStore((s) => s.showDaysField)
  const ctx = measureContext()
  const input = barsInput(ctx, slide, scene)
  if (!input.rows.length) return null
  const open = (field: DaysField) => ({ onClick: () => showDaysField(index, field), onTap: () => showDaysField(index, field) })
  const area = (box: Box) => <Rect x={box.x} y={box.y} width={box.w} height={box.h} fill="transparent" {...pointer} />

  if (input.poster.layout === 'board') {
    const { titleBox, subtitle, rows } = boardLayout(ctx, input)
    return (
      <SlideBox slide={index}>
        <Group x={index * scene.w}>
          <Group {...open('title')}>{area(titleBox)}</Group>
          {subtitle && <Group {...open('band')}>{area({ x: subtitle.x, y: subtitle.y - subtitle.size, w: subtitle.width, h: subtitle.size * 1.3 })}</Group>}
          {rows.map(
            ({ row, box }) =>
              row && (
                <Group key={row.key} onClick={() => showDay(index, row.key)} onTap={() => showDay(index, row.key)}>
                  {area(box)}
                </Group>
              ),
          )}
        </Group>
      </SlideBox>
    )
  }

  if (input.poster.layout === 'stamps') {
    const { titleBox, year, stamps, sum } = bookLayout(ctx, input)
    return (
      <SlideBox slide={index}>
        <Group x={index * scene.w}>
          <Group {...open('title')}>{area(titleBox)}</Group>
          {year && <Group {...open('band')}>{area({ x: year.x, y: year.y - year.size, w: year.width, h: year.size * 1.3 })}</Group>}
          {stamps.map(({ row, box }) => (
            <Group key={row.key} onClick={() => showDay(index, row.key)} onTap={() => showDay(index, row.key)}>
              {area(box)}
            </Group>
          ))}
          <Group {...open('closing')}>{area(sum.box)}</Group>
        </Group>
      </SlideBox>
    )
  }

  const lay = barsLayout(ctx, input)
  const { band } = lay
  return (
    <SlideBox slide={index}>
      <Group x={index * scene.w} clipX={0} clipY={0} clipWidth={scene.w} clipHeight={scene.h}>
        <Group {...open('title')}>{area(lay.title.box)}</Group>
        <Rect
          x={band.x + band.w / 2}
          y={band.y + band.h / 2}
          offsetX={band.w / 2}
          offsetY={band.h / 2}
          width={band.w}
          height={band.h}
          rotation={(band.angle * 180) / Math.PI}
          fill="transparent"
          {...pointer}
          {...open('band')}
        />
        {lay.rows.map((bar) => (
          <Group key={bar.row.key} onClick={() => showDay(index, bar.row.key)} onTap={() => showDay(index, bar.row.key)}>
            {area(bar.box)}
            {typeof bar.row.picture === 'number' && <PictureHit bar={bar} index={index} scene={scene} />}
          </Group>
        ))}
      </Group>
    </SlideBox>
  )
}

function PictureHit({ bar, index, scene }: { bar: BarRow; index: number; scene: DaysScene }) {
  const updateDays = useAppStore((s) => s.updateDays)
  const from = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const photo = scene.photos.get(bar.row.picture as number)
  const box = bar.picture
  if (!photo || !box) return null
  const { zoom = 1, offsetX = 0, offsetY = 0 } = bar.row.edit.crop ?? {}
  const { width, height } = photo.image

  function at(node: Konva.Node) {
    const p = node.getParent()!.getAbsoluteTransform().copy().invert().point(node.getStage()!.getPointerPosition()!)
    return p
  }

  return (
    <Shape
      draggable
      fill="transparent"
      sceneFunc={(context, shape) => {
        picturePath(context._context, { picture: box, slant: bar.slant })
        context.fillShape(shape)
      }}
      hitFunc={(context, shape) => {
        picturePath(context._context, { picture: box, slant: bar.slant })
        context.fillShape(shape)
      }}
      onMouseEnter={cursor('grab')}
      onMouseLeave={cursor('')}
      onDragStart={(e) => {
        from.current = { ...at(e.target), left: offsetX * box.w, top: offsetY * box.h }
      }}
      onDragMove={(e) => {
        // The area stays; the photo under it takes the move.
        e.target.position({ x: 0, y: 0 })
        if (!from.current) return
        const p = at(e.target)
        const c = coverLayout(width, height, box.w, box.h, zoom, from.current.left + p.x - from.current.x, from.current.top + p.y - from.current.y)
        const crop = { zoom, offsetX: (c.x - (box.w - c.width) / 2) / box.w, offsetY: (c.y - (box.h - c.height) / 2) / box.h }
        updateDays(index, `crop:${bar.row.key}`, (slide) => ({ days: withDayEdit(slide.days ?? {}, bar.row.key, { crop }) }))
      }}
      onDragEnd={(e) => {
        e.target.position({ x: 0, y: 0 })
        from.current = null
      }}
    />
  )
}
