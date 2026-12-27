import { collageTone, withContrast } from '../../store/slices/mediaSlice'
import { selectTrack } from '../../store/derived'
import { mixHex, toneOf, type Tone } from '../../utils/color'
import type { AppState, SliceContext } from '../../store/types'
import { mapStyle } from './model/styles'
import { sketchPalette } from './sketch/draw'
import { seedOf } from '../../store/derived'
import type { SketchLayers } from './sketch/tiles'
import type { PaperGround } from './paper/cut'
import type { PaperArea } from './paper/area'
import { paperOf, type MapSettings } from '../../core/model/map'
import { PAPER_LOOKS } from '../../core/model/paper'
import { covers } from './terrain/heights'

export interface MapSlice {
  // By route seed; null when fetching failed. Outside the history, like the routes' points.
  sketchLayers: Record<number, SketchLayers | null>
  loadSketchLayers: (retry?: boolean) => void
  // The same for the paper mountains, whose ground grows with the view.
  paperGrounds: Record<number, PaperGround | null>
  loadPaperGround: (area: PaperArea) => Promise<PaperGround | null>
  updateMap: (patch: Partial<MapSettings>) => void
  showMapBackground: () => void
}

export function drawnTone(map: MapSettings): Tone {
  if (map.kind === 'sketch') return toneOf(sketchPalette(map).paper)
  if (map.kind === 'paper') return PAPER_LOOKS[paperOf(map).palette].tone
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

const threadOf = (map: MapSettings) => (map.kind === 'paper' ? PAPER_LOOKS[paperOf(map).palette].thread : null)

// With auto contrast the paper brings its thread's colour and takes it away when it goes; one picked meanwhile stays.
function withThread(s: AppState, from: string | null, to: string | null, patch: Partial<AppState>): Partial<AppState> {
  if (!s.collage.autoContrast || from === to || (from && s.routeStyle.color !== from)) return patch
  const color = to ?? (patch.statsStyle ?? s.statsStyle).color
  return { ...patch, routeStyle: { ...(patch.routeStyle ?? s.routeStyle), color } }
}

const loading = new Set<number>()
let lastPaperRequest = 0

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
    paperGrounds: {},
    loadPaperGround: async (area) => {
      const points = selectTrack(get())?.points
      if (!points) return null
      const seed = seedOf(points)
      const shown = get().paperGrounds[seed] ?? null
      if (shown && covers(shown.heights.rect, area.needed)) return shown
      const request = (lastPaperRequest += 1)
      const ground = await import('./paper/ground').then((m) => m.paperGround(seed, points, area.needed, area.wanted)).catch(() => null)
      // A failed fetch keeps the ground there was; an overtaken one leaves the newer in place.
      if (request === lastPaperRequest || !get().paperGrounds[seed]) set((s) => ({ paperGrounds: { ...s.paperGrounds, [seed]: ground ?? shown } }))
      return ground ?? shown
    },
    updateMap: (patch) =>
      commit(`map:${Object.keys(patch).join()}`, (s) => {
        const map = { ...s.map, ...patch }
        if (s.collage.bgKind !== 'map') return { map }
        return withThread(s, threadOf(s.map), threadOf(map), { map, ...withContrast(s, s.collage, mapTone(s.map), mapTone(map)) })
      }),
    showMapBackground: () => commit('collage:background', (s) =>
        withThread(s, null, threadOf(s.map), withContrast(s, { ...s.collage, bgKind: 'map' }, collageTone(s.collage), mapTone(s.map))),
      ),
  }
}
