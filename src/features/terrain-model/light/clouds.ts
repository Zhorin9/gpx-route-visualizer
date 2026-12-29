import { CustomBlending, Data3DTexture, HalfFloatType, LinearFilter, Matrix4, NoBlending, OneFactor, OneMinusSrcAlphaFactor, RedFormat, RepeatWrapping, RGFormat, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget, type IUniform, type PerspectiveCamera, type Texture } from 'three'
import { hash } from '../data/noise'
import type { LightRig } from '../looks/look'
import type { LightMode } from '../types'
import { FLAT, MOST_CLOUDS, type StandingCloud } from '../scene/clouds'
import { FINISH, NOISE } from './glsl'

const NOISE_SIZE = 64
const SHADE_SIZE = 512
// Half the side of the piece of land the clouds' shadows are drawn for.
const REACH = 2.4
const THICK = 46
const SHADE_DEPTH = 0.92
// White ones would outshine the route and the lit windows at night.
const SEEN = { day: new Vector3(1, 1, 1), night: new Vector3(0.36, 0.4, 0.47) }

// Round lumps: how near the nearest of scattered dots is. It repeats without a seam.
function lumps(n: number, salt: number) {
  const dots = Float32Array.from({ length: n ** 3 * 3 }, (_, i) => hash(Math.floor(i / 3), (i % 3) + 1, salt))
  return (x: number, y: number, z: number) => {
    const [a, b, c] = [x * n, y * n, z * n]
    const [i, j, k] = [Math.floor(a), Math.floor(b), Math.floor(c)]
    let least = 1
    for (let q = i - 1; q <= i + 1; q++) {
      for (let r = j - 1; r <= j + 1; r++) {
        for (let s = k - 1; s <= k + 1; s++) {
          const at = (((q + n) % n) + ((r + n) % n) * n + ((s + n) % n) * n * n) * 3
          least = Math.min(least, (q + dots[at] - a) ** 2 + (r + dots[at + 1] - b) ** 2 + (s + dots[at + 2] - c) ** 2)
        }
      }
    }
    return 1 - Math.sqrt(least)
  }
}

let known: Uint8Array | null = null
function billows(): Uint8Array {
  if (known) return known
  const [large, middle, small] = [lumps(3, 1), lumps(6, 2), lumps(12, 3)]
  const data = new Uint8Array(NOISE_SIZE ** 3 * 2)
  let at = 0
  for (let k = 0; k < NOISE_SIZE; k++) {
    for (let j = 0; j < NOISE_SIZE; j++) {
      for (let i = 0; i < NOISE_SIZE; i++) {
        const [x, y, z] = [i / NOISE_SIZE, j / NOISE_SIZE, k / NOISE_SIZE]
        const m = middle(x, y, z)
        data[at++] = 255 * (0.62 * large(x, y, z) + 0.38 * m)
        data[at++] = 255 * (0.6 * m + 0.4 * small(x, y, z))
      }
    }
  }
  return (known = data)
}

const CLOUD_AT = /* glsl */ `
uniform highp sampler3D uNoise;
// x, y, z and half the width; then the amount, the stretch and the shape.
uniform vec4 uCloud[${MOST_CLOUDS}];
uniform vec3 uKind[${MOST_CLOUDS}];
uniform int uClouds;
uniform vec3 uSunTo;
// Where the clouds begin and end, and the middle between.
uniform vec3 uLayer;
float cloudAt(vec3 p, bool fine) {
  float most = 0.0;
  for (int i = 0; i < uClouds; i++) {
    vec3 at = (p - uCloud[i].xyz) / uCloud[i].w, q = at;
    q.xz /= 1.0 + vec2(max(uKind[i].y, 0.0), max(-uKind[i].y, 0.0));
    q.y /= ${FLAT.toFixed(2)};
    // Flat underneath.
    if (q.y < 0.0) q.y *= 3.6;
    float inside = 1.0 - length(q);
    if (inside < -0.25) continue;
    at += uKind[i].z * 9.0;
    float body = inside * 1.15 + (texture(uNoise, at * 0.58).r - 0.52) * 1.2 - (1.0 - uKind[i].x) * 2.0;
    body -= fine ? (1.0 - texture(uNoise, at * 1.5).g) * 0.3 : 0.14;
    most = max(most, body * smoothstep(-0.25, 0.1, inside));
  }
  return smoothstep(0.0, 0.22, most);
}
`

const SHADE = /* glsl */ `
${CLOUD_AT}
void main() {
  vec2 at = (gl_FragCoord.xy / ${SHADE_SIZE}.0 * 2.0 - 1.0) * ${REACH.toFixed(1)};
  vec3 along = uSunTo / uSunTo.y, by = along * (uLayer.y - uLayer.x) / 28.0;
  vec3 p = vec3(at.x, uLayer.z, at.y) + along * (uLayer.x - uLayer.z);
  float sum = 0.0;
  for (int i = 0; i < 28; i++) { sum += cloudAt(p, false); p += by; }
  gl_FragColor = vec4(exp(-sum * length(by) * ${(THICK * 1.7).toFixed(1)}));
}
`

const VIEW = /* glsl */ `
${NOISE}${FINISH}${CLOUD_AT}
uniform highp sampler2D uDepth;
uniform mat4 uBack;
uniform vec3 uEye, uSunLight, uSkyLight;
uniform vec2 uSize;
uniform int uSteps;
void main() {
  gl_FragColor = vec4(0.0);
  vec4 far = uBack * vec4(gl_FragCoord.xy / uSize * 2.0 - 1.0, texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r * 2.0 - 1.0, 1.0);
  vec3 dir = far.xyz / far.w - uEye;
  float end = length(dir);
  dir /= end;
  float a = max(0.0, (uLayer.y - uEye.y) / dir.y), b = min((uLayer.x - uEye.y) / dir.y, end);
  if (dir.y >= 0.0 || b <= a) return;
  float by = (b - a) / float(uSteps), t = a + by * hash3(vec3(gl_FragCoord.xy, 3.0)), through = 1.0;
  // Only the stretch of the ray that goes by a cloud is walked.
  float from = b, to = a;
  for (int i = 0; i < uClouds; i++) {
    vec3 o = uCloud[i].xyz - uEye;
    float r = uCloud[i].w * 1.25 * (1.0 + abs(uKind[i].y)), mid = dot(o, dir), half2 = r * r - dot(o, o) + mid * mid;
    if (half2 <= 0.0) continue;
    from = min(from, mid - sqrt(half2));
    to = max(to, mid + sqrt(half2));
  }
  if (to <= from) return;
  t += by * max(0.0, floor((from - a) / by));
  to = min(to, b);
  float ahead = 0.9 + 0.35 * pow(max(dot(dir, uSunTo), 0.0), 3.0);
  vec3 light = vec3(0.0);
  for (int i = 0; i < uSteps && t < to && through > 0.01; i++, t += by) {
    vec3 p = uEye + dir * t;
    float d = cloudAt(p, true);
    if (d <= 0.003) continue;
    float before = 0.0, r = 0.012;
    vec3 q = p;
    for (int k = 0; k < 6; k++) { q += uSunTo * r; before += cloudAt(q, false) * r; r *= 1.45; }
    before *= ${(THICK * 0.55).toFixed(1)};
    // Light also comes round about, from the rest of the cloud.
    float sun = max(exp(-before), 0.3 * exp(-before * 0.25)) * ahead;
    float high = clamp((p.y - uLayer.x) / (uLayer.y - uLayer.x), 0.0, 1.0);
    float held = 1.0 - exp(-d * by * ${THICK}.0);
    light += through * held * 0.93 * (uSunLight * 0.4 * sun + uSkyLight * mix(0.55, 1.35, high));
    through *= 1.0 - held;
  }
  float much = 1.0 - through;
  if (much > 0.002) gl_FragColor = vec4(finish(light / much) * much, much);
}
`

const FULL_VERTEX = 'void main() { gl_Position = vec4(position, 1.0); }'

// Soft clouds are no things of the scene: they are laid over the finished picture once, and their shadow is one small map that every lamp of the sun looks into.
export class Clouds {
  readonly target = new WebGLRenderTarget(SHADE_SIZE, SHADE_SIZE, { type: HalfFloatType, format: RedFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter })
  readonly shade: ShaderMaterial
  readonly view: ShaderMaterial
  private readonly noise = new Data3DTexture(billows() as Uint8Array<ArrayBuffer>, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE)
  private readonly uniforms: Record<string, IUniform>

  constructor({ uContrast, uSaturation, uExposure }: Record<string, IUniform>) {
    Object.assign(this.noise, { format: RGFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping, unpackAlignment: 1, needsUpdate: true })
    this.uniforms = {
      uContrast, uSaturation, uExposure, uNoise: { value: this.noise }, uCloud: { value: Array.from({ length: MOST_CLOUDS }, () => new Vector4()) }, uKind: { value: Array.from({ length: MOST_CLOUDS }, () => new Vector3()) }, uClouds: { value: 0 },
      uSunTo: { value: new Vector3() }, uSunLight: { value: new Vector3() }, uSkyLight: { value: new Vector3() }, uLayer: { value: new Vector3() }, uDepth: { value: null }, uBack: { value: new Matrix4() }, uEye: { value: new Vector3() }, uSize: { value: new Vector2() }, uSteps: { value: 1 },
    }
    const full = { vertexShader: FULL_VERTEX, uniforms: this.uniforms, depthTest: false, depthWrite: false }
    this.shade = new ShaderMaterial({ ...full, fragmentShader: SHADE, blending: NoBlending })
    this.view = new ShaderMaterial({ ...full, fragmentShader: VIEW, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor })
  }

  // How high they hang and how far their shadows are drawn, for `throughClouds`.
  set(list: readonly StandingCloud[], { sun, sunLight, skyLight }: LightRig, light: LightMode, out: Vector4) {
    const u = this.uniforms
    u.uClouds.value = list.length
    list.forEach(({ x, y, z, r, amount, long, seed }, i) => {
      u.uCloud.value[i].set(x, y, z, r)
      u.uKind.value[i].set(amount, long, seed)
    })
    const low = Math.min(...list.map((c) => c.y - c.r * FLAT * 0.6))
    const high = Math.max(...list.map((c) => c.y + c.r * FLAT * 1.3))
    u.uLayer.value.set(low, high, (low + high) / 2)
    u.uSunTo.value.set(...sun).normalize()
    const seen = SEEN[light]
    u.uSunLight.value.set(...sunLight).multiply(seen)
    u.uSkyLight.value.set(...skyLight).multiply(seen)
    out.set((low + high) / 2, REACH, 1, SHADE_DEPTH)
  }

  look(camera: PerspectiveCamera, depth: Texture, width: number, height: number, steps: number) {
    const u = this.uniforms
    u.uDepth.value = depth
    u.uSize.value.set(width, height)
    u.uEye.value.copy(camera.position)
    u.uBack.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert()
    u.uSteps.value = steps
  }

  get bytes() {
    return SHADE_SIZE ** 2 * 2 + NOISE_SIZE ** 3 * 2
  }

  dispose() {
    this.target.dispose()
    this.noise.dispose()
    this.shade.dispose()
    this.view.dispose()
  }
}
