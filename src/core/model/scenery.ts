import type { CollageStyle } from '../../types'

export type SceneryStyle = 'ridges' | 'lines' | WildStyle

// Drawn in colours of their own rather than under a sky.
export type WildStyle = 'planet' | 'cup' | 'beasts'

export const isWild = (style: SceneryStyle): style is WildStyle => style === 'planet' || style === 'cup' || style === 'beasts'

// dusk, dawn and night are skies: a wild style shows its own colours for any of them.
export type SceneryPalette = 'dusk' | 'dawn' | 'night' | 'project' | 'custom'

// The route's profile as a picture behind the whole frame.
export interface Scenery {
  style: SceneryStyle
  palette: SceneryPalette
  // The custom palette: the sky and the nearest ridge, the rest is blended between them.
  sky: string
  near: string
  // The sun or moon over the route's highest point.
  disc: boolean
  showRoute: boolean
}

// A slide's words over the mountains. An empty one is filled from the route; hiding them keeps what was typed.
export interface SceneryText {
  shown: boolean
  title?: string
  caption?: string
}

export const DEFAULT_SCENERY: Scenery = { style: 'ridges', palette: 'dusk', sky: '#f3dfc1', near: '#26130b', disc: true, showRoute: false }

// A saved project may miss a field added later.
export const sceneryOf = (collage: { scenery?: Partial<Scenery> }): Scenery => ({ ...DEFAULT_SCENERY, ...collage.scenery })

// The cover's other half: a slide of the same picture would only repeat it.
export function newSlideScenery(collage: CollageStyle): Scenery {
  const own = sceneryOf(collage)
  if (collage.bgKind !== 'scenery') return own
  return { ...own, style: own.style === 'cup' ? 'beasts' : 'cup' }
}
