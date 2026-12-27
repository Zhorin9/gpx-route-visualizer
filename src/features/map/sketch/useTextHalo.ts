import { useAppStore } from '../../../store/useAppStore'
import { needsSketchExtras } from '../../../core/model/map'
import { toneOf } from '../../../utils/color'
import { sketchPalette } from './draw'

// Over a drawn forest thin figures get lost: the colour to ring their letters with, or null on any other ground.
export function useTextHalo(textColor: string): string | null {
  return useAppStore((s) => {
    if (s.collage.bgKind !== 'map' || s.map.kind !== 'sketch' || !needsSketchExtras(s.map.sketch)) return null
    const { paper, ink } = sketchPalette(s.map)
    return toneOf(textColor) === toneOf(paper) ? ink : paper
  })
}
