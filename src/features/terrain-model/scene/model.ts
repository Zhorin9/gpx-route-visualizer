import { Mesh, PerspectiveCamera, Scene, Vector3, WebGLRenderer, type BufferGeometry } from 'three'
import { newCanvas } from '../../../utils/image'
import { REACH } from '../data/belt'
import { landAt, type Land } from '../data/land'
import { rideTitle, withTitle } from '../data/print'
import { ROUND, turnedSun } from '../light/lamps'
import { Studio, type Part } from '../light/studio'
import { weatherRig } from '../light/weather'
import { LOOKS } from '../looks'
import type { Folded, Look, Prop } from '../looks/look'
import { TerrainModelError, type Board, type Captions, type FilmFrame, type ModelSettings, type ModelView, type Part as FramePart } from '../types'
import { Boards, type Rect } from './boards'
import { cleanView, placeCamera, type Extent } from './camera'
import { calmStays, cloudPlaces, standing, staysOf, windLeft, type Cloud, type OpenSky } from './clouds'
import { filmView, openingView, shadowEnds, WHOLE } from './film'
import { floorGeometry, foldedGeometry, groundGeometry, ledgeGeometry, peaksOf, wallGeometry } from './ground'
import { LINE_LIFT } from './hiding'
import { PaperClouds } from './paperClouds'
import { Props } from './props'
import { Riding } from './riding'
import { bent, RouteLine } from './routeLine'
import { Tags } from './tags'

const THICKNESS = 0.4
const SHEET_THICKNESS = 0.0064
// The sheet may run out of the picture, the land never does.
const MAP_CLOSER = 0.85
// Below the title on the sheet.
const TITLE_EDGE = 0.08
// Of the ride, that the clouds keep off.
const RIDE_DOTS = 160

// `low` is for phones. `passing`: the lamps of a film's frame seen for a moment, where fewer make no difference to the eye.
// Below 60 the picture gets visibly darker or lighter at once whenever the camera stops or sets off.
export const DETAIL = {
  high: { net: 720, belt: 1024, ground: 3072, sheet: 4096, shadow: 3072, steps: 72, lamps: 125, passing: 60 },
  low: { net: 440, belt: 640, ground: 2048, sheet: 2560, shadow: 2048, steps: 48, lamps: 60, passing: 60 },
}

export interface ModelOptions {
  width: number
  height: number
  detail?: keyof typeof DETAIL
  // No floor under the block, only its shadow: everything else is see-through.
  cutout?: boolean
  // The graphics card gave up: nothing can be drawn any more, make a new model.
  onLost?: () => void
}

export class TerrainModel {
  // The picture. The same canvas is drawn over each time.
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly land: Land
  private readonly detail: (typeof DETAIL)['high']
  private readonly cutout: boolean
  private readonly renderer: WebGLRenderer
  private readonly gl: WebGL2RenderingContext
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera()
  // Only to find where to look from.
  private readonly trial = new PerspectiveCamera()
  private readonly onLost: () => void
  private settings: ModelSettings
  private look: Look
  private studio: Studio
  private props: Props
  private shapes: Mesh[] = []
  private folded: Folded | null = null
  // The look's own heights, when it has some.
  private raised: Land['heights'] | null = null
  private faces?: BufferGeometry
  private highest = 0
  // x, metres and z of the highest places, a few all over the land.
  private peaks: [number, number, number][] = []
  private line!: Float32Array
  private extent!: Extent
  // What the camera takes for the whole: of a printed map on a table only the raised land and the title.
  private framed!: Extent
  private route!: RouteLine
  private readonly boards = new Boards()
  private readonly tags = new Tags()
  private paperClouds: PaperClouds | null = null
  private readonly riding = new Riding()
  // Of the picture, kept for the texts.
  private clear?: Rect
  private sights: Prop[] = []
  private view: ModelView | null = null
  private pose = ''
  private film: FilmFrame | null = null
  private part: FramePart = WHOLE
  private ride!: Float32Array
  // The view the film's boards and captions are laid out for.
  private settled = ''
  private opening = { key: '', view: { zoom: 1, x: 0, y: 0 } }
  // The pose the 3D canvas shows now, quick or sharp.
  private shown = ''
  // How many lamps lit the picture shown softly; 0 when none did.
  private sharp = 0
  private job = 0
  private closed = false
  private lost = false

  constructor(land: Land, settings: ModelSettings, { width, height, detail = 'high', cutout = false, onLost }: ModelOptions) {
    const { canvas, ctx } = newCanvas(width, height)
    const glCanvas = document.createElement('canvas')
    glCanvas.width = width
    glCanvas.height = height
    const gl = glCanvas.getContext('webgl2', { antialias: true, alpha: cutout, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    if (!gl || !ctx || !(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'))) throw new TerrainModelError('no-webgl2')
    this.canvas = canvas
    this.ctx = ctx
    this.gl = gl
    this.land = land
    this.settings = settings
    this.detail = DETAIL[detail]
    this.cutout = cutout
    this.onLost = () => {
      this.lost = true
      this.job++
      onLost?.()
    }
    glCanvas.addEventListener('webglcontextlost', this.onLost)
    this.renderer = new WebGLRenderer({ canvas: glCanvas, context: gl, alpha: cutout })
    this.look = LOOKS[settings.look]
    this.shape()
    this.studio = new Studio(this.renderer, this.look, this.detail, cutout)
    this.props = this.furnish()
    this.build()
    this.raise()
    this.paint()
  }

  private shape() {
    const { land, look } = this
    this.folded = look.fold?.(land) ?? null
    this.raised = look.heights?.(land, this.settings) ?? null
    this.highest = this.heights.data.reduce((a, b) => Math.max(a, b), 0)
    this.peaks = look.sheet ? peaksOf({ heights: this.heights, block: land.block }) : []
    this.line = look.route.ribbon ? bent(land.line) : land.line
  }

  private get heights() {
    return this.folded?.heights ?? this.raised ?? this.land.heights
  }

  private furnish() {
    const all = this.look.furnish(this.land, this.settings)
    this.sights = all.filter((p) => p.sight)
    const props = new Props(this.look, all, this.studio.material('prop'))
    for (const mesh of props.meshes) {
      mesh.name = 'prop'
      this.scene.add(mesh)
    }
    props.settle(this.usualHeightAt, this.rideAt(this.usualHeightAt))
    return props
  }

  private readonly usualHeightAt = (x: number, z: number) => landAt(this.land, this.heights, x, z) * this.land.metre
  private readonly heightAt = (x: number, z: number) => this.usualHeightAt(x, z) * this.settings.terrainHeight

  // x, y, z of the ride.
  private rideAt(heightAt: (x: number, z: number) => number) {
    const { line } = this
    const out = new Float32Array((line.length / 2) * 3)
    for (let i = 0; i < line.length / 2; i++) {
      const [x, z] = [line[i * 2], line[i * 2 + 1]]
      out.set([x, heightAt(x, z) + LINE_LIFT, z], i * 3)
    }
    return out
  }

  private build() {
    const { detail, folded, look } = this
    const land = { ...this.land, heights: this.heights }
    const add = (part: Part, geometry: BufferGeometry) => {
      const mesh = new Mesh(geometry, this.studio.material(part))
      mesh.name = part
      mesh.frustumCulled = false
      this.shapes.push(mesh)
      this.scene.add(mesh)
    }
    this.faces = folded ? foldedGeometry(folded, land.metre) : undefined
    add('ground', this.faces ?? groundGeometry(land, detail.net, land.metre))
    add('wall', folded && look.ledges ? ledgeGeometry(land, folded, look.ledges, land.metre) : wallGeometry(land, detail.net, land.metre))
    add('floor', floorGeometry())
  }

  // The height and the thickness follow a slider, so they never build the land anew.
  private raise() {
    const { land, settings } = this
    const { hx, hz } = land.block
    const base = this.look.sheet ? -SHEET_THICKNESS : -THICKNESS * settings.groundThickness
    const top = this.highest * land.metre * settings.terrainHeight
    this.extent = { hx, hz, top, base }
    const reach = (from: number) => (this.line.reduce((most, v, i) => (i % 2 === from ? Math.max(most, Math.abs(v)) : most), 0) + REACH) * MAP_CLOSER
    this.framed = this.look.sheet && !this.cutout ? { hx: Math.min(hx, reach(0)), hz: Math.max(hz - TITLE_EDGE, reach(1)), top: 0, base, peaks: this.peaks.map(([x, m, z]) => [x, m * land.metre * settings.terrainHeight, z] as const) } : this.extent
    this.ride = this.rideAt(this.heightAt)
    this.route = new RouteLine(this.ride, this.heightAt, top)
    this.studio.raise(settings.terrainHeight, base)
    this.studio.frame(Math.hypot(hx, hz, (top - base) / 2) + 0.05, (top + base) / 2)
  }

  private paint() {
    const palette = this.look.palette[this.settings.light]
    this.lightUp()
    const print = this.printed()
    this.studio.paintGround(this.land, this.look, palette, this.faces, print)
    // On the card by now; a phone has little room for canvases this large.
    if (print) print.width = print.height = 0
    this.props.colour(palette)
  }

  private printed() {
    const { land, look, settings } = this
    if (!look.sheet) return undefined
    if (!land.print) throw new Error('terrain model: no print')
    return withTitle(land.print, settings.title ?? rideTitle(land), Math.max(land.print.width, land.print.height) / 2)
  }

  private lightUp() {
    const { light, sun, weather } = this.settings
    const rig = this.look.light[light]
    this.studio.dress(weatherRig({ ...rig, sun: turnedSun(rig.sun, sun) }, weather, light), this.look, this.look.palette[light])
  }

  private alive() {
    if (this.closed) throw new Error('terrain model: closed')
    if (this.lost) throw new TerrainModelError('context-lost')
  }

  update(settings: ModelSettings) {
    this.alive()
    const old = this.settings
    const newLook = settings.look !== old.look
    const newProps = settings.trees !== old.trees || settings.houses !== old.houses || JSON.stringify(settings.sights) !== JSON.stringify(old.sights)
    // Its trees are part of the land.
    const newLand = newProps && !newLook && !!this.look.heights
    this.settings = settings
    if (newLook) {
      this.look = LOOKS[settings.look]
      this.shape()
      this.clearShapes()
      this.scene.clear()
      this.paperClouds?.dispose()
      this.paperClouds = null
      this.props.dispose()
      this.studio.dispose()
      this.studio = new Studio(this.renderer, this.look, this.detail, this.cutout)
      this.props = this.furnish()
      this.build()
    } else if (newProps) {
      if (newLand) this.shape()
      this.scene.remove(...this.props.meshes)
      this.props.dispose()
      this.props = this.furnish()
      this.props.colour(this.look.palette[settings.light])
      if (newLand) {
        this.clearShapes()
        this.build()
      }
    }
    if (newLook || newLand || settings.terrainHeight !== old.terrainHeight || settings.groundThickness !== old.groundThickness) this.raise()
    if (newLook || settings.light !== old.light || (this.look.sheet && settings.title !== old.title)) this.paint()
    else if (settings.sun !== old.sun || settings.weather !== old.weather) this.lightUp()
    this.pose = this.shown = this.settled = this.opening.key = ''
  }

  // Drawn over the picture, so the land needn't be lit again.
  // They keep off `clear` as far as they can, in parts of the picture.
  setBoards(list: readonly Board[], size: number, clear?: Rect) {
    if (JSON.stringify(clear) !== JSON.stringify(this.clear)) {
      this.clear = clear
      if (this.settings.weather === 'clouds') this.pose = this.shown = ''
    }
    if (this.boards.set(list, size, clear)) this.settled = ''
    this.lookAtBoards()
  }

  // The names of the sights that stand; null for none.
  setCaptions(captions: Captions | null, clear?: Rect) {
    if (this.tags.set(captions, clear)) this.settled = ''
    this.lookAtBoards()
  }

  private lookAtBoards() {
    if (!this.pose) return
    this.boards.look(this.camera, this.land.block, this.heightAt)
    this.tags.look(this.camera, this.land.block, this.sights, this.heightAt)
  }

  // `part`: where the model's own frame lies when the picture reaches past it.
  resize(width: number, height: number, part: FramePart = WHOLE) {
    this.alive()
    if (JSON.stringify(part) !== JSON.stringify(this.part)) this.pose = this.shown = this.settled = ''
    this.part = part
    if (width === this.canvas.width && height === this.canvas.height) return
    this.canvas.width = width
    this.canvas.height = height
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.pose = this.shown = this.settled = ''
  }

  // The size of the model's own frame, in dots of the picture.
  private get frame() {
    return { w: this.canvas.width * this.part.w, h: this.canvas.height * this.part.h }
  }

  private settle(end: ModelView) {
    const key = `${end.yaw},${end.pitch},${end.zoom},${end.x},${end.y}`
    if (key === this.settled) return
    this.settled = key
    const { w, h } = this.frame
    placeCamera(this.camera, this.framed, end, w / h)
    this.pose = 'end'
    this.lookAtBoards()
    this.lookAtRide()
    const boards = this.boards.settle(this.ctx, w, h, end.zoom)
    this.tags.settle(this.ctx, w, h, end.zoom, boards, this.route.screen, this.line)
    this.pose = ''
  }

  private filmed(end: ModelView, film: FilmFrame): ModelView {
    this.settle(end)
    const { w, h } = this.frame
    const key = `${this.settled},${film.turn},${w / h}`
    if (film.opening && key !== this.opening.key) this.opening = { key, view: openingView(this.trial, this.framed, end, film.turn, w / h) }
    return cleanView(filmView(this.trial, this.framed, end, film, this.opening.view, this.ride, w / h, this.part))
  }

  private lookAtRide() {
    const { hx, hz } = this.extent
    this.route.look(this.camera, (x, z) => Math.abs(x) <= hx && Math.abs(z) <= hz)
  }

  // The head of the ride, in parts of the picture.
  get head() {
    return this.route.headAt(this.view?.progress ?? 1)
  }

  // True when the camera has moved.
  private turnTo(view: ModelView, film: FilmFrame | null): boolean {
    this.alive()
    this.film = film
    const end = cleanView(view)
    const v = film ? this.filmed(end, film) : end
    this.view = v
    const cloudy = this.settings.weather === 'clouds'
    const pose = `${v.yaw},${v.pitch},${v.zoom},${v.x},${v.y}${cloudy && film?.clock ? `|${film.clock.time}` : ''}${film?.rider?.size ? `|${JSON.stringify(film.rider)}${v.progress}` : ''}`
    if (pose === this.pose) return false
    this.pose = pose
    this.job++
    this.sharp = 0
    placeCamera(this.camera, this.framed, v, this.frame.w / this.frame.h, this.part)
    this.studio.fadeAt(shadowEnds(this.part, film?.near ?? 0))
    this.props.look(this.camera.position, this.settings.terrainHeight)
    this.lookAtBoards()
    this.lookAtRide()
    this.moveClouds(cloudy, end)
    this.ridden(v.progress)
    return true
  }

  private ridden(progress: number) {
    const { scene, riding, look, studio, settings } = this
    scene.remove(...riding.meshes)
    riding.set(this.film?.rider, { ride: this.ride, progress, look, palette: look.palette[settings.light], material: studio.material('prop'), heightAt: this.heightAt, raise: settings.terrainHeight })
    if (riding.meshes.length) scene.add(...riding.meshes)
  }

  private moveClouds(cloudy: boolean, end: ModelView) {
    const { film, look, studio, scene, framed, extent } = this
    const paper = look.paperClouds?.[this.settings.light]
    let list: ReturnType<typeof standing> = []
    if (cloudy) {
      const clock = film?.clock
      const places = cloudPlaces({ ...framed, top: extent.top })
      const blown = (time: number) => places.map((c) => ({ ...c, x: c.x - windLeft(clock!.end - time, clock!.end) }))
      // Each moment is judged with the clouds where they are then, so it says the same for every frame around it.
      const stays = clock ? calmStays(clock.time, clock.end, (time) => this.staysFrom(blown(time), end, clock.at(time))) : this.staysFrom(places, end, film)
      list = standing(clock ? blown(clock.time) : places, stays)
    }
    studio.setClouds(paper ? [] : list, this.settings.light)
    if (this.paperClouds) scene.remove(...this.paperClouds.meshes)
    if (!paper || !list.length) return
    this.paperClouds ??= new PaperClouds(studio.material('prop'))
    this.paperClouds.set(list, paper, this.settings.terrainHeight)
    scene.add(...this.paperClouds.meshes)
  }

  private staysFrom(places: readonly Cloud[], end: ModelView, film: FilmFrame | null) {
    const { trial: camera, ride, part } = this
    const view = film ? this.filmed(end, film) : end
    placeCamera(camera, this.framed, view, this.frame.w / this.frame.h, part)
    const on = (x: number, y: number, z: number) => {
      const p = new Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse)
      if (p.z > -camera.near) return null
      p.applyMatrix4(camera.projectionMatrix)
      return { x: p.x / 2 + 0.5, y: 0.5 - p.y / 2 }
    }
    const dots: number[] = []
    const step = 3 * Math.max(1, Math.floor(ride.length / 3 / RIDE_DOTS))
    for (let i = 0; i < ride.length; i += step) {
      const p = on(ride[i], ride[i + 1], ride[i + 2])
      if (p) dots.push(p.x, p.y)
    }
    const sights = this.sights.flatMap((s) => on(s.x, this.heightAt(s.x, s.z) + s.tall / 2, s.z) ?? [])
    const sky: OpenSky = { camera, ride: dots, sights, clear: this.clear, frame: this.cutout ? shadowEnds(part, film?.near ?? 0) : undefined }
    return staysOf(places, sky)
  }

  // At once, with hard shadows. When only the progress has changed, a sharp picture stays sharp.
  // With `film` the camera follows the ride, and `view` is where it ends.
  draw(view: ModelView, film: FilmFrame | null = null): HTMLCanvasElement {
    this.turnTo(view, film)
    if (this.shown !== this.pose) {
      this.shown = this.pose
      this.studio.quickPicture(this.scene, this.camera)
    }
    this.compose()
    return this.canvas
  }

  // The same picture with soft shadows, getting better as it goes; `draw` first to have something to see meanwhile. False when another view, setting or `dispose` came first, or it isn't `wanted` any more.
  // `passing`: one of a film's many frames. It gets all the lamps only once the camera stands.
  async sharpen(view: ModelView, wanted = () => true, film: FilmFrame | null = null, passing = false): Promise<boolean> {
    const moved = this.turnTo(view, film)
    const lamps = passing && moved ? this.detail.passing : this.detail.lamps
    if (this.sharp >= lamps) {
      this.compose()
      return true
    }
    const job = ++this.job
    this.studio.begin(this.canvas.width, this.canvas.height)
    let batch = ROUND
    for (let done = 0; done < lamps; ) {
      const start = performance.now()
      const now = Math.min(batch, lamps - done)
      this.studio.addLamps(this.scene, this.camera, now)
      done += now
      await this.cardIdle()
      if (this.job !== job || this.closed) {
        if (this.lost && !this.closed) throw new TerrainModelError('context-lost')
        return false
      }
      if (!wanted()) return false
      if (done >= ROUND * 5 || done >= lamps) {
        this.studio.showSum(this.camera)
        this.shown = this.pose
        this.compose()
      }
      // Short turns, so that a finger on the model is answered at once.
      if (performance.now() - start < 30) batch = Math.min(ROUND * 5, batch + ROUND)
    }
    this.sharp = lamps
    return true
  }

  private compose() {
    const { width, height } = this.canvas
    if (this.cutout) this.ctx.clearRect(0, 0, width, height)
    this.ctx.drawImage(this.renderer.domElement, 0, 0)
    const { film, frame } = this
    const { zoom, progress } = this.view!
    const { light, routeWidth } = this.settings
    this.route.draw(this.ctx, width, height, frame, zoom, progress, routeWidth, this.look.route, film ?? undefined)
    if (film) {
      this.riding.drawOver(this.ctx, this.renderer.domElement, this.camera)
      this.tags.drawFilm(this.ctx, width, height, frame, zoom, this.look.tags[light], film)
      this.boards.drawFilm(this.ctx, width, height, frame, zoom, this.look.boards[light], film)
      return
    }
    const boards = this.boards.draw(this.ctx, width, height, zoom, this.look.boards[light])
    this.tags.draw(this.ctx, width, height, zoom, boards, this.route.screen, this.look.tags[light])
  }

  private async cardIdle() {
    const { gl } = this
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (!sync) return
    gl.flush()
    while (!gl.isContextLost() && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((r) => setTimeout(r, 2))
    gl.deleteSync(sync)
  }

  private clearShapes() {
    for (const mesh of this.shapes) {
      this.scene.remove(mesh)
      mesh.geometry.dispose()
    }
    this.shapes = []
  }

  // Roughly how much of the graphics card's memory it takes.
  get gpuBytes(): number {
    let bytes = this.studio.bytes
    for (const g of [...this.shapes.map((m) => m.geometry), ...this.props.geometries]) {
      for (const a of [...Object.values(g.attributes), g.index]) bytes += a?.array.byteLength ?? 0
    }
    for (const m of this.props.meshes) bytes += m.instanceMatrix.array.byteLength
    return bytes
  }

  dispose() {
    if (this.closed) return
    this.closed = true
    this.job++
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onLost)
    this.clearShapes()
    this.props.dispose()
    this.paperClouds?.dispose()
    this.riding.dispose()
    this.studio.dispose()
    this.renderer.dispose()
    // Browsers keep only a few contexts, and don't give one back until it is collected.
    this.renderer.forceContextLoss()
    this.canvas.width = this.canvas.height = 0
  }
}
