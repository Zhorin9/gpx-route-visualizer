import { SHEETS } from './fold'

export const GROUND_COLOURS = [...SHEETS, 'crease', 'track', 'stream']

export const GROUND = /* glsl */ `
vec3 paintGround(vec2 at, vec2 uv) {
  int kind = int(vSheet.x + 0.5);
  float pick = vSheet.y * 3.999;
  vec3 c = kind == 0 ? c_meadow[int(pick)] : kind == 1 ? c_forest[int(pick)] : kind == 2 ? c_water[int(pick)] : kind == 3 ? c_town[int(pick)] : kind == 4 ? c_rock[int(pick)] : c_ice[int(pick)];
  c *= 0.975 + 0.05 * vSheet.z;
  if (kind != 2) {
    c = mix(c, c_track[0], 0.75 * smoothstep(0.35, 0.5, texture(uWays, uv).r));
    c = mix(c, c_stream[0], smoothstep(0.3, 0.45, texture(uStreams, uv).r));
  }
  float edge = min(vEdge.x, min(vEdge.y, vEdge.z));
  c = mix(c, c_crease[0], 0.42 * (1.0 - smoothstep(0.0007, 0.0019, edge)));
  return c * (0.985 + 0.03 * noise2(at * 900.0));
}
`

// Where one sheet ends; the walls are built to match.
export const LEDGES = { out: 0.007, ends: [0.3, 0.64, 1] }

export const WALL = /* glsl */ `
uniform float uBase;
vec3 paintWall(vec3 p, float depth) {
  float down = depth / -uBase;
  vec3 c = down < ${LEDGES.ends[0]} - 0.0005 ? vec3(0.88, 0.85, 0.76) : down < ${LEDGES.ends[1]} - 0.0005 ? vec3(0.74, 0.65, 0.46) : vec3(0.86, 0.83, 0.75);
  return c * (0.97 + 0.05 * fbm3(p * vec3(60.0, 90.0, 60.0), 3));
}
`
