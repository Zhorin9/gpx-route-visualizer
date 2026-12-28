import { Mesh, PerspectiveCamera, Scene, WebGLRenderer, type BufferGeometry } from 'three'
import { newCanvas } from '../../../utils/image'
import { landAt, type Land } from '../data/land'
import { ROUND } from '../light/lamps'
import { Studio, type Part } from '../light/studio'
import { LOOKS } from '../looks'
import type { Look } from '../looks/look'
import { TerrainModelError, type ModelSettings, type ModelView } from '../types'
import { cleanView, placeCamera, type Extent } from './camera'
import { floorGeometry, groundGeometry, wallGeometry } from './ground'
import { Props } from './props'
import { RouteLine } from './routeLine'

const THICKNESS = 0.4
const LINE_LIFT = 0.004

// `low` is for phones.
const DETAIL = {
  high: { net: 720, ground: 3072, shadow: 3072, lamps: 125 },
  low: { net: 440, ground: 2048, shadow: 2048, lamps: 60 },
}

export interface ModelOptions {
  width: number
  height: number
  detail?: keyof typeof DETAIL
  // The graphics card gave up: nothing can be drawn any more, make a new model.
  onLost?: () => void
}

export class TerrainModel {
  // The picture. The same canvas is drawn over each time.
  readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly land: Land
  private readonly detail: (typeof DETAIL)['high']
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
  private extent!: Extent
  private route!: RouteLine
  private view: ModelView | null = null
  private pose = ''
  private sharp = false
  private job = 0
  private closed = false
  private lost = false

  constructor(land: Land, settings: ModelSettings, { width, height, detail = 'high', onLost }: ModelOptions) {
    const { canvas, ctx } = newCanvas(width, height)
    const glCanvas = document.createElement('canvas')
    glCanvas.width = width
    glCanvas.height = height
    const gl = glCanvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })
    if (!gl || !ctx || !(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'))) throw new TerrainModelError('no-webgl2')
    this.canvas = canvas
    this.ctx = ctx
    this.gl = gl
    this.land = land
    this.settings = settings
    this.detail = DETAIL[detail]
    this.onLost = () => {
      this.lost = true
      this.job++
      onLost?.()
    }
    glCanvas.addEventListener('webglcontextlost', this.onLost)
    this.renderer = new WebGLRenderer({ canvas: glCanvas, context: gl })
    this.look = LOOKS[settings.look]
    this.studio = new Studio(this.renderer, this.look, this.detail)
    this.props = this.furnish()
    this.shape()
    this.paint()
  }

  private furnish() {
    const props = new Props(this.look, this.look.furnish(this.land), this.studio.material('prop'))
    for (const mesh of props.meshes) {
      mesh.name = 'prop'
      this.scene.add(mesh)
    }
    return props
  }

  private readonly heightAt = (x: number, z: number) => landAt(this.land, this.land.heights, x, z) * this.land.metre * this.settings.terrainHeight

  private shape() {
    const { land, settings, detail } = this
    const { hx, hz } = land.block
    const metre = land.metre * settings.terrainHeight
    const base = -THICKNESS * settings.groundThickness
    const top = land.heights.data.reduce((a, b) => Math.max(a, b), 0) * metre
    this.extent = { hx, hz, top, base }
    this.clearShapes()
    const add = (part: Part, geometry: BufferGeometry) => {
      const mesh = new Mesh(geometry, this.studio.material(part))
      mesh.name = part
      mesh.frustumCulled = false
      this.shapes.push(mesh)
      this.scene.add(mesh)
    }
    add('ground', groundGeometry(land, detail.net, metre))
    add('wall', wallGeometry(land, detail.net, metre, base))
    add('floor', floorGeometry().translate(0, base, 0))
    const line = new Float32Array((land.line.length / 2) * 3)
    for (let i = 0; i < land.line.length / 2; i++) {
      const [x, z] = [land.line[i * 2], land.line[i * 2 + 1]]
      line.set([x, this.heightAt(x, z) + LINE_LIFT, z], i * 3)
    }
    this.props.settle(this.heightAt, line)
    this.route = new RouteLine(line, this.heightAt, top)
    this.studio.frame(Math.hypot(hx, hz, (top - base) / 2) + 0.05, (top + base) / 2)
  }

  private paint() {
    const palette = this.look.palette[this.settings.light]
    this.studio.dress(this.look.light[this.settings.light], this.look, palette)
    this.studio.paintGround(this.land, this.look, palette)
    this.props.colour(palette)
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
      this.clearShapes()
      this.scene.clear()
      this.props.dispose()
      this.studio.dispose()
      this.studio = new Studio(this.renderer, this.look, this.detail)
      this.props = this.furnish()
    }
    if (newLook || settings.terrainHeight !== old.terrainHeight || settings.groundThickness !== old.groundThickness) this.shape()
    if (newLook || settings.light !== old.light) this.paint()
    this.pose = ''
  }

  resize(width: number, height: number) {
    this.alive()
    if (width === this.canvas.width && height === this.canvas.height) return
    this.canvas.width = width
    this.canvas.height = height
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.pose = ''
  }

  // At once, with hard shadows. When only the progress has changed, a sharp picture stays sharp.
  draw(view: ModelView): HTMLCanvasElement {
    this.alive()
    const v = cleanView(view)
    this.view = v
    const pose = `${v.yaw},${v.pitch},${v.zoom}`
    if (pose !== this.pose) {
      this.pose = pose
      this.job++
      this.sharp = false
      placeCamera(this.camera, this.extent, v, this.canvas.width / this.canvas.height)
      this.props.look(this.camera.position)
      const { hx, hz } = this.extent
      this.route.look(this.camera, (x, z) => Math.abs(x) <= hx && Math.abs(z) <= hz)
      this.studio.quickPicture(this.scene, this.camera)
    }
    this.compose()
    return this.canvas
  }

  // The same picture with soft shadows, getting better as it goes. False when another view, setting or `dispose` came first.
  async sharpen(view: ModelView): Promise<boolean> {
    this.draw(view)
    if (this.sharp) return true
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
      if (done >= ROUND * 5 || done >= this.detail.lamps) {
        this.studio.showSum()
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
    this.ctx.drawImage(this.renderer.domElement, 0, 0)
    this.route.draw(this.ctx, width, height, this.view!.zoom, this.view!.progress, this.look.route)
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
