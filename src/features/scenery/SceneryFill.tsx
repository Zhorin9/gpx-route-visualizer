import { Shape } from 'react-konva'
import type Konva from 'konva'
import { FORMATS } from '../../core/formats/registry'
import { selectSeed } from '../../store/derived'
import { useRibbon } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { drawScenery } from './draw'
import { sceneryGround } from '../../core/model/sceneryColors'
import { useSceneryAccent, useSceneryData } from './useScenery'

// A panorama and a ribbon carry the mountains across every slide; in a series they are the first slide's own, over a shared ground.
export default function SceneryFill({ width, height, slideWidth }: { width: number; height: number; slideWidth: number }) {
  const collage = useAppStore((s) => s.collage)
  const seed = useAppStore(selectSeed)
  const { safeZone, columns } = useAppStore((s) => FORMATS[s.aspectKey])
  const data = useSceneryData()
  const accent = useSceneryAccent()
  const w = useRibbon() ? width : slideWidth
  const ground = sceneryGround(collage)
  function sceneFunc(context: Konva.Context) {
    const ctx = context._context
    ctx.fillStyle = ground
    ctx.fillRect(0, 0, width, height)
    drawScenery(ctx, collage, accent, data, { w, h: height, safeZone, titleAside: !!columns, seed })
  }
  return <Shape sceneFunc={sceneFunc} perfectDrawEnabled={false} />
}
