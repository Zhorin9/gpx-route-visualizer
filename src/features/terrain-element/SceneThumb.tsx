import { useEffect, useRef } from 'react'
import { FORMATS } from '../../core/formats/registry'
import { TERRAIN_BACKGROUND, terrainGround } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import { sceneOf, slidesAcross } from './scenes'
import { useModelStates } from './useModelPicture'

const DOTS = 220

// The last picture made, in small; the ground alone until there is one.
export default function SceneThumb({ sceneKey, index = 0 }: { sceneKey: string; index?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const picture = useModelStates((s) => s.last[sceneKey]?.picture)
  const ground = useAppStore((s) => terrainGround(sceneOf(s, sceneKey)))
  const { w, h } = useAppStore((s) => FORMATS[s.aspectKey])
  const across = useAppStore((s) => slidesAcross(s, sceneKey))
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.canvas.width = DOTS
    ctx.canvas.height = Math.round((DOTS * h) / w)
    ctx.fillStyle = ground
    ctx.fillRect(0, 0, DOTS, ctx.canvas.height)
    if (!picture || (across === 1 && index > 0)) return
    ctx.imageSmoothingQuality = 'high'
    const part = picture.width / across
    ctx.drawImage(picture, part * index, 0, part, picture.height, 0, 0, DOTS, ctx.canvas.height)
  }, [picture, ground, w, h, across, index])
  return <canvas ref={ref} className="scenery-thumb" aria-hidden="true" style={{ aspectRatio: `${w} / ${h}` }} />
}

export const BackgroundThumb = ({ index }: { index: number }) => <SceneThumb sceneKey={TERRAIN_BACKGROUND} index={index} />
