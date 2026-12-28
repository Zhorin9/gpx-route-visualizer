import { memo } from 'react'
import { Layer, Shape } from 'react-konva'
import useSlideScene from '../hooks/useSlideScene'
import { useAppStore } from '../store/useAppStore'
import { useRibbon, useSlideDrawn } from '../store/selectors'
import { drawDataSlide, drawOverlays } from './drawSlide'
import { isDaysSlide, isMoodSlide, isPhotoSlide, isTerrainSlide, slideLook, slidePlace } from '../utils/series'
import DaysHits from '../features/days/DaysHits'
import MoodHits from '../features/mood/MoodHits'
import { TerrainSlideNode } from '../features/terrain-element/SceneNode'
import SlideBox from '../core/canvas/SlideBox'
import type { Slide } from '../types'

// Drawn straight on the stage's canvas, so files at 2× stay sharp.
function SlideShape({ index, draw }: { index: number; draw: (ctx: CanvasRenderingContext2D) => void }) {
  return (
    <SlideBox slide={index}>
      <Shape listening={false} sceneFunc={(context) => draw(context._context)} />
    </SlideBox>
  )
}

function SeriesLayer() {
  const panorama = useRibbon()
  const { projectLook: look, ...scene } = useSlideScene()
  const clocks = useAppStore((s) => s.cameraClocks)
  const onStage = useSlideDrawn()
  if (panorama || scene.slides.length < 2) return null
  const points = scene.route?.points ?? null

  const days = scene.slides.some((slide, i) => i > 0 && isDaysSlide(slide))
  const mood = scene.slides.some((slide, i) => i > 0 && isMoodSlide(slide))

  const drawn = (slide: Slide, i: number) => {
    const full = { ...scene, look: slideLook(slide, look) }
    if (isTerrainSlide(slide)) return <TerrainSlideNode key={slide.id} id={slide.id} index={i} width={scene.w} height={scene.h} />
    if (!isPhotoSlide(slide)) return <SlideShape key={i} index={i} draw={(ctx) => drawDataSlide(ctx, slide, full)} />
    const place = slide.overlays ? slidePlace(slide, scene.photos, points, clocks) : null
    if (!place || (!slide.overlays?.marker && slide.overlays?.miniMap === 'off')) return null
    return <SlideShape key={i} index={i} draw={(ctx) => drawOverlays(ctx, slide, full, place.index)} />
  }

  return (
    <Layer listening={days || mood}>
      {scene.slides.map((slide, i) => (i > 0 && onStage(i) ? drawn(slide, i) : null))}
      {days && scene.slides.map((slide, i) => (i > 0 && onStage(i) && isDaysSlide(slide) ? <DaysHits key={i} slide={slide} index={i} scene={{ ...scene, look: slideLook(slide, look) }} /> : null))}
      {mood && scene.slides.map((slide, i) => (i > 0 && onStage(i) && isMoodSlide(slide) ? <MoodHits key={slide.id} slide={slide} index={i} scene={{ ...scene, look: slideLook(slide, look) }} /> : null))}
    </Layer>
  )
}

export default memo(SeriesLayer)
