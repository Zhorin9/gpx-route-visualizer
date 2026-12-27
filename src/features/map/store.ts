import { collageTone, withContrast } from '../../store/slices/mediaSlice'
import { selectTrack } from '../../store/derived'
import { mixHex, toneOf, type Tone } from '../../utils/color'
import type { AppState, SliceContext } from '../../store/types'
import { mapStyle } from './model/styles'
import { sketchPalette } from './sketch/draw'
import { seedOf } from '../../store/derived'
import type { SketchLayers } from './sketch/tiles'
import type { SketchExtras } from './sketch/extras'
import type { MapSettings } from '../../core/model/map'

export interface MapSlice {
  // By route seed; null when fetching failed. Outside the history, like the routes' points.
  sketchLayers: Record<number, SketchLayers | null>
  loadSketchLayers: (retry?: boolean) => void
  // The same, for the peaks, forests and summits of the richer sketch.
  sketchExtras: Record<number, SketchExtras | null>
  loadSketchExtras: (retry?: boolean) => void
  updateMap: (patch: Partial<MapSettings>) => void
  showMapBackground: () => void
}

export function drawnTone(map: MapSettings): Tone {
  if (map.kind === 'sketch') return toneOf(sketchPalette(map).paper)
  if (map.dim >= 0.35) return 'dark'
  if (map.dim <= -0.35) return 'light'
  const style = mapStyle(map.styleId)
  return map.palette && typeof style.url === 'string' && !style.fixedPalette ? toneOf(map.palette.land) : style.tone
}

// A faded map takes on the tone of the ground under it.
function mapTone(map: MapSettings): Tone {
  const tone = drawnTone(map)
  if (map.opacity >= 1) return tone
  return toneOf(mixHex(tone === 'dark' ? '#2b2c30' : '#ecebe7', map.ground, 1 - map.opacity))
}

// The ribbon under the title is the sketch's own paper: it takes a new palette's colour, goes when another map
// comes and returns with the sketch. A badge in any other colour is the user's and stays.
function withRibbon(s: AppState, patch: Partial<AppState> & { map: MapSettings }): Partial<AppState> {
  const { map } = patch
  const texts = patch.texts ?? s.texts
  const title = texts.find((t) => t.role === 'title')
  const from = s.map.kind === 'sketch' && title?.badge?.shape === 'ribbon' && title.badge.color === sketchPalette(s.map).paper
  const comes = map.kind === 'sketch' && s.map.kind !== 'sketch' && map.sketch.ribbon
  if (!title || !(from || comes)) return patch
  const color = sketchPalette(map).paper
  const badge = map.kind !== 'sketch' ? undefined : from ? { ...title.badge!, color } : (title.badge ?? { shape: 'ribbon' as const, color })
  return { ...patch, map: { ...map, sketch: { ...map.sketch, ribbon: map.kind !== 'sketch' } }, texts: texts.map((t) => (t === title ? { ...t, badge } : t)) }
}

const loading = new Set<number>()
const loadingExtras = new Set<number>()

export function createMapSlice({ set, get, commit }: SliceContext): MapSlice {
  return {
    sketchLayers: {},
    loadSketchLayers: (retry = false) => {
      const points = selectTrack(get())?.points
      if (!points) return
      const seed = seedOf(points)
      if (loading.has(seed) || (!retry && seed in get().sketchLayers)) return
      loading.add(seed)
      import('./sketch/tiles')
        .then(({ fetchSketchLayers }) => fetchSketchLayers(points))
        .catch(() => null)
        .then((layers) => {
          loading.delete(seed)
          set((s) => ({ sketchLayers: { ...s.sketchLayers, [seed]: layers } }))
        })
    },
    sketchExtras: {},
    loadSketchExtras: (retry = false) => {
      const points = selectTrack(get())?.points
      if (!points) return
      const seed = seedOf(points)
      if (loadingExtras.has(seed) || (get().sketchExtras[seed] !== undefined && !(retry && get().sketchExtras[seed] === null))) return
      loadingExtras.add(seed)
      import('./sketch/extras')
        .then(({ fetchSketchExtras }) => fetchSketchExtras(points))
        .catch(() => null)
        .then((extras) => {
          loadingExtras.delete(seed)
          set((s) => ({ sketchExtras: { ...s.sketchExtras, [seed]: extras } }))
        })
    },
    updateMap: (patch) =>
      commit(`map:${Object.keys(patch).join()}`, (s) => {
        const map = { ...s.map, ...patch }
        return withRibbon(s, { map, ...(s.collage.bgKind === 'map' ? withContrast(s, s.collage, mapTone(s.map), mapTone(map)) : null) })
      }),
    showMapBackground: () => commit('collage:background', (s) => withContrast(s, { ...s.collage, bgKind: 'map' }, collageTone(s.collage), mapTone(s.map))),
  }
}
