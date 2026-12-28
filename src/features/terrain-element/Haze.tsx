import { useMemo } from 'react'
import { Image as KonvaImage } from 'react-konva'
import { useShallow } from 'zustand/react/shallow'
import { FORMATS } from '../../core/formats/registry'
import { TERRAIN_BACKGROUND, terrainGround, terrainScene } from '../../core/model/terrainModel'
import { useAppStore } from '../../store/useAppStore'
import type { AppState } from '../../store/types'
import { mist, type MistBox } from './mist'
import { slidesAcross, textsArea } from './scenes'
import { useLayerAnimation } from '../../core/animation/layers'
import { lastViewKey, useModelStates } from './useModelPicture'

// Thick under all of the texts; it thins out only past them.
const PAST = { side: 140, over: 180, under: 90 }

function hazeBox(s: AppState): MistBox | null {
  const texts = textsArea(s)
  if (!texts) return null
  const { x, y, h, at } = texts
  const w = FORMATS[s.aspectKey].w * slidesAcross(s, TERRAIN_BACKGROUND)
  if (at === 'side') return { x: x - PAST.side, y: 0, w: w - x + PAST.side, h, toX: 1, toY: 0, fade: PAST.side }
  if (at === 'bottom') return { x: 0, y: y - PAST.over, w, h: h + PAST.over, toX: 0, toY: 1, fade: PAST.over }
  return { x: 0, y: 0, w, h: h + PAST.under, toX: 0, toY: -1, fade: PAST.under }
}

// The land grows pale towards the texts, as in a morning mist; over the bare ground it can't be seen.
export default function Haze() {
  const box = useAppStore(useShallow(hazeBox))
  const on = useAppStore((s) => terrainScene(s.collage.terrain).haze)
  const ground = useAppStore((s) => terrainGround(s.collage.terrain))
  const across = useAppStore((s) => FORMATS[s.aspectKey].w * slidesAcross(s, TERRAIN_BACKGROUND))
  const tall = useAppStore((s) => FORMATS[s.aspectKey].h)
  const picture = useModelStates((s) => s.files[lastViewKey(TERRAIN_BACKGROUND)] ?? s.files[TERRAIN_BACKGROUND] ?? s.last[TERRAIN_BACKGROUND]?.picture ?? null)
  // It comes with the texts it lies under.
  const { opacity } = useLayerAnimation('header')
  const image = useMemo(() => (on && box ? mist(picture, across, tall, box, ground) : null), [on, box, picture, across, tall, ground])
  return image && box && <KonvaImage image={image} x={box.x} y={box.y} width={box.w} height={box.h} opacity={opacity} listening={false} />
}
