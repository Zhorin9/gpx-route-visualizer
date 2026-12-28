import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { FORMATS } from '../../core/formats/registry'
import { TERRAIN_BACKGROUND, cleanSceneView, framedView, terrainHeightOf, terrainIdOf, terrainKind, terrainPlace, terrainScene, viewInRoom, type Room, type TerrainModelItem, type TerrainScene, type TerrainSettings, type TerrainView } from '../../core/model/terrainModel'
import { slideIndex } from '../../core/model/place'
import { tornOpening } from '../../core/torn/edge'
import { selectHeaderBottom } from '../../store/selectors'
import { terrainInSight } from '../../store/sceneryData'
import type { AppState } from '../../store/types'
import { useAppStore } from '../../store/useAppStore'
import type { AspectKey } from '../../types'
import { isRibbon } from '../../utils/layouts'
import { isTerrainSlide } from '../../utils/series'

// One thing the engine draws: a model standing on a slide, or the land filling one.
export interface Subject {
  key: string
  settings: TerrainSettings
  // As the engine takes it.
  view: TerrainView
  // In frame pixels.
  width: number
  height: number
  ground: boolean
}

export const itemSubject = (item: Pick<TerrainModelItem, 'id' | 'settings' | 'view' | 'width'>): Subject => ({
  key: terrainKind(item.id),
  settings: item.settings,
  view: cleanSceneView({ ...item.view, zoom: 1, x: 0, y: 0 }),
  width: item.width,
  height: terrainHeightOf(item),
  ground: false,
})

export const itemOf = (s: Pick<AppState, 'terrainModels'>, key: string) => s.terrainModels.find((m) => terrainKind(m.id) === key)

const UNTOUCHED: Partial<TerrainScene> = {}

// The first slide's background, a further slide by its id, or a model standing on a slide; undefined when there is no such scene.
export function sceneOf(s: Pick<AppState, 'collage' | 'slides' | 'terrainModels'>, key: string): Partial<TerrainScene> | undefined {
  if (terrainIdOf(key) != null) return itemOf(s, key)
  if (key === TERRAIN_BACKGROUND) return s.collage.bgKind === 'terrain' ? (s.collage.terrain ?? UNTOUCHED) : undefined
  const slide = s.slides.find((sl) => sl.id === key)
  return slide && isTerrainSlide(slide) ? (slide.terrain ?? UNTOUCHED) : undefined
}

type Placing = Pick<AppState, 'terrainModels' | 'placements' | 'slides' | 'aspectKey'>

// In frame pixels from the left edge of a slide.
export function itemPlace(s: Placing, item: TerrainModelItem, from: number): { x: number; y: number } | null {
  const placed = s.placements[terrainKind(item.id)]
  const own = placed?.x != null && placed.y != null
  const at = slideIndex(s.slides, own ? placed.slide : item.slide)
  const { x, y } = own ? { x: placed.x!, y: placed.y! } : terrainPlace(item, s.aspectKey)
  return at < 0 ? null : { x: (at - from) * FORMATS[s.aspectKey].w + x, y }
}

// A model may reach over the border of its slide.
export const modelsOnFrame = (s: Placing, slide: number) =>
  s.terrainModels.filter((m) => {
    const place = itemPlace(s, m, slide)
    return place && place.x < FORMATS[s.aspectKey].w && place.x + m.width > 0
  })

export function sceneSubject(key: string, scene: Partial<TerrainScene>, aspectKey: AspectKey, across: number, room: Room | null = null): Subject {
  const { settings, view } = terrainScene(scene)
  const { w, h } = FORMATS[aspectKey]
  return { key, settings, view: framedView(viewInRoom(cleanSceneView(view), aspectKey, room), aspectKey, across > 1), width: w * across, height: h, ground: true }
}

// Side by side as one picture, the slides carry the land across all of them.
export const slidesAcross = (s: Pick<AppState, 'slides' | 'carouselKind'>, key: string) => (key === TERRAIN_BACKGROUND && isRibbon(s.slides, s.carouselKind) ? s.slides.length : 1)

// Less than this part of the slide left open isn't worth a block.
const LEAST_ROOM = 0.15

// What a torn photo leaves of the first slide; null when nothing lies over the land.
export function roomOf(s: Pick<AppState, 'slides' | 'carouselKind' | 'aspectKey'>, key: string): Room | null {
  if (key !== TERRAIN_BACKGROUND || isRibbon(s.slides, s.carouselKind)) return null
  const { w, h, columns } = FORMATS[s.aspectKey]
  const open = tornOpening(s.slides[0], w, h)
  if (!open) return null
  const [top, bottom] = [Math.max(0, open.top), Math.min(h, open.bottom)]
  return bottom - top < h * LEAST_ROOM ? null : { x: 0, y: top, w: columns?.routeW ?? w, h: bottom - top }
}

// Where the title and the stats stand on the first slide, in frame pixels.
export function textsArea(s: AppState): { x: number; y: number; w: number; h: number; at: 'side' | 'top' | 'bottom' } | null {
  const { w, h, columns } = FORMATS[s.aspectKey]
  if (columns) return { x: columns.routeW, y: 0, w: w - columns.routeW, h, at: 'side' }
  const title = s.texts.find((t) => t.role === 'title')
  if (title && title.y > h / 2) return { x: 0, y: title.y, w, h: h - title.y, at: 'bottom' }
  const bottom = selectHeaderBottom(s)
  return bottom > 0 ? { x: 0, y: 0, w, h: bottom, at: 'top' } : null
}

export function selectSubject(s: AppState, key: string, view?: TerrainView): Subject | null {
  const item = itemOf(s, key)
  if (item) return itemSubject(view ? { ...item, view } : item)
  const scene = sceneOf(s, key)
  return scene ? sceneSubject(key, view ? { ...scene, view } : scene, s.aspectKey, slidesAcross(s, key), roomOf(s, key)) : null
}

// The scene a slide shows, by its key.
export function sceneAt(s: AppState, slide: number): string | null {
  if ((slide === 0 || isRibbon(s.slides, s.carouselKind)) && terrainInSight(s)) return TERRAIN_BACKGROUND
  const own = s.slides[slide]
  return slide > 0 && own && isTerrainSlide(own) && !isRibbon(s.slides, s.carouselKind) ? own.id : null
}

// What is being turned stays in front of the person: its slide, or the model they picked.
export function inFront(s: AppState, key: string): boolean {
  if (itemOf(s, key)) return s.selection?.kind === 'element' && s.selection.element === key
  return sceneAt(s, Math.min(s.activeSlide, s.slides.length - 1)) === key
}

export function useSubject(key: string): Subject | null {
  const scene = useAppStore((s) => sceneOf(s, key))
  const aspectKey = useAppStore((s) => s.aspectKey)
  const across = useAppStore((s) => slidesAcross(s, key))
  const room = useAppStore(useShallow((s) => roomOf(s, key)))
  return useMemo(() => (scene ? sceneSubject(key, scene, aspectKey, across, room) : null), [key, scene, aspectKey, across, room])
}
