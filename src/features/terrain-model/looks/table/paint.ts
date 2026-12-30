import { GROUND as LAND, GROUND_COLOURS as LAND_COLOURS } from '../kraina/paint'

export const GROUND_COLOURS = [...LAND_COLOURS, 'paper', 'sea', 'sand', 'soil', 'ink']

// An old printed map; within the belt, the land itself. `uFields`: see `Belt`, `uPhoto` the ink on white.
export const GROUND = /* glsl */ `
${LAND.replace('vec3 paintGround(', 'vec3 paintLand(')}
float fbm2(vec2 p, int octaves) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < octaves; i++) { s += a * noise2(p); p = p * 2.03 + vec2(7.1, 3.7); a *= 0.5; }
  return s;
}
vec3 paintPaper(vec2 at, vec2 uv, vec4 f) {
  vec2 q = (at + 1.0) * 2800.0, side = uHalf - abs(at);
  float dot_ = 2.0 * uHalf.x / uSize.x;
  vec3 c = c_paper[0] * (1.0 + vec3(0.14, 0.17, 0.27) * (fbm2(q / 620.0, 4) - 0.45));
  float old = 0.55 * smoothstep(0.16, 0.0, min(side.x, side.y) + 0.07 * (fbm2(q / 180.0, 3) - 0.45)) + 0.35 * smoothstep(0.52, 0.72, fbm2(q / 330.0 + vec2(50.0, 9.0), 4));
  c *= 1.0 - old * vec3(0.15, 0.21, 0.30);
  float wobble = 0.004 * (fbm2(q / 40.0, 3) - 0.45), sea = f.r + wobble, shore = min(sea, f.g + wobble);
  if (shore < 0.0) {
    // Washed on with a brush: deep around the land, thin further off.
    float near = smoothstep(-0.47, 0.05, f.b - 0.2 * (fbm2(q / 300.0 + vec2(9.0, 0.0), 3) - 0.45));
    float wash = 0.72 + 0.5 * (fbm2(q / 210.0 + vec2(3.0, 7.0), 4) - 0.45) + 0.12 * smoothstep(-0.012, 0.0, shore);
    vec3 water = mix(c_sea[0], c_sea[1], near);
    water = mix(water, c_sea[2], 0.8 * near * smoothstep(-0.11, -0.004, shore));
    c = mix(c, water, clamp((0.46 + 0.5 * near) * wash + 0.06, 0.0, 0.96));
    vec4 lines = smoothstep(vec4(1.3 * dot_ + 0.0005), vec4(0.0002), abs(-shore - vec4(0.008, 0.018, 0.031, 0.047))) * vec4(0.36, 0.26, 0.18, 0.12);
    c *= 1.0 - vec3(0.45, 0.32, 0.24) * dot(lines, vec4(1.0)) * (1.0 - 0.6 * near);
  } else {
    vec2 e = 1.5 * dot_ / uHalf / 2.0;
    float right = texture(uFields, uv + vec2(e.x, 0.0)).a, down = texture(uFields, uv + vec2(0.0, e.y)).a;
    float steep = length(vec2(right, down) - f.a) / 1.5 + 0.00001;
    float thin = smoothstep(1.4, 0.4, abs(fract(f.a + 0.5) - 0.5) / steep), thick = smoothstep(2.2, 0.8, abs(fract(f.a / 5.0 + 0.5) - 0.5) * 5.0 / steep);
    c *= 1.0 - vec3(0.42, 0.52, 0.62) * (0.24 * thin + 0.2 * thick) * smoothstep(0.0, 0.002, steep);
    c *= 1.0 - 0.04 * clamp((right + down - 2.0 * f.a) * 26.0, -1.0, 1.0);
  }
  c = mix(c, c_ink[0], 0.75 * smoothstep(0.0013, 0.0004, abs(shore)));
  // Folded once each way.
  vec2 fold = abs(at);
  c *= 1.0 + 0.08 * max(smoothstep(0.0026, 0.0, fold.x), smoothstep(0.0026, 0.0, fold.y)) - 0.025 * smoothstep(0.03, 0.0, min(fold.x, fold.y));
  c *= 1.0 + 0.055 * (fbm2(q / 9.0, 3) - 0.45) + 0.03 * (noise2(q / vec2(2.2, 1.4)) - 0.5);
  return c * mix(vec3(1.0), texture(uPhoto, uv).rgb, 0.96);
}
vec3 paintGround(vec2 at, vec2 uv) {
  vec4 f = texture(uFields, uv);
  vec3 paper = paintPaper(at, uv, f);
  float m = smoothstep(-0.009, 0.009, f.b), dry = smoothstep(-0.002, 0.002, f.r);
  vec2 q = (at + 1.0) * 1024.0;
  float rough = noise2(q / 5.0) * 0.6 + noise2(q / 2.0) * 0.4;
  vec3 c = paintLand(at, uv) * (0.9 + 0.22 * noise2(q / 3.0));
  c = mix(mix(c_soil[0], c_soil[1], rough), c, smoothstep(0.62, 0.86, m + 0.2 * (rough - 0.5)));
  c = mix(c, c_sand[0], smoothstep(0.007, 0.002, f.r) * smoothstep(0.5, 0.8, m));
  paper *= 1.0 - 0.22 * smoothstep(0.02, 0.3, m) * dry;
  return mix(paper, c, smoothstep(0.30, 0.42, m + 0.16 * (rough - 0.5)) * dry);
}
`

// The painted ground is seen from above; on the steep it would run in streaks, so there is soil and higher up rock.
export const LAND_SURFACE = /* glsl */ `
uniform sampler2D uGround;
uniform vec2 uHalf;
vec3 surface(inout vec3 n, inout vec3 glow) {
  vec3 top = pow(texture(uGround, vPlace.xz / uHalf / 2.0 + 0.5).rgb, vec3(2.2));
  float steep = smoothstep(0.62, 0.42, n.y) * smoothstep(0.0008, 0.003, vPlace.y);
  if (steep <= 0.0) return top;
  float y = vPlace.y + 0.006 * (fbm3(vPlace * vec3(9.0, 0.0, 9.0), 3) - 0.5), fine = fbm3(vPlace * vec3(120.0, 160.0, 120.0), 3), lumps = fbm3(vPlace * vec3(38.0, 60.0, 38.0), 3);
  float cracks = fbm3(vPlace * vec3(60.0, 22.0, 60.0), 4), up = smoothstep(0.03, 0.05, vPlace.y + 0.02 * (lumps - 0.45));
  vec3 soil = mix(vec3(0.25, 0.145, 0.08), vec3(0.36, 0.235, 0.135), smoothstep(-0.3, 0.3, sin(y * 420.0) + lumps - 0.45)) * (0.55 + 0.9 * fine);
  vec3 rock = mix(vec3(0.17, 0.155, 0.13), vec3(0.42, 0.39, 0.34), smoothstep(0.3, 0.65, cracks)) * (0.7 + 0.6 * fine);
  steep *= mix(1.0, mix(0.95, 0.6, smoothstep(0.15, 0.4, n.y)), up);
  n = normalize(n + steep * 0.7 * (vec3(noise3(vPlace * 70.0), noise3(vPlace * 70.0 + 9.0), noise3(vPlace * 70.0 + 17.0)) - 0.5));
  return mix(top, mix(soil, rock, up), steep);
}
`

// Boards of dark wood. `uFloor` tints them.
export const TABLE_SURFACE = /* glsl */ `
uniform vec3 uFloor;
vec3 surface(inout vec3 n, inout vec3 glow) {
  vec2 p = mat2(0.913, -0.408, 0.408, 0.913) * vPlace.xz;
  float wide = 0.5, row = floor(p.y / wide), v = fract(p.y / wide);
  vec2 q = p + vec2(hash2(vec2(row + 40.0, 3.0)) * 17.0, row * 5.0);
  float rings = 0.5 + 0.5 * sin(q.y * 24.0 + 15.0 * fbm3(vec3(q.x * 0.7, q.y * 3.0, row), 4));
  float grain = fbm3(vec3(q.x * 6.0, q.y * 170.0, 2.0), 4), pores = smoothstep(0.62, 0.78, fbm3(vec3(q.x * 16.0, q.y * 420.0, 6.0), 3));
  vec3 c = mix(vec3(0.115, 0.062, 0.036), vec3(0.25, 0.145, 0.082), 0.4 * rings + 0.75 * grain - 0.08);
  c *= (0.78 + 0.42 * hash2(vec2(row + 11.0, 8.0))) * (1.0 - 0.4 * pores) * (1.0 - 0.8 * smoothstep(0.012, 0.0, min(v, 1.0 - v)));
  return c * uFloor;
}
`

export const WALL = /* glsl */ `
vec3 paintWall(vec3 p, float depth) { return vec3(0.55, 0.42, 0.26) * (0.85 + 0.3 * noise3(p * 160.0)); }
`
