export const GROUND_COLOURS = ['grass', 'forest', 'track', 'town', 'shore', 'water', 'fields', 'rock', 'ice']

// Flat patches of colour with soft, wavering edges, as if painted with a wide brush. One step of `q` is a dot of a 2048 picture.
export const GROUND = /* glsl */ `
const float FIELDS = 30.0;

vec3 paintGround(vec2 at, vec2 uv) {
  vec4 cover = texture(uCover, uv), ways = texture(uWays, uv);
  vec2 q = (at + 1.0) * 1024.0;
  vec2 w = q + 16.0 * (vec2(noise2(q / 60.0), noise2(q / 60.0 + vec2(40.0, 0.0))) - 0.5);
  float wood = cover.r, wet = cover.g, built = cover.b, bare = cover.a;
  float big = noise2(w / 70.0);
  float brush = noise2(vec2((q.x + q.y) / 34.0, (q.x - q.y) / 7.0));
  float slope = ways.a + 0.10 * (noise2(w / 22.0) - 0.5);

  vec3 c = mix(c_grass[0], c_grass[1], smoothstep(0.35, 0.5, big));
  c = mix(c, c_grass[2], 0.8 * smoothstep(0.6, 0.68, big));

  if (wood < 0.5 && built < 0.4 && wet < 0.3 && bare < 0.4) {
    vec2 g = w / 2048.0 * FIELDS, home = floor(g);
    float first = 9.0, second = 9.0;
    vec2 cell = vec2(0.0), centre = vec2(0.0);
    for (int m = -1; m <= 1; m++) for (int n = -1; n <= 1; n++) {
      vec2 k = home + vec2(n, m);
      vec2 o = k + 0.14 + 0.72 * vec2(hash2(k), hash2(k + 71.0));
      float l = length(o - g);
      if (l < first) { second = first; first = l; cell = k; centre = o; } else if (l < second) second = l;
    }
    if (hash2(cell + 151.0) < 0.2 + 1.1 * smoothstep(0.42, 0.62, noise2(centre / 5.0 + vec2(3.0, 9.0)))) {
      float a = hash2(cell + 233.0) * 3.14, s = sin(a), co = cos(a);
      float flat_ = smoothstep(0.26, 0.12, slope);
      vec3 crop = c_fields[int(hash2(cell + 307.0) * 4.999)];
      float edge = smoothstep(0.075, 0.1, second - first) * smoothstep(0.45, 0.3, wood) * smoothstep(0.3, 0.15, built) * smoothstep(0.35, 0.1, bare);
      c = mix(c, crop, edge * flat_);
      c *= mix(1.0, 0.93 + 0.12 * noise2(vec2((q.x * co + q.y * s) / 3.4, (q.y * co - q.x * s) / 60.0)), flat_);
    }
  }
  c = mix(c, c_town[0], 0.62 * smoothstep(0.3, 0.7, built) * smoothstep(0.3, 0.6, noise2(w / 46.0 + vec2(9.0, 0.0))));
  float stone = max(smoothstep(0.62, 0.8, slope) * smoothstep(0.7, 0.3, wood), 0.9 * smoothstep(0.35, 0.6, bare + 0.25 * (noise2(w / 26.0) - 0.5)));
  c = mix(c, mix(c_rock[0], c_rock[1], smoothstep(0.42, 0.56, noise2(vec2(w.x / 40.0, w.y / 18.0)))), stone);
  c = mix(c, c_ice[0], smoothstep(0.4, 0.6, ways.b));
  c = mix(c, c_forest[0], smoothstep(0.3, 0.55, wood));
  c *= 0.95 + 0.1 * brush;
  c = mix(c, c_water[0], smoothstep(0.25, 0.6, texture(uStreams, uv).r));
  c = mix(c, c_track[0], 0.55 * ways.r * (1.0 - step(0.4, wet)));
  c = mix(c, c_track[0], 0.95 * ways.g);
  float open = 1.0 - smoothstep(0.35, 0.65, ways.g);
  if (wet > 0.2 && wet < 0.55) {
    // A pond too small to show its water would be only a pale spot.
    float around = wet;
    for (int k = 0; k < 8; k++) around = max(around, texture(uCover, uv + vec2(cos(float(k) * 0.785), sin(float(k) * 0.785)) * 0.0055 / uHalf).g);
    c = mix(c, c_shore[0], open * smoothstep(0.27, 0.34, wet) * smoothstep(0.52, 0.62, around));
  }
  float wave = noise2(w / vec2(90.0, 50.0)), deep = open * smoothstep(0.47, 0.52, wet);
  vec3 water = mix(mix(c_water[0], c_water[1], smoothstep(0.5, 0.54, wave)), c_water[2], 0.7 * smoothstep(0.68, 0.72, wave));
  return mix(c, water, deep);
}
`

export const WALL = /* glsl */ `
vec3 paintWall(vec3 p, float depth) {
  float y = depth + 0.012 * (fbm3(p * vec3(5.0, 0.0, 5.0), 3) - 0.5);
  vec3 soil = mix(vec3(0.30, 0.17, 0.095), vec3(0.20, 0.105, 0.06), smoothstep(-0.2, 0.2, sin(y * 52.0)));
  return mix(vec3(0.12, 0.15, 0.05), soil, smoothstep(0.010, 0.014, y)) * (0.88 + 0.24 * fbm3(p * vec3(90.0, 150.0, 90.0), 3));
}
`
