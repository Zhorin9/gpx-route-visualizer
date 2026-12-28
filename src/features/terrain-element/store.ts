import {
  TERRAIN_BACKGROUND, DEFAULT_TERRAIN_SETTINGS, DEFAULT_TERRAIN_VIEW, MAX_TERRAIN_WIDTH, MIN_TERRAIN_WIDTH, defaultTerrainWidth, terrainHeightOf, terrainIdOf, terrainKind, terrainScene, withChoice, type SightChoice, type TerrainModelItem, type TerrainScene, type TerrainSettings, type TerrainView,
} from '../../core/model/terrainModel'
import { collageTone, withContrast } from '../../store/slices/mediaSlice'
import { isTerrainSlide } from '../../utils/series'
import { makeWaypoint, nextId } from '../../store/defaults'
import { styledWaypoint } from '../../store/newElementLook'
import { dropElement, duplicated, selected, slideInView } from '../../store/elements'
import { clamp } from '../../utils/math'
import type { NamedPlace } from '../../utils/samePlace'
import type { AppState, SliceContext } from '../../store/types'

const UNTOUCHED: Partial<TerrainScene> = {}

// The first slide's background, a further slide by its id, or a model standing on a slide; undefined when there is no such scene.
export function sceneOf(s: Pick<AppState, 'collage' | 'slides' | 'terrainModels'>, key: string): Partial<TerrainScene> | undefined {
  if (terrainIdOf(key) != null) return s.terrainModels.find((m) => terrainKind(m.id) === key)
  if (key === TERRAIN_BACKGROUND) return s.collage.bgKind === 'terrain' ? (s.collage.terrain ?? UNTOUCHED) : undefined
  const slide = s.slides.find((sl) => sl.id === key)
  return slide && isTerrainSlide(slide) ? (slide.terrain ?? UNTOUCHED) : undefined
}

export interface ScenePatch {
  settings?: Partial<TerrainSettings>
  view?: TerrainView
  showRoute?: boolean
  haze?: boolean
}

export interface TerrainModelSlice {
  addTerrainModel: () => string
  duplicateTerrainModel: (id: number) => void
  removeTerrainModel: (id: number) => void
  updateTerrainModel: (id: number, patch: Partial<Omit<TerrainModelItem, 'id' | 'width'>>) => void
  // Around its middle, wherever it stands.
  resizeTerrainModel: (id: number, width: number) => void
  // The land filling a slide (the background, or a slide by its id), or a model by its kind.
  // `step` tells apart changes that are steps of their own to undo.
  updateTerrainScene: (key: string, patch: ScenePatch, step?: string) => void
  chooseSight: (key: string, sight: NamedPlace & { also?: readonly string[] }, patch: Partial<Pick<SightChoice, 'shown' | 'labelled' | 'text'>>) => void
  addTownPlaces: (named: ReadonlyMap<number, string>, added: readonly { trackPos: number; text: string }[]) => void
}

export function createTerrainModelSlice({ get, commit }: SliceContext): TerrainModelSlice {
  return {
    addTownPlaces: (named, added) =>
      commit('waypoint:towns', (s) => {
        const first = nextId(s.waypoints)
        return {
          waypoints: [...s.waypoints.map((w) => (named.has(w.id) ? { ...w, text: named.get(w.id)! } : w)), ...added.map(({ trackPos, text }, i) => ({ ...styledWaypoint(s, makeWaypoint(first + i, trackPos)), text }))],
        }
      }),
    chooseSight: (key, sight, patch) => {
      const { sights } = terrainScene(sceneOf(get(), key)).settings
      get().updateTerrainScene(key, { settings: { sights: withChoice(sights, sight, patch) } }, `:${sight.name}:${Object.keys(patch).join()}`)
    },
    updateTerrainScene: (key, { settings, ...patch }, step = '') =>
      commit(`terrainModel:scene:${key}:${Object.keys({ ...patch, ...settings }).join()}${step}`, (s) => {
        const changed = (old: Partial<TerrainScene> | undefined): Partial<TerrainScene> => ({ ...old, ...patch, ...(settings && { settings: { ...terrainScene(old).settings, ...settings } }) })
        if (terrainIdOf(key) != null) return { terrainModels: s.terrainModels.map((m) => (terrainKind(m.id) === key ? { ...m, ...(patch.view && { view: patch.view }), settings: { ...DEFAULT_TERRAIN_SETTINGS, ...m.settings, ...settings } } : m)) }
        if (key !== TERRAIN_BACKGROUND) return { slides: s.slides.map((sl) => (sl.id === key && isTerrainSlide(sl) ? { ...sl, terrain: changed(sl.terrain) } : sl)) }
        const collage = { ...s.collage, terrain: changed(s.collage.terrain) }
        return withContrast(s, collage, collageTone(s.collage), collageTone(collage))
      }),
    addTerrainModel: () => {
      const s = get()
      const item: TerrainModelItem = {
        id: nextId(s.terrainModels),
        slide: slideInView(s).id,
        x: 0,
        y: 0,
        width: defaultTerrainWidth(s.aspectKey),
        settings: DEFAULT_TERRAIN_SETTINGS,
        view: DEFAULT_TERRAIN_VIEW,
        routeOutside: false,
      }
      commit(`terrainModel:add:${item.id}`, { terrainModels: [...s.terrainModels, item], ...selected(terrainKind(item.id)) })
      return terrainKind(item.id)
    },
    duplicateTerrainModel: (id) => {
      const s = get()
      const copy = duplicated(s, s.terrainModels, id, terrainKind)
      if (copy) commit(`terrainModel:add:${copy.id}`, { terrainModels: copy.items, ...copy.beside })
    },
    removeTerrainModel: (id) => commit('terrainModel:remove', (s) => ({ terrainModels: s.terrainModels.filter((m) => m.id !== id), ...dropElement(s, terrainKind(id)) })),
    updateTerrainModel: (id, patch) =>
      commit(`terrainModel:${id}:${Object.keys(patch).join()}`, (s) => ({ terrainModels: s.terrainModels.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
    resizeTerrainModel: (id, to) =>
      commit(`terrainModel:${id}:width`, (s) => {
        const item = s.terrainModels.find((m) => m.id === id)
        if (!item) return {}
        const width = clamp(Math.round(to), MIN_TERRAIN_WIDTH, MAX_TERRAIN_WIDTH)
        const dx = (item.width - width) / 2
        const dy = (terrainHeightOf(item) - terrainHeightOf({ width })) / 2
        const kind = terrainKind(id)
        const placed = s.placements[kind]
        return {
          terrainModels: s.terrainModels.map((m) => (m.id === id ? { ...m, width } : m)),
          ...(placed?.x != null && placed.y != null ? { placements: { ...s.placements, [kind]: { ...placed, x: placed.x + dx, y: placed.y + dy } } } : null),
        }
      }),
  }
}
