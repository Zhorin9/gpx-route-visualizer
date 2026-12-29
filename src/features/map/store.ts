import { collageTone, withContrast } from '../../store/slices/mediaSlice'
import { selectTrack } from '../../store/derived'
import { mixHex, toneOf, type Tone } from '../../utils/color'
import type { AppState, SliceContext } from '../../store/types'
import { mapStyle } from './model/styles'
import { sketchPalette } from './sketch/draw'
import { seedOf } from '../../store/derived'
import type { Bbox } from './sketch/bbox'
import type { SketchLayers } from './sketch/tiles'
import type { SketchExtras } from './sketch/extras'
import type { PaperGround } from './paper/cut'
import type { PaperArea } from './paper/area'
import { embroideryOf, paperOf, type MapSettings } from '../../core/model/map'
import { EMBROIDERY_LOOKS } from '../../core/model/embroidery'
import { withEmbroideryColors } from '../../store/embroideryColors'
import { PAPER_LOOKS } from '../../core/model/paper'
import { covers } from './terrain/heights'

export interface MapSlice {
  // By route seed; null when fetching failed. Outside the history, like the routes' points.
  sketchLayers: Record<number, SketchLayers | null>
  loadSketchLayers: (area: Bbox | null, retry?: boolean) => Promise<void>
  // The same, for the peaks, forests and summits of the richer sketch.
  sketchExtras: Record<number, SketchExtras | null>
  loadSketchExtras: (area: Bbox | null, retry?: boolean) => Promise<void>
  // The same for the paper mountains, whose ground grows with the view.
  paperGrounds: Record<number, PaperGround | null>
  loadPaperGround: (area: PaperArea) => Promise<PaperGround | null>
  updateMap: (patch: Partial<MapSettings>) => void
  showMapBackground: () => void
}

export function drawnTone(map: MapSettings): Tone {
  if (map.kind === 'sketch') return toneOf(sketchPalette(map).paper)
  if (map.kind === 'paper') return PAPER_LOOKS[paperOf(map).palette].tone
  if (map.kind === 'embroidery') return EMBROIDERY_LOOKS[embroideryOf(map).palette].tone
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

const threadOf = (map: MapSettings) => (map.kind === 'paper' ? PAPER_LOOKS[paperOf(map).palette].thread : null)

// With auto contrast the paper brings its thread's colour and takes it away when it goes; one picked meanwhile stays.
function withThread(s: AppState, from: string | null, to: string | null, patch: Partial<AppState>): Partial<AppState> {
  if (!s.collage.autoContrast || from === to || (from && s.routeStyle.color !== from)) return patch
  const color = to ?? (patch.statsStyle ?? s.statsStyle).color
  return { ...patch, routeStyle: { ...(patch.routeStyle ?? s.routeStyle), color } }
}

let lastPaperRequest = 0

export function createMapSlice({ set, get, commit }: SliceContext): MapSlice {
  type Kept = Pick<MapSlice, 'sketchLayers' | 'sketchExtras'>
  const inFlight = new Map<string, Promise<void>>()
  const wanted: Partial<Record<keyof Kept, string>> = {}

  // What there was stays drawn until the new area comes, and also when it can't be fetched.
  function loadSketch<K extends keyof Kept>(kind: K, area: Bbox | null, fetchArea: (area: Bbox) => Promise<Kept[K][number]>, retry = false): Promise<void> {
    const points = selectTrack(get())?.points
    if (!points || !area) return Promise.resolve()
    const seed = seedOf(points)
    const key = [kind, seed, ...area].join()
    wanted[kind] = key
    const had = get()[kind][seed]
    if (had ? had.bbox.join() === area.join() : had === null && !retry) return Promise.resolve()
    const running = inFlight.get(key)
    if (running) return running
    const load = fetchArea(area)
      .catch(() => null)
      .then((got) => {
        inFlight.delete(key)
        // Overtaken by another area: only better than nothing.
        if (get()[kind][seed] && (!got || wanted[kind] !== key)) return
        set((s) => ({ [kind]: { ...s[kind], [seed]: got } }) as Partial<AppState>)
      })
    inFlight.set(key, load)
    return load
  }

  return {
    sketchLayers: {},
    loadSketchLayers: (area, retry) => loadSketch('sketchLayers', area, async (bbox) => (await import('./sketch/tiles')).fetchSketchLayers(bbox), retry),
    sketchExtras: {},
    loadSketchExtras: (area, retry) => loadSketch('sketchExtras', area, async (bbox) => (await import('./sketch/extras')).fetchSketchExtras(bbox), retry),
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
        const onMap = s.collage.bgKind === 'map'
        const next = withRibbon(s, { map, ...(onMap ? withContrast(s, s.collage, mapTone(s.map), mapTone(map)) : null) })
        return onMap ? withEmbroideryColors(s, withThread(s, threadOf(s.map), threadOf(map), next)) : next
      }),
    showMapBackground: () => commit('collage:background', (s) =>
        withEmbroideryColors(s, withThread(s, null, threadOf(s.map), withContrast(s, { ...s.collage, bgKind: 'map' }, collageTone(s.collage), mapTone(s.map)))),
      ),
  }
}
