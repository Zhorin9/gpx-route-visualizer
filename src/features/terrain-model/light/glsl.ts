import { CLOUD_SHADE } from './cloudShade'

export const NOISE = /* glsl */ `
float hash2(vec2 p) {
  uvec2 k = uvec2(ivec2(floor(p)));
  uint h = k.x * 374761393u + k.y * 668265263u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h = (h ^ (h >> 16)) * 2246822519u;
  return float((h ^ (h >> 15)) >> 8) / 16777216.0;
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
float hash3(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm3(vec3 p, int octaves) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < octaves; i++) { s += a * noise3(p); p = p * 2.03 + vec3(7.1, 3.7, 5.3); a *= 0.5; }
  return s;
}
`

// From light to what the screen shows.
export const FINISH = /* glsl */ `
uniform float uContrast, uSaturation, uExposure;
vec3 finish(vec3 c) {
  c = pow(1.0 - exp(-c * uExposure), vec3(1.0 / 2.2));
  c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
  c = clamp(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, uSaturation), 0.0, 1.0);
  return c + (hash3(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 160.0;
}
`

// The block's shadow with no floor to fall on: a see-through colour from the part of the light that still gets there.
// It fades out before the picture's edge would cut it.
export const SHADE = /* glsl */ `
uniform vec3 uShade;
// In dots: left, bottom, right, top.
uniform vec4 uFade;
float bright(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec4 shade(float reached) {
  vec2 size = uFade.zw - uFade.xy;
  vec2 edge = min(gl_FragCoord.xy - uFade.xy, uFade.zw - gl_FragCoord.xy) / min(size.x, size.y);
  float a = (1.0 - pow(clamp(reached, 0.0, 1.0), 1.0 / 2.2)) * smoothstep(0.0, 0.14, min(edge.x, edge.y));
  // Without the grain its palest part would show steps.
  a = clamp(a - 0.006 + (hash3(vec3(gl_FragCoord.xy, 2.0)) - 0.5) / 100.0, 0.0, 1.0);
  return vec4(uShade * a, a);
}
`

export const VERTEX = /* glsl */ `
varying vec3 vPlace;
varying vec3 vNormal;
varying vec4 vPaint;
uniform float uRaise, uBase;
#ifdef USE_INSTANCING
attribute vec3 paint;
attribute vec3 first;
attribute vec3 second;
attribute float seed;
attribute float shown;
uniform vec3 uTrunk, uGlass, uDarkGlass, uExtra[EXTRA], uToLamp;
uniform float uWindows;
#else
attribute float low;
#endif
void main() {
  vec3 p = position, n = normal;
  vPaint = vec4(0.0);
#ifdef USE_INSTANCING
  bool lit = uWindows > 0.0 && paint.z > 0.0 && fract(sin(seed * 91.7 + paint.z * 12.99) * 4375.85) < 0.6;
  vec3 c = paint.x < 0.5 ? first : paint.x < 1.5 ? second : paint.x < 2.5 ? uTrunk : paint.x < 3.5 ? (lit ? uGlass : uDarkGlass) : uExtra[int(paint.x + 0.5) - 4];
  vPaint = vec4(min(c * paint.y, 1.0), lit ? uWindows : paint.z < 0.0 ? 0.42 : 0.0);
  mat3 m = mat3(instanceMatrix);
  n = m * (n / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2])));
  if (paint.z < 0.0 && dot(n, uToLamp) < 0.0) n = -n;
  p = (instanceMatrix * vec4(p * shown, 1.0)).xyz;
  p.y += instanceMatrix[3].y * (uRaise - 1.0);
#else
  float top = p.y * uRaise;
  p.y = mix(top, uBase, low);
  n.xz *= uRaise;
  vPaint.r = low * (top - uBase);
#endif
  vPlace = p;
  vNormal = n;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`

export const SHADOW_FRAGMENT = /* glsl */ `
void main() { gl_FragColor = vec4(1.0); }
`

// QUICK is one picture with the sun's hard shadows and an even sky; without it, the light of one lamp out of many.
export const lit = (surface: string) => /* glsl */ `
varying vec3 vPlace;
varying vec3 vNormal;
varying vec4 vPaint;
uniform sampler2DShadow uShadow;
uniform mat4 uLamp;
uniform vec3 uToLamp, uLampLight, uSky;
${NOISE}
${FINISH}
${SHADE}
uniform float uSnow, uWet;
${surface}
${CLOUD_SHADE}
float lampOpen(vec3 p, vec3 n) {
  vec3 s = (uLamp * vec4(p + n * 0.0035, 1.0)).xyz * 0.5 + 0.5;
  if (any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0)))) return 1.0;
#ifdef QUICK
  vec2 d = vec2(0.0008, -0.0008);
  float z = s.z - 0.0012;
  return (texture(uShadow, vec3(s.xy + d.xx, z)) + texture(uShadow, vec3(s.xy + d.xy, z)) + texture(uShadow, vec3(s.xy + d.yx, z)) + texture(uShadow, vec3(s.xy + d.yy, z))) / 4.0;
#else
  return texture(uShadow, vec3(s.xy, s.z - 0.0009));
#endif
}
float open(vec3 p, vec3 n) { return lampOpen(p, n) * throughClouds(p); }
void main() {
  vec3 n = normalize(vNormal), glow = vec3(0.0);
  vec3 c = surface(n, glow);
  float facing = max(dot(n, uToLamp), 0.0);
  vec3 light = c * uLampLight * facing * (facing > 0.0 ? open(vPlace, normalize(vNormal)) : 0.0) + glow;
#ifdef SHADE
  float full = bright(uLampLight) * facing;
  float reached = full * open(vPlace, normalize(vNormal));
#ifdef QUICK
  float sky = bright(uSky) * (0.5 + 0.38 * n.y);
  gl_FragColor = shade((reached + sky) / (full + sky));
#else
  gl_FragColor = vec4(reached, full, 0.0, 1.0);
#endif
#elif defined(QUICK)
  gl_FragColor = vec4(finish(light + c * uSky * (0.5 + 0.38 * n.y)), 1.0);
#else
  gl_FragColor = vec4(light, 1.0);
#endif
}
`

export const GROUND_SURFACE = /* glsl */ `
uniform sampler2D uGround;
uniform vec2 uHalf;
vec3 surface(inout vec3 n, inout vec3 glow) {
  vec4 g = texture(uGround, vPlace.xz / uHalf / 2.0 + 0.5);
  vec3 c = pow(g.rgb, vec3(2.2)) * (1.0 - 0.42 * uWet);
  // Open water stays free; woods keep some of their dark.
  float bare = 1.0 - g.a, patchy = noise2(vPlace.xz * 60.0 + 90.0) * 0.6 + noise2(vPlace.xz * 210.0 + 40.0) * 0.4;
  float lies = uSnow * bare * smoothstep(0.35, 0.8, n.y) * smoothstep(0.08, 0.4, patchy + 0.12);
  return mix(c, vec3(0.80, 0.84, 0.90) * mix(1.0, 0.5 + 1.8 * dot(c, vec3(0.33)), 0.5), 0.92 * lies * (1.0 - 0.5 * smoothstep(0.16, 0.03, dot(c, vec3(0.33))) * noise2(vPlace.xz * 300.0)));
}
`

export const WALL_SURFACE = /* glsl */ `
uniform float uWall;
vec3 surface(inout vec3 n, inout vec3 glow) { return paintWall(vPlace, vPaint.r) * uWall; }
`

export const FLOOR_SURFACE = /* glsl */ `
uniform vec3 uFloor;
vec3 surface(inout vec3 n, inout vec3 glow) { return uFloor * mix(1.0, 0.62, smoothstep(0.8, 4.2, length(vPlace.xz))); }
`

export const PROP_SURFACE = /* glsl */ `
vec3 surface(inout vec3 n, inout vec3 glow) {
  vec3 c = pow(vPaint.rgb, vec3(2.2)) * (0.93 + 0.07 * fbm3(vPlace * vec3(210.0, 330.0, 210.0), 3) + 0.08 * fbm3(vPlace * 22.0, 3));
  glow = c * (vPaint.a > 0.0 ? vPaint.a : 0.13 * (1.0 - 0.5 * n.y));
  c = mix(c, vec3(0.80, 0.84, 0.90), uSnow * 0.92 * smoothstep(0.25, 0.6, n.y));
  n = normalize(n + 0.035 * vec3(noise3(vPlace * 340.0) - 0.5, noise3(vPlace * 340.0 + 7.0) - 0.5, noise3(vPlace * 340.0 + 19.0) - 0.5));
  return c;
}
`
