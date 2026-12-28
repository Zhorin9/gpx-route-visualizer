import { Mesh, PerspectiveCamera, Scene, WebGLRenderer, type BufferGeometry } from 'three'
import { newCanvas } from '../../../utils/image'
import { landAt, type Land } from '../data/land'
import { ROUND, turnedSun } from '../light/lamps'
import { Studio, type Part } from '../light/studio'
import { LOOKS } from '../looks'
import type { Folded, Look, Prop } from '../looks/look'
import { TerrainModelError, type Board, type Captions, type ModelSettings, type ModelView } from '../types'
import { Boards, type Rect } from './boards'
import { cleanView, placeCamera, type Extent } from './camera'
import { floorGeometry, foldedGeometry, groundGeometry, ledgeGeometry, wallGeometry } from './ground'
import { LINE_LIFT } from './hiding'
import { Props } from './props'
import { bent, RouteLine } from './routeLine'
import { Tags } from './tags'

const THICKNESS = 0.4

// `low` is for phones.
const DETAIL = {
  high: { net: 720, ground: 3072, shadow: 3072, lamps: 125 },
  low: { net: 440, ground: 2048, shadow: 2048, lamps: 60 },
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
  private readonly onLost: () => void
  private settings: ModelSettings
  private look: Look
  private studio: Studio
  private props: Props
  private shapes: Mesh[] = []
  private folded: Folded | null = null
  private faces?: BufferGeometry
  private highest = 0
  private line!: Float32Array
  private extent!: Extent
  private route!: RouteLine
  private readonly boards = new Boards()
  private readonly tags = new Tags()
  private sights: Prop[] = []
  private view: ModelView | null = null
  private pose = ''
  // The pose the 3D canvas shows now, quick or sharp.
  private shown = ''
  private sharp = false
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
    this.highest = this.heights.data.reduce((a, b) => Math.max(a, b), 0)
    this.line = look.route.ribbon ? bent(land.line) : land.line
  }

  private get heights() {
    return this.folded?.heights ?? this.land.heights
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
    const { land, detail, folded, look } = this
    const add = (part: Part, geometry: BufferGeometry) => {
      const mesh = new Mesh(geometry, this.studio.material(part))
      mesh.name = part
      mesh.frustumCulled = false
      this.shapes.push(mesh)
      this.scene.add(mesh)
    }
    this.faces = folded ? foldedGeometry(folded, land.metre) : undefined
    add('ground', this.faces ?? groundGeometry(land, detail.net, land.metre))
    add('wall', folded && look.ledges ? ledgeGeometry(land, folded, look.ledges, land.metre) : wallGeometry({ ...land, heights: this.heights }, detail.net, land.metre))
    add('floor', floorGeometry())
  }

  // The height and the thickness follow a slider, so they never build the land anew.
  private raise() {
    const { land, settings } = this
    const { hx, hz } = land.block
    const base = -THICKNESS * settings.groundThickness
    const top = this.highest * land.metre * settings.terrainHeight
    this.extent = { hx, hz, top, base }
    this.route = new RouteLine(this.rideAt(this.heightAt), this.heightAt, top)
    this.studio.raise(settings.terrainHeight, base)
    this.studio.frame(Math.hypot(hx, hz, (top - base) / 2) + 0.05, (top + base) / 2)
  }

  private paint() {
    const palette = this.look.palette[this.settings.light]
    this.lightUp()
    this.studio.paintGround(this.land, this.look, palette, this.faces)
    this.props.colour(palette)
  }

  private lightUp() {
    const { light, sun } = this.settings
    const rig = this.look.light[light]
    this.studio.dress({ ...rig, sun: turnedSun(rig.sun, sun) }, this.look, this.look.palette[light])
  }

  private alive() {
    if (this.closed) throw new Error('terrain model: closed')
    if (this.lost) throw new TerrainModelError('context-lost')
  }

  update(settings: ModelSettings) {
    this.alive()
    const old = this.settings
    const newLook = settings.look !== old.look
    this.settings = settings
    if (newLook) {
      this.look = LOOKS[settings.look]
      this.shape()
      this.clearShapes()
      this.scene.clear()
      this.props.dispose()
      this.studio.dispose()
      this.studio = new Studio(this.renderer, this.look, this.detail, this.cutout)
      this.props = this.furnish()
      this.build()
    } else if (settings.trees !== old.trees || settings.houses !== old.houses || JSON.stringify(settings.sights) !== JSON.stringify(old.sights)) {
      this.scene.remove(...this.props.meshes)
      this.props.dispose()
      this.props = this.furnish()
      this.props.colour(this.look.palette[settings.light])
    }
    if (newLook || settings.terrainHeight !== old.terrainHeight || settings.groundThickness !== old.groundThickness) this.raise()
    if (newLook || settings.light !== old.light) this.paint()
    else if (settings.sun !== old.sun) this.lightUp()
    this.pose = this.shown = ''
  }

  // Drawn over the picture, so the land needn't be lit again.
  // They keep off `clear` as far as they can, in parts of the picture.
  setBoards(list: readonly Board[], size: number, clear?: Rect) {
    this.boards.set(list, size, clear)
    this.lookAtBoards()
  }

  // The names of the sights that stand; null for none.
  setCaptions(captions: Captions | null, clear?: Rect) {
    this.tags.set(captions, clear)
    this.lookAtBoards()
  }

  private lookAtBoards() {
    if (!this.pose) return
    this.boards.look(this.camera, this.land.block, this.heightAt)
    this.tags.look(this.camera, this.land.block, this.sights, this.heightAt)
  }

  resize(width: number, height: number) {
    this.alive()
    if (width === this.canvas.width && height === this.canvas.height) return
    this.canvas.width = width
    this.canvas.height = height
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.pose = this.shown = ''
  }

  private turnTo(view: ModelView) {
    this.alive()
    const v = cleanView(view)
    this.view = v
    const pose = `${v.yaw},${v.pitch},${v.zoom},${v.x},${v.y}`
    if (pose !== this.pose) {
      this.pose = pose
      this.job++
      this.sharp = false
      placeCamera(this.camera, this.extent, v, this.canvas.width / this.canvas.height)
      this.props.look(this.camera.position, this.settings.terrainHeight)
      this.lookAtBoards()
      const { hx, hz } = this.extent
      this.route.look(this.camera, (x, z) => Math.abs(x) <= hx && Math.abs(z) <= hz)
    }
  }

  // At once, with hard shadows. When only the progress has changed, a sharp picture stays sharp.
  draw(view: ModelView): HTMLCanvasElement {
    this.turnTo(view)
    if (this.shown !== this.pose) {
      this.shown = this.pose
      this.studio.quickPicture(this.scene, this.camera)
    }
    this.compose()
    return this.canvas
  }

  // The same picture with soft shadows, getting better as it goes; `draw` first to have something to see meanwhile. False when another view, setting or `dispose` came first, or it isn't `wanted` any more.
  async sharpen(view: ModelView, wanted = () => true): Promise<boolean> {
    this.turnTo(view)
    if (this.sharp) {
      this.compose()
      return true
    }
    const job = ++this.job
    this.studio.begin(this.canvas.width, this.canvas.height)
    let batch = ROUND
    for (let done = 0; done < this.detail.lamps; ) {
      const start = performance.now()
      const now = Math.min(batch, this.detail.lamps - done)
      this.studio.addLamps(this.scene, this.camera, now)
      done += now
      await this.cardIdle()
      if (this.job !== job || this.closed) {
        if (this.lost && !this.closed) throw new TerrainModelError('context-lost')
        return false
      }
      if (!wanted()) return false
      if (done >= ROUND * 5 || done >= this.detail.lamps) {
        this.studio.showSum()
        this.shown = this.pose
        this.compose()
      }
      // Short turns, so that a finger on the model is answered at once.
      if (performance.now() - start < 30) batch = Math.min(ROUND * 5, batch + ROUND)
    }
    this.sharp = true
    return true
  }

  private compose() {
    const { width, height } = this.canvas
    if (this.cutout) this.ctx.clearRect(0, 0, width, height)
    this.ctx.drawImage(this.renderer.domElement, 0, 0)
    this.route.draw(this.ctx, width, height, this.view!.zoom, this.view!.progress, this.settings.routeWidth, this.look.route)
    const boards = this.boards.draw(this.ctx, width, height, this.view!.zoom, this.look.boards[this.settings.light])
    this.tags.draw(this.ctx, width, height, this.view!.zoom, boards, this.route.screen, this.look.tags[this.settings.light])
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
    this.studio.dispose()
    this.renderer.dispose()
    // Browsers keep only a few contexts, and don't give one back until it is collected.
    this.renderer.forceContextLoss()
    this.canvas.width = this.canvas.height = 0
  }
}
