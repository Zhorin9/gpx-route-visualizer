import { useEffect, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { FORMATS } from '../../core/formats/registry'
import { terrainHeightOf, terrainKind } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import { itemPlace, modelsOnFrame } from './scenes'
import { useModelStates } from './useModelPicture'

const DOTS = 220

// The models standing on a slide, over its thumbnail.
export default function ItemThumbs({ index }: { index: number }) {
  const items = useAppStore(useShallow((s) => modelsOnFrame(s, index)))
  return items.length ? <Models index={index} /> : null
}

function Models({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const items = useAppStore(useShallow((s) => modelsOnFrame(s, index)))
  const placements = useAppStore((s) => s.placements)
  const slides = useAppStore((s) => s.slides)
  const aspectKey = useAppStore((s) => s.aspectKey)
  const pictures = useModelStates(useShallow((s) => items.map((m) => s.last[terrainKind(m.id)]?.picture)))
  const { w, h } = FORMATS[aspectKey]
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const k = DOTS / w
    ctx.canvas.width = DOTS
    ctx.canvas.height = Math.round(h * k)
    ctx.imageSmoothingQuality = 'high'
    items.forEach((m, i) => {
      const place = itemPlace({ terrainModels: items, placements, slides, aspectKey }, m, index)
      const picture = pictures[i]
      if (place && picture?.width) ctx.drawImage(picture, place.x * k, place.y * k, m.width * k, terrainHeightOf(m) * k)
    })
  }, [items, pictures, placements, slides, aspectKey, index, w, h])
  return <canvas ref={ref} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
}
