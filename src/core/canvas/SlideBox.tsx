import type { ReactNode } from 'react'
import { Group } from 'react-konva'
import { FORMATS } from '../formats/registry'
import { useSlideBox } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'

// One slide on the stage; the children's coordinates start at its corner.
// Keyed by the slide: a node dragged over the border is made again on the next one, not left where the drag put it.
export default function SlideBox({ slide, id, children }: { slide: number; id?: string; children: ReactNode }) {
  const { w, h } = FORMATS[useAppStore((s) => s.aspectKey)]
  const box = useSlideBox(slide) ?? { x: 0, y: 0, w, h, rotation: 0 }
  const scale = box.w / w
  if (slide < 0) return null
  return (
    <Group key={slide} id={id} x={slide * w + box.x + box.w / 2} y={box.y + box.h / 2} offsetX={w / 2} offsetY={h / 2} scaleX={scale} scaleY={scale} rotation={box.rotation}>
      {children}
    </Group>
  )
}
