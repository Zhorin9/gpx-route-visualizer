import { useEffect, useState } from 'react'
import { beginStageFrames, type FrameSource } from '../core/export/frameSource'
import { FORMATS } from '../core/formats/registry'
import { useAppStore } from '../store/useAppStore'
import { newCanvas } from '../utils/image'
import type { AspectKey } from '../types'

const PROOF_SCALE = 0.25

// Every slide side by side.
async function wholeCarousel(frames: FrameSource): Promise<HTMLCanvasElement> {
  const { aspectKey, slides } = useAppStore.getState()
  const width = FORMATS[aspectKey].w * PROOF_SCALE
  const { canvas, ctx } = newCanvas(Math.round(width * slides.length), Math.round(FORMATS[aspectKey].h * PROOF_SCALE))
  for (let i = 0; i < slides.length; i++) ctx?.drawImage(await frames.render(i, PROOF_SCALE), Math.round(i * width), 0)
  return canvas
}

// One render at a time: the frames take over the editor's stage until they end.
let queue: Promise<void> = Promise.resolve()

export default function useFormatProofs(formats: AspectKey[]): Partial<Record<AspectKey, string>> {
  const [proofs, setProofs] = useState<Partial<Record<AspectKey, string>>>({})

  useEffect(() => {
    let live = true
    queue = queue.then(async () => {
      if (!live) return
      const frames = await beginStageFrames({ proof: true })
      try {
        for (const key of formats) {
          if (!live) break
          await frames.useFormat(key)
          const url = (await wholeCarousel(frames)).toDataURL('image/png')
          if (live) setProofs((current) => ({ ...current, [key]: url }))
        }
      } finally {
        frames.end()
      }
    }).catch(() => {})
    return () => {
      live = false
    }
  }, [formats])

  return proofs
}
