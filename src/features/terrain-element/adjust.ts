import { create } from 'zustand'
import { cleanSceneView, terrainScene, viewInRoom, type TerrainView } from '../../core/model/terrainModel'
import type { AppState } from '../../store/types'
import { useAppStore } from '../../store/useAppStore'
import { usePlayback } from '../animation/playback'
import { newCanvas } from '../../utils/image'
import { selectBoards } from './boards'
import { failureOf, pictures, type Live, type PictureWant } from './pictures'
import { selectModelRoute } from './route'
import { inFront, itemOf, roomOf, sceneAt, sceneOf, selectSubject } from './scenes'
import { setLast, setProblem, wantOf } from './useModelPicture'

// How long the model rests before it is saved and drawn sharp.
const REST_MS = 200

interface Adjusting {
  key: string | null
  // Null while the model is being built.
  live: Live | null
}

// The one scene or model the person is turning now; its open model stands in for the picture on the slide.
export const useAdjusting = create<Adjusting>(() => ({ key: null, live: null }))

let view: TerrainView | null = null
let frame = 0
let resting: ReturnType<typeof setTimeout> | undefined
let sharp = false
let unwatch = () => {}
// How many times adjusting was ended, so that an opening put off for a moment doesn't undo a later end.
let ends = 0
const listeners = new Set<() => void>()

// Called whenever the open model's canvas has something new.
export function onLiveDrawn(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const announceDrawn = () => listeners.forEach((l) => l())

// A sharp picture comes in steps; each is shown.
export async function whileItGetsBetter<T>(work: () => Promise<T>): Promise<T> {
  let going = true
  const follow = () => {
    if (!going) return
    announceDrawn()
    requestAnimationFrame(follow)
  }
  requestAnimationFrame(follow)
  try {
    return await work()
  } finally {
    going = false
    announceDrawn()
  }
}

const savedView = (s: AppState, key: string) => cleanSceneView(terrainScene(sceneOf(s, key)).view)
const sameView = (a: TerrainView, b: TerrainView) => JSON.stringify(cleanSceneView(a)) === JSON.stringify(cleanSceneView(b))

function wantNow(): PictureWant | null {
  const { key } = useAdjusting.getState()
  const s = useAppStore.getState()
  const route = selectModelRoute(s)
  const subject = key && view && selectSubject(s, key, view)
  return subject && route ? wantOf(subject, route, 1, selectBoards(s, subject)) : null
}

function guarded(work: () => void) {
  try {
    work()
  } catch (err) {
    fail(err)
  }
}

function paint() {
  sharp = false
  frame ||= requestAnimationFrame(() => {
    frame = 0
    const { live } = useAdjusting.getState()
    const want = wantNow()
    if (!live || !want) return
    guarded(() => live.draw(want))
    announceDrawn()
  })
  clearTimeout(resting)
  resting = setTimeout(rest, REST_MS)
}

async function rest() {
  save()
  const { key, live } = useAdjusting.getState()
  const want = wantNow()
  if (!key || !live || !want) return
  try {
    sharp = (await whileItGetsBetter(() => live.sharpen(want))) && useAdjusting.getState().live === live
  } catch (err) {
    if (useAdjusting.getState().live === live) fail(err)
  }
}

function save() {
  const { key } = useAdjusting.getState()
  if (key && view && !sameView(view, savedView(useAppStore.getState(), key))) useAppStore.getState().updateTerrainScene(key, { view: cleanSceneView(view) })
}

function fail(err: unknown) {
  const { key } = useAdjusting.getState()
  stopAdjusting()
  if (key) setProblem(key, failureOf(err))
}

export function changeView(change: (view: TerrainView) => TerrainView) {
  const { key } = useAdjusting.getState()
  if (!view || !key) return
  const s = useAppStore.getState()
  // Moved and brought closer from where the block is seen; only turned, it goes on fitting the room by itself.
  const seen = viewInRoom(cleanSceneView(view), s.aspectKey, roomOf(s, key))
  const next = cleanSceneView(change(seen))
  const turned = next.zoom === seen.zoom && (next.x ?? 0) === (seen.x ?? 0) && (next.y ?? 0) === (seen.y ?? 0)
  view = turned ? { ...next, zoom: view.zoom, x: view.x, y: view.y } : next
  paint()
}

export function startAdjusting(key: string) {
  if (useAdjusting.getState().key === key) return
  stopAdjusting()
  usePlayback.getState().stop()
  const s = useAppStore.getState()
  if (!selectModelRoute(s)) return
  if (itemOf(s, key)) s.select({ kind: 'element', element: key })
  else {
    const slide = s.slides.findIndex((_, i) => sceneAt(s, i) === key)
    if (slide < 0) return
    if (!inFront(s, key)) s.setActiveSlide(slide)
    s.select(null)
  }
  view = savedView(useAppStore.getState(), key)
  sharp = false
  useAdjusting.setState({ key, live: null })
  setProblem(key, undefined)
  watch(key)
  const mine = () => useAdjusting.getState().key === key
  pictures.live(wantNow()!, () => mine() && fail(Object.assign(new Error('terrain model: context-lost'), { reason: 'context-lost' }))).then(
    (live) => {
      if (!mine() || useAdjusting.getState().live) return live.close()
      const want = wantNow()
      if (!want) return stopAdjusting()
      // Something is on its canvas before it takes the picture's place.
      guarded(() => live.draw(want))
      if (!mine()) return live.close()
      useAdjusting.setState({ live })
      clearTimeout(resting)
      resting = setTimeout(rest, REST_MS)
    },
    (err) => mine() && fail(err),
  )
}

export function stopAdjusting() {
  ends++
  const { key, live } = useAdjusting.getState()
  if (!key) return
  clearTimeout(resting)
  cancelAnimationFrame(frame)
  frame = 0
  unwatch()
  save()
  const want = wantNow()
  if (live && want && !sharp) keepCopy(live, want, key)
  view = null
  useAdjusting.setState({ key: null, live: null })
  live?.close()
}

// Seen until the sharp picture of the last view is ready.
function keepCopy(live: Live, want: PictureWant, key: string) {
  if (!live.canvas.width) return
  const { canvas, ctx } = newCanvas(live.canvas.width, live.canvas.height)
  ctx?.drawImage(live.canvas, 0, 0)
  setLast(key, want.route.key, canvas)
}

const landOf = (s: AppState, key: string) => {
  const { area, look } = terrainScene(sceneOf(s, key)).settings
  return `${area}|${look}`
}
const roomKey = (s: AppState, key: string) => JSON.stringify(roomOf(s, key))
const boardsKey = (s: AppState, key: string) => selectBoards(s, { key, settings: terrainScene(sceneOf(s, key)).settings }).key

// Undo, another light, another format: the open model follows the document. Leaving the slide or making a file ends it.
function watch(key: string) {
  const stops = (s: AppState) => s.exporting || !inFront(s, key)
  unwatch = useAppStore.subscribe((s, before) => {
    if (stops(s) || selectModelRoute(s)?.key !== selectModelRoute(before)?.key) return stopAdjusting()
    const saved = savedView(s, key)
    const turned = !sameView(saved, savedView(before, key))
    // Other land, or the same for another look, is another model. Not opened from in here: the store would call the new listener with this same change, without end.
    if (landOf(s, key) !== landOf(before, key)) {
      sharp = false
      if (turned) view = saved
      stopAdjusting()
      const mine = ends
      return queueMicrotask(() => ends === mine && startAdjusting(key))
    }
    const scene = sceneOf(s, key)
    if (scene === sceneOf(before, key) && s.aspectKey === before.aspectKey && boardsKey(s, key) === boardsKey(before, key) && roomKey(s, key) === roomKey(before, key)) return
    if (turned) {
      if (view && sameView(saved, view)) return
      view = saved
    }
    paint()
  })
}
