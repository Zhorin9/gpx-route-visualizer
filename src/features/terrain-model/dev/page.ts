import sample from '../../../../sample.gpx?raw'
import type { LatLon } from '../../../utils/gpx'
import { parseGpxText } from '../../../utils/gpx'
import { completeLand, DEFAULT_SETTINGS, DEFAULT_VIEW, loadLand, TerrainModel, TerrainModelError, type Land, type LightMode, type ModelFailure } from '..'

const FAILURES: Record<ModelFailure, string> = {
  'no-webgl2': 'Ta przeglądarka nie obsługuje WebGL2, więc makieta nie powstanie.',
  'context-lost': 'Karta graficzna przerwała rysowanie. Wczytaj plik jeszcze raz.',
  network: 'Nie udało się pobrać mapy lub wysokości. Sprawdź internet i wczytaj plik jeszcze raz.',
}

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const stage = el('stage')
const status = el<HTMLOutputElement>('status')
const phone = matchMedia('(pointer: coarse)').matches

let points: LatLon[] = []
let land: Land | null = null
let model: TerrainModel | null = null
let settings = { ...DEFAULT_SETTINGS }
let view = { ...DEFAULT_VIEW }
let loading = 0
let frame = 0
const times: Record<string, number> = {}

const fail = (err: unknown) => {
  status.value = err instanceof TerrainModelError ? FAILURES[err.reason] : `Błąd: ${err instanceof Error ? err.message : String(err)}`
  if (!(err instanceof TerrainModelError)) console.error(err)
}

function size() {
  const box = stage.getBoundingClientRect()
  const w = Math.min(box.width, (box.height * 4) / 5)
  const ratio = Math.min(devicePixelRatio, 2)
  return { width: Math.round(w * ratio), height: Math.round(w * 1.25 * ratio), css: w }
}

function report() {
  const ms = (k: string) => (k in times ? `${Math.round(times[k])} ms` : '…')
  status.value = [`Pobranie danych: ${ms('data')}`, `Budowa makiety: ${ms('build')}`, `Szybki obraz: ${ms('quick')}`, `Ostry obraz: ${ms('sharp')}`, `Pamięć karty (szacunek): ${model ? Math.round(model.gpuBytes / 1e6) : 0} MB`].join('\n')
}

function redraw() {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(async () => {
    if (!model) return
    try {
      const start = performance.now()
      model.draw(view)
      if (dragging.size) return
      // Reading a dot back waits for the graphics card.
      model.canvas.getContext('2d')?.getImageData(0, 0, 1, 1)
      times.quick = performance.now() - start
      const sharpening = performance.now()
      if (await model.sharpen(view)) {
        times.sharp = performance.now() - sharpening
        report()
      }
    } catch (err) {
      fail(err)
    }
  })
}

function close() {
  cancelAnimationFrame(frame)
  model?.dispose()
  model?.canvas.remove()
  model = null
}

function open() {
  close()
  if (!land) return
  const { width, height, css } = size()
  const start = performance.now()
  model = new TerrainModel(land, settings, { width, height, detail: phone ? 'low' : 'high', onLost: () => fail(new TerrainModelError('context-lost')) })
  model.canvas.style.width = `${css}px`
  stage.append(model.canvas)
  model.draw(view)
  times.build = performance.now() - start
  redraw()
}

async function load(next: LatLon[]) {
  const mine = ++loading
  points = next
  close()
  status.value = 'Pobieram mapę i wysokości…'
  try {
    const start = performance.now()
    const got = await completeLand(await loadLand(points), DEFAULT_SETTINGS.look)
    if (mine !== loading) return
    times.data = performance.now() - start
    land = got
    open()
  } catch (err) {
    if (mine === loading) fail(err)
  }
}

el<HTMLInputElement>('file').addEventListener('change', async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    await load(parseGpxText(await file.text()).points)
  } catch (err) {
    fail(err)
  }
})

function change(next: Partial<typeof settings>) {
  settings = { ...settings, ...next }
  try {
    model?.update(settings)
    redraw()
  } catch (err) {
    fail(err)
  }
}
el('light').addEventListener('change', (e) => change({ light: (e.target as HTMLSelectElement).value as LightMode }))
for (const key of ['terrainHeight', 'groundThickness'] as const) el(key).addEventListener('input', (e) => change({ [key]: Number((e.target as HTMLInputElement).value) }))
el('progress').addEventListener('input', (e) => {
  view = { ...view, progress: Number((e.target as HTMLInputElement).value) }
  redraw()
})
el('reset').addEventListener('click', () => {
  view = { ...DEFAULT_VIEW, progress: view.progress }
  redraw()
})
el('close').addEventListener('click', () => {
  close()
  status.value = 'Makieta zamknięta, pamięć karty oddana.'
})

const dragging = new Map<number, { x: number; y: number }>()
const zoomTo = (zoom: number) => (view = { ...view, zoom: Math.min(5, Math.max(0.5, zoom)) })
stage.addEventListener('pointerdown', (e) => {
  if (!(e.target instanceof HTMLCanvasElement)) return
  e.target.setPointerCapture(e.pointerId)
  dragging.set(e.pointerId, { x: e.clientX, y: e.clientY })
})
stage.addEventListener('pointermove', (e) => {
  const from = dragging.get(e.pointerId)
  if (!from) return
  const to = { x: e.clientX, y: e.clientY }
  if (dragging.size === 1) {
    view = { ...view, yaw: view.yaw - (to.x - from.x) * 0.35, pitch: Math.min(85, Math.max(20, view.pitch + (to.y - from.y) * 0.25)) }
  } else if (dragging.size === 2) {
    const other = [...dragging].find(([id]) => id !== e.pointerId)![1]
    const apart = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y)
    zoomTo((view.zoom * apart(to)) / Math.max(1, apart(from)))
  }
  dragging.set(e.pointerId, to)
  redraw()
})
for (const type of ['pointerup', 'pointercancel'] as const) {
  stage.addEventListener(type, (e) => {
    if (dragging.delete(e.pointerId)) redraw()
  })
}
stage.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    zoomTo(view.zoom * Math.exp(-e.deltaY * 0.0012))
    redraw()
  },
  { passive: false },
)
addEventListener('resize', () => {
  if (!model) return
  const { width, height, css } = size()
  model.canvas.style.width = `${css}px`
  model.resize(width, height)
  redraw()
})

// For scripts that check the engine.
Object.assign(window, { terrainTest: { load, loadLand, TerrainModel, times, get model() { return model }, get land() { return land } } })

void load(parseGpxText(sample).points)
