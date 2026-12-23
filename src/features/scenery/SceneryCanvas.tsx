import { useEffect, useRef } from 'react'
import { FORMATS } from '../../core/formats/registry'
import { selectSeed } from '../../store/derived'
import { useRibbon } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { drawScenery } from './draw'
import { sceneryGround } from '../../core/model/sceneryColors'
import { sceneryOf, type Scenery } from '../../core/model/scenery'
import { useSceneryAccent, useSceneryData } from './useScenery'

// The user's own route in this look, not a stock picture. `index`: the part of it that falls on this slide.
export default function SceneryCanvas({ scenery: chosen, index = 0, cssWidth }: { scenery?: Scenery; index?: number; cssWidth: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const gradient = useAppStore((s) => s.collage.gradient)
  const own = useAppStore((s) => s.collage.scenery)
  const count = useAppStore((s) => s.slides.length)
  const seed = useAppStore(selectSeed)
  const { w, h, safeZone, columns } = useAppStore((s) => FORMATS[s.aspectKey])
  const across = useRibbon() && !chosen
  const accent = useSceneryAccent()
  const data = useSceneryData()
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const look = { gradient, scenery: chosen ?? sceneryOf({ scenery: own }) }
    const scale = (cssWidth * (window.devicePixelRatio || 1)) / w
    ctx.canvas.width = Math.round(w * scale)
    ctx.canvas.height = Math.round(h * scale)
    ctx.setTransform(scale, 0, 0, scale, across ? -index * w * scale : 0, 0)
    const frame = { w: across ? w * count : w, h, safeZone, titleAside: !!columns, seed }
    if (across || index === 0) return drawScenery(ctx, look, accent, data, frame)
    ctx.fillStyle = sceneryGround(look)
    ctx.fillRect(0, 0, w, h)
  }, [chosen, own, gradient, seed, w, h, safeZone, columns, accent, data, index, across, count, cssWidth])
  return <canvas ref={ref} className="scenery-thumb" aria-hidden="true" style={{ aspectRatio: `${w} / ${h}` }} />
}

export const SceneryThumb = ({ index }: { index: number }) => <SceneryCanvas index={index} cssWidth={110} />
