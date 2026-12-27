import type Konva from 'konva'
import { useEffect, useRef } from 'react'
import { Circle, Group, Rect } from 'react-konva'
import SlideBox from '../../core/canvas/SlideBox'
import { MAX_MOOD_POINTS } from '../../core/model/mood'
import i18n from '../../i18n'
import { useAppStore } from '../../store/useAppStore'
import type { ProfileSlide } from '../../types'
import { UI_ONLY } from '../../utils/exportImage'
import { moodDrawing, type MoodScene } from './draw'
import { addPoint, movePoint, pointsOf } from './model'

let measuring: CanvasRenderingContext2D | null = null
const measureContext = () => (measuring ??= document.createElement('canvas').getContext('2d')!)

const cursor = (value: string) => (e: Konva.KonvaEventObject<MouseEvent>) => {
  e.target.getStage()!.container().style.cursor = value
}

// Over the drawn slide: a point is dragged, a click opens its note, a double click beside it adds one.
export default function MoodHits({ slide, index, scene }: { slide: ProfileSlide; index: number; scene: MoodScene }) {
  const updateMood = useAppStore((s) => s.updateMood)
  const showMoodPoint = useAppStore((s) => s.showMoodPoint)
  const active = useAppStore((s) => s.activeSlide === index)
  const dragging = useRef(false)
  const stop = () => {
    if (!dragging.current) return
    dragging.current = false
    useAppStore.getState().endDraft(true)
  }
  // A drag that loses its slide would leave the step open for every later change to join.
  useEffect(() => stop, [])
  const { route } = scene
  if (!route) return null
  const { lay, points, notes } = moodDrawing(measureContext(), slide, { ...scene, route })
  const { unit, face } = lay

  function add(e: Konva.KonvaEventObject<Event>) {
    const p = e.target.getRelativePointerPosition()
    if (!p) return
    const { at, mood } = lay.place(p.x + e.target.x(), p.y + e.target.y())
    const next = addPoint(points, at, mood)
    if (next === points) {
      if (points.length >= MAX_MOOD_POINTS) useAppStore.getState().showToast(i18n.t('mood.full', { max: MAX_MOOD_POINTS }))
      return
    }
    const id = Math.max(...next.map((point) => point.id))
    updateMood(index, `add:${id}`, (m) => ({ ...m, points: next }))
    showMoodPoint(index, id)
  }

  const open = (id: number) => ({ onClick: () => showMoodPoint(index, id), onTap: () => showMoodPoint(index, id) })
  return (
    <SlideBox slide={index}>
      <Group>
        <Rect x={0} y={lay.top} width={scene.w} height={lay.base - lay.top} fill="transparent" onDblClick={add} onDblTap={add} />
        {notes.map((n) => (
          <Rect key={n.id} x={n.x - n.w / 2} y={n.y - n.h / 2} width={n.w} height={n.h} fill="transparent" onMouseEnter={cursor('pointer')} onMouseLeave={cursor('')} {...open(n.id)} />
        ))}
        {points.map((p) => (
          <Group key={p.id}>
            {!p.face && active && <Circle name={UI_ONLY} listening={false} x={lay.x(p.at)} y={lay.y(p.mood)} radius={unit * 0.012} fill="#ffffff" stroke="#2d2b2b" strokeWidth={unit * 0.003} />}
            <Circle
              x={lay.x(p.at)}
              y={lay.y(p.mood)}
              radius={face * 1.3}
              fill="transparent"
              draggable
              onMouseEnter={cursor('grab')}
              onMouseLeave={cursor('')}
              onDragStart={() => {
                dragging.current = true
                useAppStore.getState().startDraft()
              }}
              onDragMove={(e) => {
                const to = lay.place(e.target.x(), e.target.y())
                updateMood(index, 'move', (m) => ({ ...m, points: movePoint(pointsOf(m, route), p.id, to.at, to.mood) }))
                const now = useAppStore.getState().slides[index]
                const at = now?.kind === 'profile' && now.mood?.points?.find((point) => point.id === p.id)
                if (at) e.target.position({ x: lay.x(at.at), y: lay.y(at.mood) })
              }}
              onDragEnd={stop}
              {...open(p.id)}
            />
          </Group>
        ))}
      </Group>
    </SlideBox>
  )
}
