import { memo } from 'react'
import { Group, Layer, Shape } from 'react-konva'
import useSlideScene from '../hooks/useSlideScene'
import { useAppStore } from '../store/useAppStore'
import { useRibbon } from '../store/selectors'
import { drawDataSlide, drawOverlays } from '../utils/drawSlide'
import { isDaysSlide, slideKind, slideLook, slidePlace } from '../utils/series'
import DaysHits from '../features/days/DaysHits'
import SlideBox from './SlideBox'
import type { Slide } from '../types'

// Drawn straight on the stage's canvas, so files at 2× stay sharp.
function SlideShape({ index, x, draw }: { index: number; x: number; draw: (ctx: CanvasRenderingContext2D) => void }) {
  return (
    <SlideBox slide={index}>
      <Group x={x}>
        <Shape listening={false} sceneFunc={(context) => draw(context._context)} />
      </Group>
    </SlideBox>
  )
}

function SeriesLayer() {
  const panorama = useRibbon()
  const { projectLook: look, ...scene } = useSlideScene()
  const clocks = useAppStore((s) => s.cameraClocks)
  if (panorama || scene.slides.length < 2) return null
  const points = scene.route?.points ?? null

  const days = scene.slides.some((slide, i) => i > 0 && isDaysSlide(slide))

  const drawn = (slide: Slide, i: number) => {
    const full = { ...scene, look: slideLook(slide, look) }
    if (slideKind(slide) !== 'photos') return <SlideShape key={i} index={i} x={i * scene.w} draw={(ctx) => drawDataSlide(ctx, slide, full)} />
    const place = slide.overlays ? slidePlace(slide, scene.photos, points, clocks) : null
    if (!place || (!slide.overlays?.marker && slide.overlays?.miniMap === 'off')) return null
    return <SlideShape key={i} index={i} x={i * scene.w} draw={(ctx) => drawOverlays(ctx, slide, full, place.index)} />
  }

  return (
    <Layer listening={days}>
      {scene.slides.map((slide, i) => (i > 0 ? drawn(slide, i) : null))}
      {days && scene.slides.map((slide, i) => (i > 0 && isDaysSlide(slide) ? <DaysHits key={i} slide={slide} index={i} scene={{ ...scene, look: slideLook(slide, look) }} /> : null))}
    </Layer>
  )
}

export default memo(SeriesLayer)
