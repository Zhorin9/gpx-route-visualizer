import { mixHex, toneOf } from '../../utils/color'
import type { GradientStyle } from '../../types'
import { EMBROIDERY_LOOKS } from './embroidery'
import { embroideryOf, paperOf, type MapPalette, type MapSettings } from './map'
import { PAPER_LOOKS } from './paper'

// The map styles with colours of their own, which no palette repaints.
export const FIXED_PALETTES: Record<string, MapPalette> = {
  vintage: { land: '#f1e6cb', water: '#b4c2b1', green: '#d9d3a8', road: '#8a6a47', label: '#4a3520' },
  blueprint: { land: '#1d4e89', water: '#17406f', green: '#1d4e89', road: '#d6e8ff', label: '#eef6ff' },
  night: { land: '#0e1422', water: '#05070d', green: '#111a27', road: '#ffb347', label: '#8f99ad' },
  ink: { land: '#ffffff', water: '#d8d8d5', green: '#ffffff', road: '#141414', label: '#141414' },
}

// The colours the map is drawn in where they are not the style's own: a fixed look's, else the chosen palette.
export function mapColors(map: Pick<MapSettings, 'styleId' | 'palette'> & Partial<Pick<MapSettings, 'kind' | 'paper' | 'embroidery'>>): MapPalette | null {
  if (map.kind === 'paper') {
    const { stops, water, thread, ink, tone } = PAPER_LOOKS[paperOf(map).palette]
    return { land: stops[1], water, green: stops[2], road: thread, label: tone === 'dark' ? stops[5] : ink }
  }
  if (map.kind === 'embroidery') {
    const { cloth, route, ink, threads } = EMBROIDERY_LOOKS[embroideryOf(map).palette]
    return { land: cloth, water: threads.lake[0], green: threads.trees[1], road: route, label: ink }
  }
  // The sketch takes the palette whatever style the tiles had.
  return (map.kind === 'sketch' ? undefined : FIXED_PALETTES[map.styleId]) ?? map.palette
}

export function paletteFrom(gradient: Pick<GradientStyle, 'from' | 'to'>, textColor: string): MapPalette {
  const land = mixHex(gradient.from, gradient.to)
  const dark = toneOf(land) === 'dark'
  return {
    land,
    water: mixHex(land, dark ? '#4f7ca8' : '#7fa6c4', dark ? 0.35 : 0.4),
    green: mixHex(land, dark ? '#5d7f52' : '#8fae7a', 0.25),
    road: mixHex(land, textColor, 0.22),
    label: textColor,
  }
}
