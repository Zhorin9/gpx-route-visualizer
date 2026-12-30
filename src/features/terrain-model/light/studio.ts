import {
  AddEquation, BufferAttribute, BufferGeometry, CanvasTexture, CustomBlending, DataTexture, DataUtils, DepthTexture, DoubleSide, FloatType, HalfFloatType, LessEqualCompare, LinearFilter,
  LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, OneFactor, OrthographicCamera, PerspectiveCamera, RedFormat, RGBAFormat, RGFormat, Scene, ShaderMaterial,
  UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, type IUniform, type Texture,
} from 'three'
import { beltOf } from '../data/belt'
import { hash } from '../data/noise'
import type { Grid, Land } from '../data/land'
import type { LightRig, Look, Palette } from '../looks/look'
import type { StandingCloud } from '../scene/clouds'
import { rgb } from '../scene/props'
import type { LightMode } from '../types'
import { FINISH, FLOOR_SURFACE, GROUND_SURFACE, lit, NOISE, PROP_SURFACE, SHADE, SHADOW_FRAGMENT, VERTEX, WALL_SURFACE } from './glsl'
import { Clouds } from './clouds'
import { isSun, lampAt, type Lamp } from './lamps'

const FULL_VERTEX = 'void main() { gl_Position = vec4(position, 1.0); }'
// The land's faces seen from above.
const FACES_VERTEX = 'attribute vec4 sheet; attribute vec3 edge; uniform vec2 uHalf; varying vec4 vSheet; varying vec3 vEdge; void main() { vSheet = sheet; vEdge = edge; gl_Position = vec4(position.xz / uHalf, 0.0, 1.0); }'
// In dots of the picture.
const BLUR = 0.8

const ADDED = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, transparent: true } as const

export type Part = 'ground' | 'wall' | 'floor' | 'prop'

export interface StudioSize {
  ground: number
  sheet: number
  shadow: number
  // Looks into the clouds along each ray.
  steps: number
}

const vec = (v: readonly number[]) => new Vector3(...(v as [number, number, number]))

// Half floats: every card can blend between them.
function fieldsTexture({ data, cols, rows }: Grid<Float32Array>) {
  const t = new DataTexture(Uint16Array.from(data, DataUtils.toHalfFloat), cols, rows, RGBAFormat, HalfFloatType)
  t.minFilter = t.magFilter = LinearFilter
  t.needsUpdate = true
  return t
}

// Lights the scene: one quick picture with hard shadows, or the sum of many lamps for soft ones.
export class Studio {
  readonly renderer: WebGLRenderer
  private readonly size: StudioSize
  private readonly uniforms: Record<string, IUniform>
  private readonly quick: Record<Part, ShaderMaterial>
  private readonly lamp: Record<Part, ShaderMaterial>
  private readonly shadowMaterial: ShaderMaterial
  private readonly shadow: WebGLRenderTarget
  private readonly shadowCamera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 8)
  private readonly add: ShaderMaterial
  private readonly show: ShaderMaterial
  private readonly paper = new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)))
  private readonly paperScene = new Scene()
  private readonly sumType: typeof FloatType | typeof HalfFloatType
  private one: WebGLRenderTarget | null = null
  private sum: WebGLRenderTarget | null = null
  // Without a floor: the light that reached it and the light it would have got.
  private shade: WebGLRenderTarget | null = null
  private readonly cutout: boolean
  private ground: WebGLRenderTarget | null = null
  private rig: LightRig | null = null
  private count = 0
  private clouds: Clouds | null = null
  private cloudy = false

  constructor(renderer: WebGLRenderer, look: Look, size: StudioSize, cutout: boolean) {
    this.cutout = cutout
    this.renderer = renderer
    this.size = size
    renderer.autoClear = false
    this.sumType = renderer.extensions.has('EXT_float_blend') && renderer.extensions.has('EXT_color_buffer_float') ? FloatType : HalfFloatType
    const zero = () => ({ value: new Vector3() })
    this.uniforms = {
      uRaise: { value: 1 }, uBase: { value: 0 }, uShadow: { value: null }, uCloudShade: { value: null }, uCloudy: { value: new Vector4() }, uLamp: { value: new Matrix4() }, uToLamp: zero(), uLampLight: zero(), uSky: zero(), uFloor: zero(), uShade: zero(), uFade: { value: new Vector4(0, 0, 1, 1) }, uTrunk: zero(), uGlass: zero(), uDarkGlass: zero(), uExtra: { value: look.extra.map(() => new Vector3()) },
      uWall: { value: 1 }, uWindows: { value: 0 }, uContrast: { value: 0 }, uSaturation: { value: 1 }, uExposure: { value: 1 }, uGround: { value: null }, uHalf: { value: new Vector2(1, 1) },
    }
    const surfaces: Record<Part, string> = { ground: look.surfaces?.ground ?? GROUND_SURFACE, wall: `${look.wall}${WALL_SURFACE}`, floor: look.surfaces?.floor ?? FLOOR_SURFACE, prop: PROP_SURFACE }
    const extra = { EXTRA: `${Math.max(1, look.extra.length)}` }
    const materials = (defines: Record<string, string>) =>
      Object.fromEntries(
        Object.entries(surfaces).map(([part, surface]) => [
          part,
          new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: lit(surface), side: DoubleSide, blending: NoBlending, defines }),
        ]),
      ) as Record<Part, ShaderMaterial>
    this.quick = materials({ ...extra, QUICK: '' })
    this.lamp = materials(extra)
    if (cutout) {
      this.quick.floor.defines = { ...this.quick.floor.defines, SHADE: '' }
      this.lamp.floor.defines = { ...this.lamp.floor.defines, SHADE: '' }
      Object.assign(this.lamp.floor, { ...ADDED, depthTest: false, depthWrite: false })
    }
    this.shadowMaterial = new ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: SHADOW_FRAGMENT, defines: extra, side: DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 })

    const depthTexture = new DepthTexture(size.shadow, size.shadow, UnsignedIntType)
    depthTexture.compareFunction = LessEqualCompare
    depthTexture.minFilter = depthTexture.magFilter = LinearFilter
    this.shadow = new WebGLRenderTarget(size.shadow, size.shadow, { depthTexture, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter })
    this.uniforms.uShadow.value = depthTexture

    const full = (fragmentShader: string, uniforms: Record<string, IUniform>) => new ShaderMaterial({ vertexShader: FULL_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: NoBlending })
    this.add = full('uniform sampler2D uOne; void main() { gl_FragColor = texelFetch(uOne, ivec2(gl_FragCoord.xy), 0); }', { uOne: { value: null } })
    Object.assign(this.add, ADDED)
    // The block's edge dots are part block, part shadow.
    const cut = `uniform sampler2D uReached; ${SHADE} void main() {
  vec4 sum = texelFetch(uSum, ivec2(gl_FragCoord.xy), 0), floorLight = texelFetch(uReached, ivec2(gl_FragCoord.xy), 0);
  float block = sum.a / uCount;
  gl_FragColor = vec4(sum.a > 0.0 ? finish(sum.rgb / sum.a) * block : vec3(0.0), block) + (1.0 - block) * (floorLight.g > 0.0 ? shade(floorLight.r / floorLight.g) : vec4(0.0));
}`
    this.show = full(`uniform sampler2D uSum; uniform float uCount; ${NOISE}${FINISH} ${cutout ? cut : 'void main() { gl_FragColor = vec4(finish(texelFetch(uSum, ivec2(gl_FragCoord.xy), 0).rgb / uCount), 1.0); }'}`, {
      ...this.uniforms,
      uReached: { value: null },
      uSum: { value: null },
      uCount: { value: 1 },
    })
    this.paper.frustumCulled = false
    this.paperScene.add(this.paper)
  }

  material(part: Part): ShaderMaterial {
    return this.quick[part]
  }

  // How much higher the land stands than it was built, and where its walls end.
  raise(raise: number, base: number) {
    this.uniforms.uRaise.value = raise
    this.uniforms.uBase.value = base
  }

  // The lamps' box: a ball around the block, so it stays the same for each of them.
  frame(radius: number, middleY: number) {
    Object.assign(this.shadowCamera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 0.1, far: 2 * radius + 0.2 })
    this.shadowCamera.userData = { distance: radius + 0.1, middleY }
    this.shadowCamera.updateProjectionMatrix()
  }

  dress(rig: LightRig, { extra }: Look, palette: Palette) {
    this.rig = rig
    const u = this.uniforms
    u.uSky.value = vec(rig.skyLight)
    u.uFloor.value = vec(rig.floor)
    u.uShade.value = vec(rig.shade)
    u.uWall.value = rig.wall
    u.uWindows.value = rig.windows
    u.uContrast.value = rig.contrast
    u.uSaturation.value = rig.saturation
    u.uExposure.value = rig.exposure
    u.uExtra.value = extra.map((name) => vec(rgb(palette[name] as string)))
    for (const [uniform, name] of [['uTrunk', 'trunk'], ['uGlass', 'glass'], ['uDarkGlass', 'darkGlass']]) u[uniform].value = vec(rgb(palette[name] as string))
  }

  // `faces` when the land is folded, `print` when it stands on a map.
  paintGround(land: Land, look: Look, palette: Palette, faces?: BufferGeometry, print?: HTMLCanvasElement) {
    const { hx, hz } = land.block
    const texture = ({ data, cols, rows, channels }: Grid<Uint8Array>) => {
      const t = new DataTexture(data, cols, rows, channels === 1 ? RedFormat : RGBAFormat)
      t.unpackAlignment = 1
      t.minFilter = t.magFilter = LinearFilter
      t.needsUpdate = true
      return t
    }
    const { photo } = land
    if (look.photo && !photo) throw new Error('terrain model: no photo')
    const [cover, ways, streams] = [texture(land.cover), texture(land.ways), texture(land.streams)]
    const above = print ? new CanvasTexture(print) : look.photo && photo ? texture(photo) : null
    if (print && above) Object.assign(above, { flipY: false, generateMipmaps: false, minFilter: LinearFilter })
    const fields = look.sheet ? fieldsTexture(beltOf(land).fields) : null
    const colours = look.ground.colours.map((name) => [palette[name]].flat().map((c) => vec(rgb(c))))
    const material = new ShaderMaterial({
      vertexShader: faces ? FACES_VERTEX : FULL_VERTEX,
      fragmentShader: `${faces ? 'varying vec4 vSheet; varying vec3 vEdge;' : ''}uniform sampler2D uCover, uWays, uStreams, uPhoto, uFields; uniform float uTone; uniform vec2 uHalf, uSize; ${look.ground.colours.map((name, i) => `uniform vec3 c_${name}[${colours[i].length}];`).join(' ')}
${NOISE}${look.ground.glsl}
void main() { vec2 uv = gl_FragCoord.xy / uSize; gl_FragColor = vec4(paintGround((uv * 2.0 - 1.0) * uHalf, uv), 1.0); }`,
      uniforms: {
        uCover: { value: cover }, uWays: { value: ways }, uStreams: { value: streams }, uPhoto: { value: above }, uFields: { value: fields }, uTone: { value: photo?.tone ?? 1 }, uHalf: { value: new Vector2(hx, hz) }, uSize: { value: new Vector2() },
        ...Object.fromEntries(look.ground.colours.map((name, i) => [`c_${name}`, { value: colours[i] }])),
      },
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      side: DoubleSide,
    })
    const w = Math.min(look.sheet ? this.size.sheet : this.size.ground, this.renderer.capabilities.maxTextureSize)
    const [cols, rows] = [Math.round(w * hx), Math.round(w * hz)]
    if (this.ground?.width !== cols || this.ground.height !== rows) {
      this.ground?.dispose()
      this.ground = new WebGLRenderTarget(cols, rows, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, anisotropy: this.renderer.capabilities.getMaxAnisotropy() })
    }
    material.uniforms.uSize.value.set(cols, rows)
    if (faces) {
      const mesh = new Mesh(faces, material)
      mesh.frustumCulled = false
      this.renderer.setRenderTarget(this.ground)
      this.renderer.render(new Scene().add(mesh), this.shadowCamera)
    } else this.lay(material, this.ground)
    material.dispose()
    cover.dispose()
    ways.dispose()
    streams.dispose()
    above?.dispose()
    fields?.dispose()
    this.uniforms.uGround.value = this.ground.texture
    this.uniforms.uHalf.value.set(hx, hz)
  }

  private lay(material: ShaderMaterial, to: WebGLRenderTarget | null) {
    this.paper.material = material
    this.renderer.setRenderTarget(to)
    this.renderer.render(this.paperScene, this.shadowCamera)
  }

  private aim(scene: Scene, { to, light }: Lamp) {
    const camera = this.shadowCamera
    const { distance, middleY } = camera.userData as { distance: number; middleY: number }
    camera.up.set(0, 1, 0)
    if (Math.abs(to[1]) > 0.98) camera.up.set(1, 0, 0)
    camera.position.set(to[0] * distance, to[1] * distance + middleY, to[2] * distance)
    camera.lookAt(0, middleY, 0)
    camera.updateMatrixWorld()
    this.uniforms.uLamp.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.uniforms.uToLamp.value.set(...to)
    this.uniforms.uLampLight.value.set(...light)
    this.renderer.setRenderTarget(this.shadow)
    this.renderer.clear()
    scene.overrideMaterial = this.shadowMaterial
    scene.traverse((o) => o.name === 'floor' && (o.visible = false))
    this.renderer.render(scene, camera)
    scene.traverse((o) => (o.visible = true))
    scene.overrideMaterial = null
  }

  // The floor alone, or all but the floor.
  private only(scene: Scene, floor: boolean) {
    for (const o of scene.children) o.visible = (o.name === 'floor') === floor
  }

  private wear(scene: Scene, set: Record<Part, ShaderMaterial>) {
    scene.traverse((o) => o instanceof Mesh && (o.material = set[o.name as Part]))
  }

  // The soft clouds in the air; the next picture is drawn with them.
  setClouds(list: readonly StandingCloud[], light: LightMode) {
    const { uCloudShade, uCloudy } = this.uniforms
    this.cloudy = list.length > 0
    uCloudy.value.z = 0
    if (!this.cloudy) return
    this.clouds ??= new Clouds(this.uniforms)
    this.clouds.set(list, this.rig!, light, uCloudy.value)
    this.lay(this.clouds.shade, this.clouds.target)
    uCloudShade.value = this.clouds.target.texture
  }

  private layClouds(camera: PerspectiveCamera, steps: number) {
    const { clouds, one } = this
    if (!this.cloudy || !clouds || !one?.depthTexture) return
    clouds.look(camera, one.depthTexture, one.width, one.height, steps)
    this.lay(clouds.view, null)
  }

  // The block's shadow grows thin towards the edges of this part of the picture, 0–1 from its top left corner.
  fadeAt({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
    const { width, height } = this.renderer.domElement
    this.uniforms.uFade.value.set(x * width, (1 - y - h) * height, (x + w) * width, (1 - y) * height)
  }

  quickPicture(scene: Scene, camera: PerspectiveCamera) {
    const rig = this.rig!
    this.wear(scene, this.quick)
    const l = Math.hypot(...rig.sun)
    this.aim(scene, { to: [rig.sun[0] / l, rig.sun[1] / l, rig.sun[2] / l], light: [...rig.sunLight] })
    this.uniforms.uCloudy.value.z = this.cloudy ? 1 : 0
    this.renderer.setRenderTarget(null)
    this.renderer.clear()
    this.renderer.render(scene, camera)
    if (!this.cloudy) return
    // The canvas doesn't tell how far its dots are.
    this.makeRoom(this.renderer.domElement.width, this.renderer.domElement.height)
    scene.overrideMaterial = this.shadowMaterial
    this.renderer.setRenderTarget(this.one)
    this.renderer.clear()
    this.renderer.render(scene, camera)
    scene.overrideMaterial = null
    this.layClouds(camera, this.size.steps / 2)
  }

  private makeRoom(w: number, h: number) {
    if (this.one?.width !== w || this.one.height !== h || (this.cloudy && !this.one.depthTexture)) {
      this.one?.dispose()
      this.sum?.dispose()
      this.shade?.dispose()
      this.one = new WebGLRenderTarget(w, h, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, ...(this.cloudy && { depthTexture: new DepthTexture(w, h, UnsignedIntType) }) })
      this.sum = new WebGLRenderTarget(w, h, { type: this.sumType, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter })
      if (this.cutout) this.shade = new WebGLRenderTarget(w, h, { type: HalfFloatType, format: RGFormat, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter })
    }
  }

  begin(w: number, h: number) {
    this.makeRoom(w, h)
    this.count = 0
    for (const target of [this.sum, this.shade]) {
      if (!target) continue
      this.renderer.setRenderTarget(target)
      this.renderer.clear()
    }
  }

  addLamps(scene: Scene, camera: PerspectiveCamera, howMany: number) {
    const [one, sum] = [this.one!, this.sum!]
    this.wear(scene, this.lamp)
    const still = camera.projectionMatrix.clone()
    for (let k = 0; k < howMany; k++) {
      const i = this.count++
      this.aim(scene, lampAt(i, this.rig!))
      this.uniforms.uCloudy.value.z = this.cloudy && isSun(i) ? 1 : 0
      const shake = (salt: number) => (hash(i, salt) + hash(i, salt + 1) - 1) * 2 * BLUR
      camera.projectionMatrix.copy(still)
      camera.projectionMatrix.elements[8] += shake(0) / one.width
      camera.projectionMatrix.elements[9] += shake(2) / one.height
      this.renderer.setRenderTarget(one)
      this.renderer.clear()
      if (this.shade) this.only(scene, false)
      this.renderer.render(scene, camera)
      if (this.shade) {
        this.only(scene, true)
        this.renderer.setRenderTarget(this.shade)
        this.renderer.render(scene, camera)
        scene.traverse((o) => (o.visible = true))
      }
      this.add.uniforms.uOne.value = one.texture
      this.lay(this.add, sum)
    }
    camera.projectionMatrix.copy(still)
  }

  showSum(camera: PerspectiveCamera) {
    this.show.uniforms.uSum.value = this.sum!.texture
    this.show.uniforms.uCount.value = this.count
    this.show.uniforms.uReached.value = this.shade?.texture ?? null
    this.lay(this.show, null)
    this.layClouds(camera, this.size.steps)
  }

  // An estimate; the browser tells no real numbers.
  get bytes(): number {
    const dots = (t: { width: number; height: number } | null, each: number) => (t ? t.width * t.height * each : 0)
    const { width, height } = this.renderer.domElement
    // The canvas: four samples of colour and depth, and the plain picture.
    return dots({ width, height }, 36) + dots(this.shadow, 5) + dots(this.ground, 5.33) + dots(this.one, 12) + dots(this.shade, 4) + dots(this.sum, this.sumType === FloatType ? 16 : 8) + (this.clouds?.bytes ?? 0)
  }

  dispose() {
    for (const m of [...Object.values(this.quick), ...Object.values(this.lamp), this.shadowMaterial, this.add, this.show]) m.dispose()
    for (const t of [this.shadow, this.one, this.sum, this.shade, this.ground]) t?.dispose()
    ;(this.shadow.depthTexture as Texture | null)?.dispose()
    this.clouds?.dispose()
    this.paper.geometry.dispose()
  }
}
