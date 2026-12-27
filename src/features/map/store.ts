import { collageTone, withContrast } from '../../store/slices/mediaSlice'
import { selectTrack } from '../../store/derived'
import { mixHex, toneOf, type Tone } from '../../utils/color'
import type { SliceContext } from '../../store/types'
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
        return { map, ...(s.collage.bgKind === 'map' ? withContrast(s, s.collage, mapTone(s.map), mapTone(map)) : null) }
      }),
    showMapBackground: () => commit('collage:background', (s) => withContrast(s, { ...s.collage, bgKind: 'map' }, collageTone(s.collage), mapTone(s.map))),
  }
}
