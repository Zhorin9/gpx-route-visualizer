import { FORMATS } from '../formats/registry'
import { clamp } from '../../utils/math'
import { samePlace, type NamedPlace } from '../../utils/samePlace'
import type { AspectKey, SlideId } from '../../types'

export const TERRAIN_MODEL_KIND = 'terrainModel'
export const terrainKind = (id: number) => `${TERRAIN_MODEL_KIND}:${id}`
export const terrainIdOf = (kind: string): number | null => (kind.startsWith(`${TERRAIN_MODEL_KIND}:`) ? Number(kind.slice(TERRAIN_MODEL_KIND.length + 1)) : null)

// What the person decided about a sight of the map; what is left out stays as the model has it.
export interface SightChoice extends NamedPlace {
  shown?: boolean
  labelled?: boolean
  text?: string
}

// The document's own copy of what the engine takes, so a saved project doesn't hang on the engine's code.
export interface TerrainSettings {
  look: 'real' | 'kraina' | 'origami' | 'table'
  light: 'day' | 'night'
  weather: 'none' | 'sun' | 'clouds'
  // How much land around the route: 1 is the usual block, 2 one with sides twice as long.
  area: number
  terrainHeight: number
  groundThickness: number
  // 0–2, 1 as many as the land asks for.
  trees: number
  houses: number
  // Degrees the sun is turned by.
  sun: number
  routeWidth: number
  // What the project's places on the route show on the land.
  boards: 'none' | 'names' | 'photos' | 'both'
  boardSize: number
  sights: readonly SightChoice[]
  // Printed on the map under the land; without it the places of the ride are, and nothing when empty.
  title?: string
}

export interface TerrainView {
  yaw: number
  pitch: number
  zoom: number
  // On a slide of its own: how far the block was moved, in parts of the slide.
  x?: number
  y?: number
}

// A slide that is the land from edge to edge: the first one's background, or a further slide.
export interface TerrainScene {
  settings: TerrainSettings
  view: TerrainView
  // The flat route is drawn over it too.
  showRoute: boolean
  // The land fades under the title and the stats.
  haze: boolean
}

// The look whose land stands on a printed map. The map takes in more of the world, so it needs land of its own.
export const onPrintedMap = (look: TerrainSettings['look']) => look === 'table'

export const TERRAIN_BACKGROUND = 'background'

export interface TerrainModelItem {
  id: number
  slide: SlideId
  // Off its usual place in each format, until it is placed by hand.
  x: number
  y: number
  width: number
  settings: TerrainSettings
  view: TerrainView
  // The flat route stays on the slide next to the model.
  routeOutside: boolean
}

export const DEFAULT_TERRAIN_SETTINGS: TerrainSettings = { look: 'real', light: 'day', weather: 'none', area: 1, terrainHeight: 1, groundThickness: 1, trees: 1, houses: 1, sun: 0, routeWidth: 1, boards: 'both', boardSize: 1, sights: [] }
export const DEFAULT_TERRAIN_VIEW: TerrainView = { yaw: 335, pitch: 40, zoom: 1 }

// The picture's height for each unit of its width: the block fits it closely whichever way it is turned.
export const TERRAIN_ASPECT = 0.8
export const MIN_TERRAIN_WIDTH = 300
export const MAX_TERRAIN_WIDTH = 2400

export const terrainHeightOf = (item: Pick<TerrainModelItem, 'width'>) => item.width * TERRAIN_ASPECT

export function defaultTerrainWidth(key: AspectKey): number {
  const { w, h, columns } = FORMATS[key]
  return Math.round(Math.min(columns?.routeW ?? w, (h * 0.8) / TERRAIN_ASPECT))
}

// Under the title and the stats; in landscape beside them, where the route goes. Around one middle whatever the width.
export function terrainPlace(item: Pick<TerrainModelItem, 'x' | 'y' | 'width'>, key: AspectKey): { x: number; y: number } {
  const { w, h, columns } = FORMATS[key]
  const usual = defaultTerrainWidth(key) * TERRAIN_ASPECT
  const middleY = columns ? h / 2 : Math.min(h * 0.25, h - usual) + usual / 2
  return { x: (columns?.routeW ?? w) / 2 - item.width / 2 + item.x, y: middleY - terrainHeightOf(item) / 2 + item.y }
}

export const terrainScene = (scene: Partial<TerrainScene> | undefined): TerrainScene => ({
  settings: { ...DEFAULT_TERRAIN_SETTINGS, ...scene?.settings },
  view: { ...DEFAULT_TERRAIN_VIEW, ...scene?.view },
  showRoute: scene?.showRoute ?? false,
  haze: scene?.haze ?? true,
})

// The colour of the ground around the block, for what is told from one colour: the ink, a slide beside it.
const GROUNDS = { real: { day: '#2d2c2c', night: '#131720' }, kraina: { day: '#e3d3b8', night: '#1b2534' }, origami: { day: '#d8d5cd', night: '#262f3f' }, table: { day: '#5a3c28', night: '#2b2e3a' } } as const
export const terrainGround = (scene: Partial<TerrainScene> | undefined): string => GROUNDS[scene?.settings?.look ?? DEFAULT_TERRAIN_SETTINGS.look][scene?.settings?.light ?? 'day']

type Shot = 'corner' | 'along' | 'low' | 'top' | 'close'
export const TERRAIN_SHOTS: Record<Shot, TerrainView> = {
  corner: DEFAULT_TERRAIN_VIEW,
  along: { yaw: 0, pitch: 38, zoom: 1 },
  low: { yaw: 350, pitch: 24, zoom: 1 },
  top: { yaw: 0, pitch: 75, zoom: 1 },
  close: { yaw: 348, pitch: 32, zoom: 2, x: 0, y: 0.16 },
}
// A map on a table is looked at from higher up, so that it can be read.
const MAP_VIEW: TerrainView = { yaw: 348, pitch: 50, zoom: 1 }
export const usualView = (look: TerrainSettings['look']): TerrainView => (onPrintedMap(look) ? MAP_VIEW : DEFAULT_TERRAIN_VIEW)
export const shotView = (shot: Shot, look: TerrainSettings['look']): TerrainView => (shot === 'corner' ? usualView(look) : TERRAIN_SHOTS[shot])
// A model standing on a slide is always whole; it grows with its frame.
export const shotsOf = (key: string): Shot[] => (terrainIdOf(key) == null ? ['corner', 'low', 'top', 'close'] : ['corner', 'along', 'low', 'top'])

export const MIN_SCENE_ZOOM = 0.4
export const MAX_SCENE_ZOOM = 5

// Finer steps than these can't be seen, and only fill the saved project with digits.
const round = (v: number, step: number) => Math.round(v * step) / step

export const cleanSceneView = ({ yaw, pitch, zoom, x = 0, y = 0 }: TerrainView): TerrainView => {
  const k = clamp(zoom, MIN_SCENE_ZOOM, MAX_SCENE_ZOOM)
  const far = 0.45 * Math.max(1, k)
  return { yaw: round(((yaw % 360) + 360) % 360, 100), pitch: round(clamp(pitch, 20, 85), 100), zoom: round(k, 1000), x: round(clamp(x, -far, far), 10000) || 0, y: round(clamp(y, -far, far), 10000) || 0 }
}

// The person's view as the engine takes it: on every format the untouched block stands clear of the title and the stats.
export function framedView(view: TerrainView, key: AspectKey, ribbon = false): Required<TerrainView> {
  const { w, h, columns } = FORMATS[key]
  const middle = terrainPlace({ x: 0, y: 0, width: 0 }, key)
  const square = !columns && h < w * 1.2
  const zoom = columns ? 0.68 : square ? 0.86 : 0.94
  const lower = square ? 0.04 : h > w * 1.5 ? 0.03 : 0
  return { yaw: view.yaw, pitch: view.pitch, zoom: view.zoom * zoom, x: (view.x ?? 0) + (ribbon ? 0 : middle.x / w - 0.5), y: (view.y ?? 0) + middle.y / h - 0.5 + lower }
}

// The part of the slide nothing lies over, in frame pixels.
export interface Room {
  x: number
  y: number
  w: number
  h: number
}

// How tall the whole block looks for each unit of its width, about: seen from above it is as tall as wide.
const blockAspect = (pitch: number) => {
  const p = (pitch * Math.PI) / 180
  return Math.sin(p) + 0.3 * Math.cos(p)
}

// The corner nearest to the eye reaches lower than the far one does up.
const ROOM_MIDDLE = 0.46

// A view that was only turned, never moved or brought closer, has the whole block in the room; the person's own framing stays.
export function viewInRoom(view: TerrainView, key: AspectKey, room: Room | null): TerrainView {
  if (!room || view.zoom !== 1 || view.x || view.y) return view
  const { w, h } = FORMATS[key]
  const usual = framedView(view, key)
  const tall = blockAspect(view.pitch)
  const zoom = Math.min(usual.zoom, Math.min(room.w, room.h / tall) / Math.min(w, h / tall))
  return cleanSceneView({ ...view, zoom: zoom / usual.zoom, x: (room.x + room.w / 2) / w - 0.5 - usual.x, y: (room.y + room.h * ROOM_MIDDLE) / h - 0.5 - usual.y })
}

// `undefined` takes a decision back.
export function withChoice(choices: readonly SightChoice[], sight: NamedPlace & { also?: readonly string[] }, patch: Partial<Pick<SightChoice, 'shown' | 'labelled' | 'text'>>): SightChoice[] {
  const old = choices.find((c) => samePlace(c, sight)) ?? { name: sight.name, lat: sight.lat, lon: sight.lon }
  const { shown, labelled, text, ...place } = { ...old, ...patch }
  const next: SightChoice = { ...place, ...(shown !== undefined && { shown }), ...(labelled !== undefined && { labelled }), ...(text !== undefined && { text }) }
  const rest = choices.filter((c) => c !== old)
  return shown === undefined && labelled === undefined && text === undefined ? rest : [...rest, next]
}
