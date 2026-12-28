import { registerBackgroundKind } from '../../core/background/registry'
import { addStageOverlay, addStageUnderlay } from '../../core/canvas/chrome'
import BorderLabelHandles from './canvas/BorderLabelHandles'
import { registerCanvasElement } from '../../core/canvas/registry'
import { provideFrameUnderlay } from '../../core/export/frameSource'
import { IconMapPin, IconRoute } from '../../components/icons'
import { useHasRoute } from '../../store/selectors'
import { useAppStore } from '../../store/useAppStore'
import { selectSeed } from '../../store/derived'
import i18n from '../../i18n'
import MapCreditNode from './canvas/MapCreditNode'
import MapUnderlay from './canvas/MapUnderlay'
import { ensureFontLoaded } from '../../utils/fonts'
import { newCanvas } from '../../utils/image'
import type { AppState } from '../../store/types'
import { currentMapScene, renderMapImage, type MapScene } from './maplibre'
import { finishMap } from './model/mood'
import { mapWindow, type MapWindow } from './model/window'
import { slideBox } from '../../utils/wrappers'
import { FORMATS } from '../../core/formats/registry'
import { drawSketch } from './sketch/draw'
import Crayon from './sketch/Crayon'
import { addRouteDecoration } from '../../core/route/providers'
import { sketchArea } from './sketch/area'
import { sketchFrame } from './sketch/frame'
import { drawEmbroidery } from './embroidery/draw'
import { embroideryFrame } from './embroidery/frame'
import { drawPaper } from './paper/draw'
import { paperAreaOf, paperFrame } from './paper/frame'
import { MapCreditFields } from './panel/MapPanel'
import MapPage, { MapSettingsLink } from './panel/MapPage'
import { registerPanelSection } from '../../core/panel/registry'
import { MAP_CREDIT_KIND, SCALE_BAR_KIND, mapIsSeeThrough, needsSketchExtras, scaleBarOf } from '../../core/model/map'
import ScaleBarNode from './scaleBar/ScaleBarNode'
import ScaleBarFields from './scaleBar/ScaleBarFields'
import { currentCountries } from '../borders/countries'
import { borderScene, currentParks, viewOf } from '../borders/scene'
import { parkKey } from '../borders/parks'
import { bordersOf } from '../../core/model/borders'
import type { LonLat } from '../borders/geo'
import { landShown } from '../../store/sceneryData'
import { selectTrack } from '../../store/derived'
import { drawMapBorderMarks, mapBorderMarks, styleFonts } from './borderMarks'
import './map.css'

// The models of the land are made of the same data.
const useCreditDue = () => useAppStore((s) => s.collage.bgKind === 'map' || landShown(s))
// Kept when the map goes away, and back with it.
function useScaleBarShown() {
  const on = useAppStore((s) => s.collage.bgKind === 'map' && !!s.map.scaleBar?.shown)
  return useHasRoute() && on
}

async function renderSketchImage(state: AppState, scene: MapScene, { x, width }: MapWindow, scale: number): Promise<HTMLCanvasElement> {
  await ensureFontLoaded('Caveat')
  // The ground of a route moved a moment ago may still be on its way.
  const area = sketchArea(state, scene.fit)
  await Promise.all([state.loadSketchLayers(area), needsSketchExtras(state.map.sketch) && state.loadSketchExtras(area)])
  const { sketchLayers, sketchExtras } = useAppStore.getState()
  const frame = sketchFrame({ ...state, sketchLayers, sketchExtras }, scene.fit, scene.transform)
  const { canvas, ctx } = newCanvas(Math.round(width * scale), Math.round(frame.height * scale))
  if (ctx) drawSketch(ctx, frame, scale, x)
  return canvas
}

async function renderEmbroideryImage(state: AppState, scene: MapScene, { x, width }: MapWindow, scale: number): Promise<HTMLCanvasElement> {
  const area = sketchArea(state, scene.fit)
  await Promise.all([state.loadSketchLayers(area), state.loadSketchExtras(area)])
  const { sketchLayers, sketchExtras } = useAppStore.getState()
  const frame = embroideryFrame({ ...state, sketchLayers, sketchExtras }, scene.fit, scene.transform)
  const { canvas, ctx } = newCanvas(Math.round(width * scale), Math.round(frame.height * scale))
  if (ctx) drawEmbroidery(ctx, frame, scale, x)
  return canvas
}

async function renderPaperImage(state: AppState, scene: MapScene, { x, width }: MapWindow, scale: number): Promise<HTMLCanvasElement> {
  await ensureFontLoaded('Archivo')
  // The format being saved may need more ground than the preview has.
  const ground = scene.fit ? await state.loadPaperGround(paperAreaOf(state, scene.fit)) : null
  const frame = paperFrame(state, scene.fit, scene.transform, ground)
  const { canvas, ctx } = newCanvas(Math.round(width * scale), Math.round(frame.height * scale))
  if (ctx) drawPaper(ctx, frame, scale, x)
  return canvas
}

export function registerMap() {
  addRouteDecoration(Crayon)
  registerBackgroundKind({ kind: 'map', label: 'map.label', select: () => useAppStore.getState().showMapBackground(), Panel: MapSettingsLink })
  registerPanelSection({ id: 'map', label: 'map.label', tab: 'route', modes: ['map'], order: 35, Component: MapPage })
  addStageUnderlay(MapUnderlay)
  addStageOverlay(BorderLabelHandles)
  registerCanvasElement({
    kind: MAP_CREDIT_KIND,
    family: 'map',
    label: 'map.credit',
    meta: 'map.creditMeta',
    icon: <IconMapPin />,
    order: 90,
    // The licences ask for it through the whole film, not only once the numbers come.
    animationTrack: 'route',
    useIsAvailable: useCreditDue,
    Node: MapCreditNode,
    Editor: MapCreditFields,
    tab: 'route',
    subTab: 'map',
  })
  registerCanvasElement({
    kind: SCALE_BAR_KIND,
    family: 'map',
    label: 'map.scaleBar.label',
    meta: 'map.scaleBar.meta',
    icon: <IconRoute />,
    order: 89,
    useIsAvailable: useScaleBarShown,
    // Offered with the other elements while there is a map to measure and the bar is off.
    useShowAgain: () => {
      const hidden = useAppStore((s) => s.collage.bgKind === 'map' && !s.map.scaleBar?.shown)
      const hasRoute = useHasRoute()
      const updateMap = useAppStore((s) => s.updateMap)
      if (!hidden || !hasRoute) return null
      return () => updateMap({ scaleBar: { ...scaleBarOf(useAppStore.getState().map), shown: true } })
    },
    // Hides the bar and keeps its settings: the add key above brings it back as it was.
    remove: () => {
      const { map, updateMap } = useAppStore.getState()
      updateMap({ scaleBar: { ...scaleBarOf(map), shown: false } })
    },
    Node: ScaleBarNode,
    Editor: ScaleBarFields,
    tab: 'route',
    subTab: 'map',
  })

  let lastUnderlay: { key: string; refs: unknown[]; image: HTMLCanvasElement } | null = null
  provideFrameUnderlay(async (slide, scale) => {
    const scene = currentMapScene()
    const state = useAppStore.getState()
    if (state.collage.bgKind !== 'map' || !scene) return null
    const key = JSON.stringify([scene, slide, scale, state.aspectKey, selectSeed(state), currentCountries().version, styleFonts(state)])
    const refs = [state.routeSource, state.trackCache, state.slides, state.wrapper, state.sketchLayers, state.sketchExtras, state.paperGrounds, state.range, state.routeStyle, state.routeTransform, state.texts, state.statsContent, state.statsStyle, state.statsLayout]
    if (lastUnderlay?.key === key && lastUnderlay.refs.every((r, i) => r === refs[i])) return lastUnderlay.image
    const image = await renderUnderlay(state, scene, slide, scale)
    if (image) lastUnderlay = { key, refs, image }
    return image
  })
}

// The borders' names and strokes go over the finished map, so its mood doesn't fade them.
function withBorderMarks(image: HTMLCanvasElement, state: AppState, scene: MapScene, left: number, scale: number): HTMLCanvasElement {
  if (!bordersOf(scene.settings).shown || !scene.fit) return image
  const route = (selectTrack(state)?.points ?? []).map((p) => [p.lon, p.lat] as LonLat)
  const { w, h: height } = FORMATS[state.aspectKey]
  const width = w * state.slides.length
  const view = viewOf(scene.fit, scene.transform, width, height)
  const borderData = borderScene(route, currentCountries().countries, view)
  const marks = mapBorderMarks({ settings: scene.settings, fit: scene.fit, transform: scene.transform, scene: borderData, route, parks: currentParks(parkKey(route)), width, height, unit: w })
  const ctx = image.getContext('2d')
  ctx?.translate(-left * scale, 0)
  if (ctx) drawMapBorderMarks(ctx, marks, scene.settings, styleFonts(state), scale)
  return image
}

// Files redraw the map at their own resolution; if it can't load, saving without it needs the person's consent.
async function renderUnderlay(state: AppState, scene: MapScene, slide: number, scale: number) {
  const { w, h } = FORMATS[state.aspectKey]
  const part = mapWindow(state, { from: slide, count: 1 })
  if (!part.width) return null
  const finish = (map: HTMLCanvasElement) => finishMap(map, scene.settings, w, part.x, scale, !mapIsSeeThrough(scene.settings), selectSeed(state))
  if (scene.settings.kind === 'paper') return ontoSlide(finish(await renderPaperImage(state, scene, part, scale)), state, part, slide, scale)
  if (scene.settings.kind === 'embroidery') return ontoSlide(finish(await renderEmbroideryImage(state, scene, part, scale)), state, part, slide, scale)
  if (scene.settings.kind === 'sketch') return ontoSlide(finish(await renderSketchImage(state, scene, part, scale)), state, part, slide, scale)
  let map: HTMLCanvasElement
  try {
    map = finish(await renderMapImage(scene, part.width, h, scale, part.x))
  } catch {
    if (window.confirm(i18n.t('map.saveWithoutMap'))) return null
    throw new Error(i18n.t('map.loadFailed'))
  }
  // Outside the try: the map did load, so a failure here is not the map's.
  return ontoSlide(withBorderMarks(map, state, scene, part.x, scale), state, part, slide, scale)
}

// The drawn part laid on its slide; under a wrapper it shrinks into the first slide's box, as the route on it does.
function ontoSlide(map: HTMLCanvasElement, state: AppState, part: MapWindow, slide: number, scale: number): HTMLCanvasElement {
  const { w, h } = FORMATS[state.aspectKey]
  const box = slideBox(state, 0, w, h)
  if (!box && part.x === slide * w && part.width === w) return map
  const { canvas, ctx } = newCanvas(Math.round(w * scale), Math.round(h * scale))
  if (!ctx) return map
  ctx.scale(scale, scale)
  ctx.translate(-slide * w, 0)
  if (box) {
    ctx.translate(box.x + box.w / 2, box.y + box.h / 2)
    ctx.rotate((box.rotation * Math.PI) / 180)
    ctx.scale(box.w / w, box.w / w)
    ctx.translate(-w / 2, -h / 2)
  }
  ctx.drawImage(map, part.x, 0, map.width / scale, map.height / scale)
  return canvas
}
