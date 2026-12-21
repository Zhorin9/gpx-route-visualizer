import { appliedTemplate } from '../../store/slices/templatesSlice'
import { useAppStore } from '../../store/useAppStore'
import { memoOne } from '../../utils/memo'
import type { SceneryData } from './model/bands'
import { selectSceneryData } from './model/select'
import { sceneryColors, type SceneryColors } from './model/colors'

export const useSceneryData = (): SceneryData | null => useAppStore(selectSceneryData)

const colorsOf = memoOne(sceneryColors)

// The route colour last picked on purpose (a style, a photo's theme, by hand), not the one now on the route:
// the automatic contrast turns that one into ink.
export const useSceneryAccent = () => useAppStore((s) => s.routeStyle.styleColor ?? appliedTemplate(s)?.route.color ?? s.routeStyle.color)

export function useSceneryColors(): SceneryColors {
  return colorsOf(useAppStore((s) => s.collage), useSceneryAccent())
}
