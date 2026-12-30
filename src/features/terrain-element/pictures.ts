import type { Captions, FilmFrame, FoundSight, Part, Land, ModelSettings, SightChoice, Town, TerrainModel } from '../terrain-model'
import { newCanvas } from '../../utils/image'
import { onPrintedMap, type TerrainView } from '../../core/model/terrainModel'
import { ensureFontLoaded } from '../../utils/fonts'
import type { LatLon } from '../../utils/gpx'
import { NO_BOARDS, type BoardSet } from './boards'

export type Failure = 'no-webgl2' | 'context-lost' | 'network' | 'failed'

export interface Route {
  key: string
  points: readonly LatLon[]
}

export interface PictureWant {
  route: Route
  // How much land around the route, 1 the usual.
  area?: number
  settings: ModelSettings
  view: TerrainView
  boards?: BoardSet
  // Names of the sights; none when left out.
  captions?: { choices: readonly SightChoice[]; size: number }
  width: number
  height: number
  // With the ground around the block, not cut out.
  ground?: boolean
  // Drawn in one go, with hard shadows: for tiny ones.
  quick?: boolean
}

// A moment of a film that ends with the wanted view. `part`: where the model's own frame lies in a picture that reaches past it.
export interface Shot {
  frame: FilmFrame
  part?: Part
}

// The model itself, open for the person to turn: `draw` at once, `sharpen` when it rests.
export interface Live {
  readonly canvas: HTMLCanvasElement
  draw: (want: PictureWant) => void
  // False when it was turned again meanwhile.
  sharpen: (want: PictureWant) => Promise<boolean>
  shoot: (want: PictureWant, shot: Shot) => void
  // Kept nowhere but on the canvas, as a film has hundreds of them. `passing`: seen for one frame only.
  shootSharp: (want: PictureWant, shot: Shot, passing?: boolean) => Promise<boolean>
  // Where the head of the ride is now, in parts of the picture.
  head: () => { x: number; y: number }
  close: () => void
}

type Engine = Pick<typeof import('../terrain-model'), 'loadLand' | 'completeLand' | 'sightsOf' | 'rideTitle' | 'TerrainModel'>

type Look = ModelSettings['look']

interface Open {
  model: TerrainModel
  land: Land
  settings: ModelSettings
  ground: boolean
  lost: boolean
  onLost?: () => void
}

interface Options {
  loadEngine: () => Promise<Engine>
  detail?: 'high' | 'low'
}

// One land is about 25 MB, one with a printed map 100 MB, and going back to the last route is common.
const LANDS_KEPT = 2
// 4 bytes each: about 100 MB.
const DOTS_KEPT = 25_000_000
// The model stays open for a moment, as one change is often followed by another.
const IDLE_MS = 4000
const LAND_TIMEOUT_MS = 45_000

export const pictureKey = ({ route, area = 1, settings: s, view, boards = NO_BOARDS, captions, width, height, ground, quick }: PictureWant) =>
  [route.key, area, s.look, s.light, s.weather, s.terrainHeight, s.groundThickness, s.trees, s.houses, s.sun, s.routeWidth, view.yaw, view.pitch, view.zoom, view.x ?? 0, view.y ?? 0, width, height, !!ground, !!quick, boards.key, boards.key && boards.size, JSON.stringify([s.sights, captions, s.title])].join('|')

// A model stays open for as long as this is the same: one land, with all that its look draws from.
export const landKeyOf = ({ route, area = 1, settings }: Pick<PictureWant, 'route' | 'area' | 'settings'>) => [route.key, area, settings.look].join('|')

const REASONS: readonly string[] = ['no-webgl2', 'context-lost', 'network'] satisfies Failure[]

// The engine's own error class can't be imported here: it would bring three.js along.
export function failureOf(err: unknown): Failure {
  const reason = (err as { reason?: unknown } | null)?.reason
  if (typeof reason === 'string' && REASONS.includes(reason)) return reason as Failure
  // The engine itself didn't come.
  return err instanceof TypeError && /import|module/i.test(err.message) ? 'network' : 'failed'
}

const failure = (reason: Failure) => Object.assign(new Error(`terrain model: ${reason}`), { reason })
export const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError'
const aborted = () => new DOMException('Not needed any more', 'AbortError')

function latest<K, V>(map: Map<K, V>, key: K): V | undefined {
  const value = map.get(key)
  if (value === undefined) return undefined
  map.delete(key)
  map.set(key, value)
  return value
}

// Text on a canvas doesn't wait for its font.
const CAPTION_FONT: Captions['font'] = { family: 'Lora', weight: 600 }
const fontsOf = ({ boards, captions }: PictureWant) => Promise.all([...new Set([...(boards?.list.flatMap((b) => (b.name ? [b.font.family] : [])) ?? []), ...(captions ? [CAPTION_FONT.family] : [])])].map(ensureFontLoaded))

// Turns a model's settings into a picture. At most one 3D model is open at a time, and none for long.
export class Pictures {
  private readonly options: Options
  private readonly lands = new Map<string, Promise<Land>>()
  private readonly done = new Map<string, HTMLCanvasElement>()
  private readonly jobs = new Map<string, { waiting: number; picture: Promise<HTMLCanvasElement> }>()
  private open: Open | null = null
  private turn: Promise<unknown> = Promise.resolve()
  private busy = 0
  private idle: ReturnType<typeof setTimeout> | undefined

  constructor(options: Options) {
    this.options = options
  }

  get isOpen() {
    return this.open !== null
  }

  ready(want: PictureWant): HTMLCanvasElement | null {
    return latest(this.done, pictureKey(want)) ?? null
  }

  // The same picture asked for twice is drawn once; one that nobody waits for any more isn't drawn at all.
  async draw(want: PictureWant, signal?: AbortSignal): Promise<HTMLCanvasElement> {
    const ready = this.ready(want)
    if (ready) return ready
    if (signal?.aborted) throw aborted()
    const key = pictureKey(want)
    let job = this.jobs.get(key)
    if (!job || !job.waiting) {
      const mine = { waiting: 0, picture: Promise.resolve(null as unknown as HTMLCanvasElement) }
      mine.picture = this.make(want, key, () => mine.waiting > 0).finally(() => this.jobs.get(key) === mine && this.jobs.delete(key))
      job = mine
      this.jobs.set(key, mine)
    }
    const { picture } = job
    const shared = job
    shared.waiting++
    try {
      if (!signal) return await picture
      return await Promise.race([
        picture,
        new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(aborted()), { once: true })),
      ])
    } finally {
      shared.waiting--
    }
  }

  private async make(want: PictureWant, key: string, wanted: () => boolean): Promise<HTMLCanvasElement> {
    // Lands come side by side; only the drawing takes turns.
    const [engine, land] = await Promise.all([this.options.loadEngine(), this.landFor(want), fontsOf(want)])
    return this.inTurn(async () => {
      if (!wanted()) throw aborted()
      const already = this.done.get(key)
      if (already) return already
      const model = this.modelFor(engine, land, want)
      // Building and drawing each take a moment; the editor gets its turn between them.
      await new Promise((r) => setTimeout(r, 0))
      const view = { ...want.view, progress: 1 }
      if (want.quick) model.draw(view)
      else if (!(await model.sharpen(view, wanted))) throw wanted() ? failure('context-lost') : aborted()
      const { canvas, ctx } = newCanvas(want.width, want.height)
      if (!ctx) throw failure('failed')
      ctx.drawImage(model.canvas, 0, 0)
      this.keep(key, canvas)
      return canvas
    })
  }

  // Holds the turn until it is closed: no other picture is drawn while a model is being turned.
  async live(first: PictureWant, onLost: () => void): Promise<Live> {
    const [engine, land] = await Promise.all([this.options.loadEngine(), this.landFor(first), fontsOf(first)])
    return new Promise((resolve, reject) => {
      this.inTurn(async () => {
        let model = this.modelFor(engine, land, first)
        let over = false
        let end = () => {}
        const ended = new Promise<void>((r) => (end = r))
        this.open!.onLost = onLost
        const same = (want: PictureWant, part?: Part) => {
          model = this.modelFor(engine, land, want, part)
          return { ...want.view, progress: 1 }
        }
        resolve({
          canvas: model.canvas,
          draw: (want) => void (!over && model.draw(same(want))),
          sharpen: async (want) => {
            if (over || !(await model.sharpen(same(want)))) return false
            const { canvas, ctx } = newCanvas(want.width, want.height)
            ctx?.drawImage(model.canvas, 0, 0)
            this.keep(pictureKey(want), canvas)
            return true
          },
          shoot: (want, { frame, part }) => void (!over && model.draw(same(want, part), frame)),
          shootSharp: async (want, { frame, part }, passing) => !over && model.sharpen(same(want, part), () => !over, frame, passing),
          head: () => model.head,
          close: () => {
            over = true
            if (this.open) this.open.onLost = undefined
            end()
          },
        })
        await ended
      }).catch(reject)
    })
  }

  private async inTurn<T>(work: () => Promise<T>): Promise<T> {
    clearTimeout(this.idle)
    this.busy++
    const mine = this.turn.then(work)
    this.turn = mine.catch(() => {})
    try {
      return await mine
    } catch (err) {
      // A model that failed once isn't trusted again.
      if (!isAbort(err)) this.close()
      throw err
    } finally {
      if (!--this.busy) this.idle = setTimeout(() => this.close(), IDLE_MS)
    }
  }

  private modelFor(engine: Engine, land: Land, want: PictureWant, part?: Part): TerrainModel {
    const model = this.openFor(engine, land, want, part)
    const { list, size, clear } = want.boards ?? NO_BOARDS
    model.setBoards(list, size, clear)
    model.setCaptions(want.captions ? { ...want.captions, font: CAPTION_FONT } : null, clear)
    return model
  }

  private openFor(engine: Engine, land: Land, { settings, width, height, ground = false }: PictureWant, part?: Part): TerrainModel {
    if (this.open && (this.open.land !== land || this.open.ground !== ground || this.open.lost)) this.close()
    if (!this.open) {
      const opened: Open = { model: null as unknown as TerrainModel, land, settings, ground, lost: false }
      const onLost = () => {
        opened.lost = true
        opened.onLost?.()
      }
      opened.model = new engine.TerrainModel(land, settings, { width, height, cutout: !ground, detail: this.options.detail, onLost })
      this.open = opened
      if (part) opened.model.resize(width, height, part)
      return opened.model
    }
    const { model } = this.open
    if (JSON.stringify(settings) !== JSON.stringify(this.open.settings)) model.update(settings)
    this.open.settings = settings
    model.resize(width, height, part)
    return model
  }

  // The named places the route goes through.
  async towns(route: Route, area: number, look: Look): Promise<readonly Town[]> {
    return (await this.landOf(route, area, look)).towns
  }

  // What the map under the land is called while the person hasn't said.
  async title(route: Route, area: number, look: Look): Promise<string> {
    const [{ rideTitle }, land] = await Promise.all([this.options.loadEngine(), this.landOf(route, area, look)])
    return rideTitle(land)
  }

  async sights(route: Route, area: number, look: Look, choices: readonly SightChoice[]): Promise<FoundSight[]> {
    const [{ sightsOf }, land] = await Promise.all([this.options.loadEngine(), this.landOf(route, area, look)])
    return sightsOf(land, choices, look)
  }

  private async landFor({ route, area, settings }: PictureWant): Promise<Land> {
    const [{ completeLand }, land] = await Promise.all([this.options.loadEngine(), this.landOf(route, area, settings.look)])
    return completeLand(land, settings.look, this.options.detail)
  }

  private async landOf(route: Route, area = 1, look: Look): Promise<Land> {
    const printed = onPrintedMap(look)
    const key = `${route.key}|${area}|${printed}`
    const known = latest(this.lands, key)
    if (known) return known
    const { loadLand } = await this.options.loadEngine()
    const started = latest(this.lands, key)
    if (started) return started
    let timer: ReturnType<typeof setTimeout> | undefined
    const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(failure('network')), LAND_TIMEOUT_MS)))
    const land = Promise.race([loadLand(route.points, area, printed, this.options.detail), late]).finally(() => clearTimeout(timer))
    this.lands.set(key, land)
    // One that didn't come is asked for again next time.
    land.catch(() => this.lands.get(key) === land && this.lands.delete(key))
    while (this.lands.size > LANDS_KEPT) this.lands.delete(this.lands.keys().next().value!)
    return land
  }

  private keep(key: string, picture: HTMLCanvasElement) {
    this.done.set(key, picture)
    let dots = 0
    for (const [k, p] of [...this.done].reverse()) {
      dots += p.width * p.height
      if (dots > DOTS_KEPT && k !== key) this.done.delete(k)
    }
  }

  close() {
    clearTimeout(this.idle)
    this.open?.model.dispose()
    this.open = null
  }

  // The last model has left the project: nothing of it is worth its memory.
  forget() {
    if (!this.busy) this.close()
    this.lands.clear()
    this.done.clear()
  }
}

const phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

export const pictures = new Pictures({ loadEngine: () => import('../terrain-model'), detail: phone ? 'low' : 'high' })

// The graphics card holds about 64 bytes for each dot while it draws.
const MAX_DOTS = phone ? 3_000_000 : 8_000_000

export function pictureSize(width: number, height: number, scale: number) {
  const k = Math.min(scale, Math.sqrt(MAX_DOTS / (width * height)))
  return { width: Math.round(width * k), height: Math.round(height * k) }
}
