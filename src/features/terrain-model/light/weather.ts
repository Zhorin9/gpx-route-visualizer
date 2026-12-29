// PROTOTYPE for choosing how the weather looks. Settings come from window.__weather.
import { AddEquation, CustomBlending, Data3DTexture, DataTexture, HalfFloatType, LinearFilter, Matrix4, NoBlending, OneFactor, OneMinusSrcAlphaFactor, RedFormat, RepeatWrapping, RGFormat, ShaderMaterial, Vector3, Vector4, WebGLRenderTarget, type IUniform, type PerspectiveCamera } from 'three'
import type { LightRig } from '../looks/look'
import { hash, mix, smooth } from '../data/noise'
import { FINISH, NOISE } from './glsl'

export interface WeatherWish {
  clouds?: 'small' | 'veil' | 'edge' | null
  solid?: 'soft' | 'paper' | null
  // 0 white, 1 a rain cloud.
  grey?: number
  fog?: number
  rain?: number
  snow?: number
  sun?: number
  salt?: number
  // Seconds of the film still to go; 0 is the post.
  left?: number
  steps?: number
}
export const wish = (): WeatherWish => (window as unknown as { __weather?: WeatherWish }).__weather ?? {}

const MOST = 24
const SIZE = 64

let made: Data3DTexture | null = null
// Billows: the nearest of scattered dots, twice over.
function billows() {
  if (made) return made
  const dots = (n: number, salt: number) => Array.from({ length: n ** 3 }, (_, i) => [hash(i, 1, salt), hash(i, 2, salt), hash(i, 3, salt)])
  const layer = (n: number, salt: number) => {
    const d = dots(n, salt)
    return (x: number, y: number, z: number) => {
      const [a, b, c] = [x * n, y * n, z * n]
      const [i, j, k] = [Math.floor(a), Math.floor(b), Math.floor(c)]
      let least = 9
      for (let q = -1; q <= 1; q++) for (let r = -1; r <= 1; r++) for (let s = -1; s <= 1; s++) {
        const o = d[((i + q + n) % n) + ((j + r + n) % n) * n + ((k + s + n) % n) * n * n]
        least = Math.min(least, (i + q + o[0] - a) ** 2 + (j + r + o[1] - b) ** 2 + (k + s + o[2] - c) ** 2)
      }
      return 1 - Math.min(1, Math.sqrt(least))
    }
  }
  const [l3, l6, l12] = [layer(3, 1), layer(6, 2), layer(12, 3)]
  const data = new Uint8Array(SIZE ** 3 * 2)
  for (let k = 0, at = 0; k < SIZE; k++) for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const p = [i / SIZE, j / SIZE, k / SIZE] as const
    const [a, b, c] = [l3(...p), l6(...p), l12(...p)]
    data[at++] = 255 * (0.62 * a + 0.38 * b)
    data[at++] = 255 * (0.6 * b + 0.4 * c)
  }
  made = new Data3DTexture(data, SIZE, SIZE, SIZE)
  Object.assign(made, { format: RGFormat, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping, unpackAlignment: 1, needsUpdate: true })
  return made
}

const CLOUDS = /* glsl */ `
uniform highp sampler3D uNoise;
uniform vec4 uCloud[${MOST}];
uniform vec4 uCloudMore[${MOST}]; // amount, flatness, seed
uniform int uClouds;
uniform vec4 uVeil; // height, half its thickness, amount, drift
uniform vec2 uBlock;
float cloudAt(vec3 p, bool fine) {
  float most = 0.0;
  for (int i = 0; i < uClouds; i++) {
    vec4 c = uCloud[i], m = uCloudMore[i];
    vec3 q = (p - c.xyz) / c.w;
    q.xz /= 1.0 + vec2(max(m.w, 0.0), max(-m.w, 0.0));
    q.y /= m.y;
    // Flat underneath.
    if (q.y < 0.0) q.y *= 3.6;
    float inside = 1.0 - length(q);
    if (inside < -0.25) continue;
    vec3 o = (p - c.xyz) / c.w + m.z;
    float body = inside * 1.15 + (texture(uNoise, o * 0.58).r - 0.52) * 1.2 - (1.0 - m.x) * 2.0;
    if (fine) body -= (1.0 - texture(uNoise, o * 1.5).g) * 0.3;
    else body -= 0.14;
    most = max(most, body * smoothstep(-0.25, 0.1, inside));
  }
  float d = smoothstep(0.0, 0.22, most);
  if (uVeil.z > 0.0) {
    float h = abs(p.y - uVeil.x) / uVeil.y;
    if (h < 1.0) {
      vec2 s = vec2(p.x + uVeil.w, p.z);
      s = mat2(0.94, -0.34, 0.34, 0.94) * s;
      float wide = texture(uNoise, vec3(s.x * 0.2, 0.3, s.y * 0.5)).r;
      float thin = texture(uNoise, vec3(s.x * 0.5 + wide * 0.25, 0.7, s.y * 1.9)).r;
      float wisp = texture(uNoise, vec3(s.x * 1.3 + thin * 0.3, 0.2, s.y * 5.0)).g;
      float v = smoothstep(0.5, 0.78, wide * 0.6 + thin * 0.36 + wisp * 0.2) * (1.0 - h * h);
      vec2 out2 = smoothstep(vec2(0.0), vec2(-0.16), abs(p.xz) - uBlock);
      d = max(d, v * uVeil.z * out2.x * out2.y);
    }
  }
  return d;
}
`

const FULL = 'void main() { gl_Position = vec4(position, 1.0); }'

const SHADE_MAP = /* glsl */ `
${CLOUDS}
uniform vec3 uSunTo;
uniform vec4 uLayer; // from, to, middle, thickness
uniform float uReach;
void main() {
  vec2 at = (gl_FragCoord.xy / 512.0 * 2.0 - 1.0) * uReach;
  float sum = 0.0;
  vec3 step3 = uSunTo / uSunTo.y * (uLayer.y - uLayer.x) / 28.0;
  vec3 p = vec3(at.x, uLayer.z, at.y) + uSunTo / uSunTo.y * (uLayer.x - uLayer.z);
  for (int i = 0; i < 28; i++) { sum += cloudAt(p, false); p += step3; }
  gl_FragColor = vec4(exp(-sum * length(step3) * uLayer.w * 1.7));
}
`

const VIEW = /* glsl */ `
${NOISE}${FINISH}${CLOUDS}
uniform highp sampler2D uDepth;
uniform sampler2D uAway;
uniform mat4 uBack;
uniform vec3 uEye, uSunTo, uSunLight, uSkyLight;
uniform vec4 uLayer;
uniform vec2 uSize, uCeiling;
uniform vec4 uFall; // fog, rain, snow, clock
uniform vec2 uLand; // lowest and highest ground
uniform float uGrey;
uniform int uSteps;
vec2 box(vec3 o, vec3 d, vec3 lo, vec3 hi) {
  vec3 a = (lo - o) / d, b = (hi - o) / d;
  vec3 n = min(a, b), f = max(a, b);
  return vec2(max(max(n.x, n.y), n.z), min(min(f.x, f.y), f.z));
}
vec4 over(vec4 front, vec4 back) { return front + (1.0 - front.a) * back; }
void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  float z = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r;
  vec4 far4 = uBack * vec4(uv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0);
  vec3 ground = far4.xyz / far4.w, dir = ground - uEye;
  float end = length(dir);
  dir /= end;
  float grain = hash3(vec3(gl_FragCoord.xy, 3.0));
  // How far from the ride the land behind this dot lies.
  bool onLand = all(lessThan(abs(ground.xz), uBlock + 0.02));
  float away = onLand ? texture(uAway, ground.xz / uBlock / 2.0 + 0.5).r : 1.0;
  float clear = smoothstep(0.025, 0.16, away);
  vec4 sum = vec4(0.0);

  if (uClouds > 0 || uVeil.z > 0.0) {
    float a = (uLayer.y - uEye.y) / dir.y, b = min((uLayer.x - uEye.y) / dir.y, end);
    if (b > a) {
      float s = (b - a) / float(uSteps);
      float t = a + s * grain;
      float through = 1.0;
      vec3 light = vec3(0.0);
      float phase = 0.9 + 0.35 * pow(max(dot(dir, uSunTo), 0.0), 3.0);
      for (int i = 0; i < uSteps && through > 0.01; i++, t += s) {
        vec3 p = uEye + dir * t;
        float d = cloudAt(p, true);
        if (d <= 0.003) continue;
        float tau = 0.0;
        float r = 0.012;
        vec3 q = p;
        for (int k = 0; k < 6; k++) { q += uSunTo * r; tau += cloudAt(q, false) * r; r *= 1.45; }
        tau *= uLayer.w * 0.55;
        float reach = max(exp(-tau), 0.3 * exp(-tau * 0.25));
        float h = clamp((p.y - uLayer.x) / (uLayer.y - uLayer.x), 0.0, 1.0);
        vec3 c = mix(vec3(0.93), vec3(0.2, 0.215, 0.235), uGrey) * (uSunLight * 0.40 * reach * phase + uSkyLight * mix(0.55, 1.35, h));
        float absorbed = 1.0 - exp(-d * s * uLayer.w);
        light += through * absorbed * c;
        through *= 1.0 - absorbed;
      }
      float alpha = (1.0 - through) * (uVeil.z > 0.0 ? mix(0.05, 1.0, clear) : 1.0);
      if (alpha > 0.002) sum = vec4(finish(light / (1.0 - through)) * alpha, alpha);
    }
  }

  if (uFall.x > 0.0) {
    float top = mix(uLand.x, uLand.y, 0.58) + 0.04;
    vec2 span = box(uEye, dir, vec3(-uBlock.x, uLand.x - 0.02, -uBlock.y), vec3(uBlock.x, top + 0.08, uBlock.y));
    span.y = min(span.y, end);
    if (span.y > span.x) {
      float s = (span.y - span.x) / 28.0, t = span.x + s * grain, thick = 0.0, lift = 0.0;
      for (int i = 0; i < 28; i++, t += s) {
        vec3 p = uEye + dir * t;
        float n = texture(uNoise, vec3(p.x * 0.5 + uFall.w * 0.01, p.y * 1.4, p.z * 0.5)).r;
        float m = texture(uNoise, vec3(p.x * 1.3, p.y * 2.2, p.z * 1.3)).g;
        float level = top + (n - 0.55) * 0.17 + (m - 0.5) * 0.05;
        float d = smoothstep(0.0, 0.07, level - p.y);
        thick += d * s;
        lift += d * s * smoothstep(uLand.x, top, p.y);
      }
      float a = (1.0 - exp(-thick * 13.0 * uFall.x)) * mix(0.1, 0.96, smoothstep(0.02, 0.2, away));
      vec3 c = finish(vec3(0.8, 0.84, 0.88) * (uSunLight * 0.3 + uSkyLight * 0.9) * (0.75 + 0.45 * lift / max(thick, 1e-4)));
      sum = over(sum, vec4(c * a, a));
    }
  }

  float falls = max(uFall.y, uFall.z);
  if (falls > 0.0) {
    float a = 0.0;
    vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
    vec3 ahead = normalize(vec3(uEye.x, 0.0, uEye.z));
    for (int i = 0; i < 14; i++) {
      // Upright sheets one behind another, facing the viewer.
      float at = (float(i) + 0.5) / 14.0 * 2.4 - 1.2;
      float t = (at - dot(uEye, ahead)) / dot(dir, ahead);
      if (t <= 0.0 || t > end) continue;
      vec3 p = uEye + dir * t;
      vec2 edge = smoothstep(vec2(0.0), vec2(0.06), uBlock - abs(p.xz));
      float here = edge.x * edge.y * smoothstep(uCeiling.x, uCeiling.x - 0.12, p.y);
      if (here <= 0.0) continue;
      float x = dot(p, side) + 7.0 + float(i) * 0.37;
      if (uFall.y > 0.0) {
        x += p.y * 0.16;
        float col = floor(x * 210.0);
        float y = p.y * 7.5 + hash2(vec2(col, float(i))) * 40.0 + uFall.w * 9.0;
        float on = step(0.62, hash2(vec2(col + 0.5, floor(y) + float(i) * 91.0)));
        float f = fract(y), g = fract(x * 210.0) - 0.5;
        a += here * on * smoothstep(0.0, 0.25, f) * smoothstep(0.62, 0.35, f) * smoothstep(0.24, 0.06, abs(g)) * 0.4;
      } else {
        vec2 cell = vec2(x, p.y + uFall.w * 0.08) * 34.0;
        vec2 id = floor(cell);
        float pick = hash2(id + float(i) * 57.0);
        vec2 o = vec2(hash2(id + 11.0 + float(i)), hash2(id + 23.0 + float(i))) * 0.6 + 0.2;
        float r = 0.045 + 0.075 * hash2(id + 41.0);
        a += here * step(0.72, pick) * smoothstep(r, r * 0.45, length(fract(cell) - o)) * 0.9;
      }
    }
    a = min(a, 0.9) * falls * mix(0.3, 1.0, clear);
    vec3 c = uFall.y > 0.0 ? vec3(0.80, 0.85, 0.9) : vec3(0.97, 0.98, 1.0);
    sum = over(vec4(c * a, a), sum);
  }
  gl_FragColor = sum;
}
`

export interface Scenery {
  camera: PerspectiveCamera
  heightAt?: (x: number, z: number) => number
  hx: number
  hz: number
  top: number
  low: number
  // x, y in parts of the picture.
  screen: Float32Array
  line: Float32Array
  // Things not to stand in front of, in parts of the picture.
  standing: readonly { x: number; z: number }[]
  spots: readonly { x: number; y: number }[]
  clear?: { x: number; y: number; w: number; h: number }
  aspect: number
}

export interface Cloud { x: number; y: number; z: number; r: number; flat: number; seed: number; tall: number; long: number }

const REACH = 2.4

// Places in the air that are the same for every view of a block.
export function placesFor(kind: 'small' | 'edge', { hx, hz, top, heightAt = () => top }: Pick<Scenery, 'hx' | 'hz' | 'top' | 'heightAt'>, salt: number): Cloud[] {
  const out: Cloud[] = []
  if (kind === 'small') {
    const step = 0.25
    const [nx, nz] = [Math.floor(hx / step), Math.floor(hz / step)]
    for (let j = -nz; j <= nz; j++) for (let i = -nx; i <= nx; i++) {
      const h = (k: number) => hash(i + 50, j + 50, salt * 10 + k)
      const r = mix(0.13, 0.27, h(1) ** 1.6)
      out.push({ x: (i + (h(2) - 0.5) * 0.9) * step, z: (j + (h(3) - 0.5) * 0.9) * step, y: top + 0.11 + 0.04 * h(4), r, flat: 0.5, seed: h(5) * 9, tall: r + 0.1 * h(6), long: mix(-0.1, 0.45, h(7)) })
    }
    return out.sort((a, b) => b.tall - a.tall)
  }
  const around = 2 * (hx + hz) * 2
  const n = 15
  for (let k = 0; k < n; k++) {
    const h = (q: number) => hash(k, q, salt * 10 + 7)
    let d = ((k + 0.5 + (h(0) - 0.5) * 0.5) / n) * around
    const sides: [number, number, number, number, number][] = [[-hx, -hz, 1, 0, 2 * hx], [hx, -hz, 0, 1, 2 * hz], [hx, hz, -1, 0, 2 * hx], [-hx, hz, 0, -1, 2 * hz]]
    let s = 0
    while (d > sides[s][4]) d -= sides[s++][4]
    const [x, z, ax, az] = sides[s]
    const r = mix(0.24, 0.36, h(1))
    out.push({ x: (x + ax * d) * 1.0, z: (z + az * d) * 1.0, y: heightAt((x + ax * d) * 0.97, (z + az * d) * 0.97) + 0.03 * h(2), r, flat: 0.5, seed: h(3) * 9, tall: 1, long: ax ? 0.5 : -0.5 })
  }
  return out
}

// How far from its middle, in its own sizes, the nearest thing it must not cover lies: it shrinks and melts as the view brings it before the ride, a sight or the texts. Told by the view alone.
// The first of the list have their place; the next ones only stand where there is room left.
export function standing(places: readonly Cloud[], s: Scenery, most: number, gap: number, apart: number): { c: Cloud; amount: number }[] {
  const out: { c: Cloud; amount: number }[] = []
  let sum = 0
  for (const c of places) {
    const room = roomFor(c, s)
    const size = Math.min(1, room / apart)
    let amount = smooth(0.5, 0.72, size) * smooth(0, 1, most - sum)
    for (const o of out) amount *= 1 - o.amount * (1 - smooth(0.75 * gap, gap, Math.hypot(c.x - o.c.x, c.z - o.c.z) / (c.r + o.c.r)))
    if (amount < 0.02) continue
    sum += amount
    out.push({ c: { ...c, r: c.r * Math.max(0.5, size) }, amount })
    if (out.length === MOST) break
  }
  return out
}

export function roomFor(c: Cloud, s: Scenery, wide = 1): number {
  const p = new Vector3(c.x, c.y, c.z).project(s.camera)
  const [x, y] = [p.x / 2 + 0.5, 0.5 - p.y / 2]
  const m = s.camera.projectionMatrix.elements
  const eye = new Vector3(c.x, c.y, c.z).applyMatrix4(s.camera.matrixWorldInverse)
  // Before the lens or behind it there is no cloud to see.
  const open = smooth(c.r * 1.2, c.r * 3, -eye.z)
  if (open <= 0) return 0
  const rx = (c.r * (1 + 0.75 * Math.abs(c.long)) * wide * m[0]) / -eye.z / 2
  const pitch = Math.asin(s.camera.position.clone().normalize().y)
  const ry = ((c.r * (1 + 0.25 * Math.abs(c.long)) * wide * m[5]) / -eye.z / 2) * (Math.sin(pitch) * 0.92 + c.flat * Math.cos(pitch) * 0.5)
  let least = 9
  for (let i = 0; i < s.screen.length; i += 2) least = Math.min(least, Math.hypot((s.screen[i] - x) / rx, (s.screen[i + 1] - y) / ry))
  for (const q of s.spots) least = Math.min(least, Math.hypot((q.x - x) / rx, (q.y - y) / ry))
  if (s.clear) {
    const dx = Math.max(s.clear.x - x, 0, x - s.clear.x - s.clear.w), dy = Math.max(s.clear.y - y, 0, y - s.clear.y - s.clear.h)
    least = Math.min(least, Math.hypot(dx / rx, dy / ry))
  }
  return Math.min(least, 2) * open
}

export class Weather {
  private readonly uniforms: Record<string, IUniform>
  private readonly shade = new WebGLRenderTarget(512, 512, { type: HalfFloatType, format: RedFormat, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter })
  solid: { c: Cloud; amount: number }[] = []
  readonly map: ShaderMaterial
  readonly view: ShaderMaterial
  private away: DataTexture | null = null
  private awayFor: Float32Array | null = null

  constructor(shared: Record<string, IUniform>) {
    this.uniforms = {
      uNoise: { value: billows() }, uCloud: { value: Array.from({ length: MOST }, () => new Vector4()) }, uCloudMore: { value: Array.from({ length: MOST }, () => new Vector4()) }, uClouds: { value: 0 }, uVeil: { value: new Vector4() },
      uBlock: { value: new Vector4() }, uSunTo: { value: new Vector3() }, uSunLight: { value: new Vector3() }, uSkyLight: { value: new Vector3() }, uLayer: { value: new Vector4() }, uReach: { value: REACH }, uDepth: { value: null }, uAway: { value: null }, uBack: { value: new Matrix4() },
      uEye: { value: new Vector3() }, uSize: { value: new Vector4() }, uCeiling: { value: new Vector4() }, uFall: { value: new Vector4() }, uLand: { value: new Vector4() }, uGrey: { value: 0 }, uSteps: { value: 72 },
      uContrast: shared.uContrast, uSaturation: shared.uSaturation, uExposure: shared.uExposure,
    }
    shared.uCloudShade = { value: this.shade.texture }
    shared.uSky2 = { value: new Vector4(1, REACH, 0, 1) }
    shared.uSnow = { value: 0 }
    shared.uWet = { value: 0 }
    const flat = { vertexShader: FULL, uniforms: this.uniforms, depthTest: false, depthWrite: false }
    this.map = new ShaderMaterial({ ...flat, fragmentShader: SHADE_MAP, blending: NoBlending })
    this.view = new ShaderMaterial({ ...flat, fragmentShader: VIEW, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor })
  }

  get on() {
    const w = wish()
    return !!((w.clouds && !w.solid) || w.fog || w.rain || w.snow)
  }

  get target() {
    return this.shade
  }

  arrange(s: Scenery, rig: LightRig, shared: Record<string, IUniform>) {
    const w = wish()
    const u = this.uniforms
    const left = w.left ?? 0
    const set4 = (name: string, ...v: number[]) => (u[name].value as Vector4).set(v[0] ?? 0, v[1] ?? 0, v[2] ?? 0, v[3] ?? 0)
    const kind = w.clouds
    const places = kind === 'small' || kind === 'edge' ? placesFor(kind, s, w.salt ?? 1).map((c) => ({ ...c, x: c.x - left * 0.012 })) : []
    const all = standing(places, s, kind === 'edge' ? 7 : 7, kind === 'edge' ? 0.72 : 1.1, kind === 'edge' ? 1.25 : 1.12)
    this.solid = w.solid ? all : []
    const list = w.solid ? [] : all
    list.forEach(({ c, amount }, i) => {
      u.uCloud.value[i].set(c.x, c.y, c.z, c.r)
      u.uCloudMore.value[i].set(amount, c.flat, c.seed, c.long)
    })
    u.uClouds.value = list.length
    const lift = kind === 'veil' ? 0.06 : 0
    set4('uVeil', s.top + lift, 0.035, kind === 'veil' ? 1 : 0, -left * 0.012)
    const [lo, hi] = list.length ? [Math.min(...list.map(({ c }) => c.y - c.r * c.flat * 0.6)), Math.max(...list.map(({ c }) => c.y + c.r * c.flat * 1.3))] : [s.top + lift - 0.035, s.top + lift + 0.035]
    const middle = (lo + hi) / 2
    set4('uLayer', lo, hi, middle, kind === 'veil' ? 34 : kind === 'edge' ? 30 : 46)
    set4('uFall', w.fog ?? 0, w.rain ?? 0, w.snow ? 1 : 0, left)
    if (!list.length && (w.rain || w.snow)) set4('uLayer', s.top + 0.45, s.top + 0.5, s.top + 0.47, 1)
    set4('uLand', s.low, s.top)
    set4('uCeiling', s.top + (w.rain ? 0.2 : 0.3))
    u.uGrey.value = w.grey ?? 0
    u.uSteps.value = w.steps ?? 72
    ;(u.uBlock.value as Vector4).set(s.hx, s.hz, 0, 0)
    const l = Math.hypot(...rig.sun)
    u.uSunTo.value.set(...rig.sun.map((v) => v / l))
    u.uSunLight.value.set(...rig.sunLight)
    u.uSkyLight.value.set(...rig.skyLight)
    u.uEye.value.copy(s.camera.position)
    u.uBack.value.copy(s.camera.projectionMatrix).multiply(s.camera.matrixWorldInverse).invert()
    shared.uSky2.value.set(middle, REACH, 0, kind === 'veil' ? 0.7 : 0.92)
    shared.uSnow.value = w.snow ?? 0
    shared.uWet.value = w.rain ?? 0
    if (this.awayFor !== s.line) {
      this.awayFor = s.line
      const [cols, rows] = [160, 160]
      const data = new Uint8Array(cols * rows)
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const [x, z] = [(((i + 0.5) / cols) * 2 - 1) * s.hx, (((j + 0.5) / rows) * 2 - 1) * s.hz]
        let least = 1
        for (let k = 0; k < s.line.length; k += 6) least = Math.min(least, Math.hypot(s.line[k] - x, s.line[k + 1] - z))
        for (const q of s.standing) least = Math.min(least, Math.hypot(q.x - x, q.z - z) + 0.03)
        data[j * cols + i] = least * 255
      }
      this.away?.dispose()
      this.away = new DataTexture(data, cols, rows, RedFormat)
      Object.assign(this.away, { unpackAlignment: 1, minFilter: LinearFilter, magFilter: LinearFilter, needsUpdate: true })
      u.uAway.value = this.away
    }
  }

  get hasClouds() {
    return !!wish().clouds && !wish().solid
  }

  at(depth: unknown, width: number, height: number) {
    this.uniforms.uDepth.value = depth
    ;(this.uniforms.uSize.value as Vector4).set(width, height, 0, 0)
  }

  dispose() {
    this.shade.dispose()
    this.map.dispose()
    this.view.dispose()
    this.away?.dispose()
  }
}

export function weatherRig(rig: LightRig): LightRig {
  const w = wish()
  const times = (v: LightRig['sun'], k: readonly number[]) => v.map((c, i) => c * k[i]) as unknown as LightRig['sun']
  if (w.sun) return { ...rig, sun: [rig.sun[0], rig.sun[1] * 0.56, rig.sun[2]], floor: times(rig.floor, [1.04, 1.21, 1.6]), sunLight: times(rig.sunLight, [1.5, 1.2, 0.76]), skyLight: times(rig.skyLight, [0.95, 0.92, 0.95]) }
  // The floor keeps its brightness: the slide's own colour lies next to it.
  if (w.rain) return { ...rig, floor: times(rig.floor, [1.75, 1.68, 1.42]), sunLight: times(rig.sunLight, [0.3, 0.34, 0.4]), skyLight: times(rig.skyLight, [1.35, 1.4, 1.45]), softness: 0.4, saturation: rig.saturation * 0.78 }
  if (w.fog) return { ...rig, floor: times(rig.floor, [1.12, 1.12, 1.1]), sunLight: times(rig.sunLight, [0.72, 0.72, 0.76]), skyLight: times(rig.skyLight, [1.35, 1.35, 1.35]), softness: 0.16, saturation: rig.saturation * 0.88 }
  if (w.snow) return { ...rig, floor: times(rig.floor, [1.32, 1.28, 1.17]), sunLight: times(rig.sunLight, [0.62, 0.66, 0.74]), skyLight: times(rig.skyLight, [1.15, 1.2, 1.3]), softness: 0.14, saturation: rig.saturation * 0.85 }
  return rig
}
