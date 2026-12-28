export const GROUND_COLOURS = ['water', 'track', 'tint']

// The satellite photo, made to look as the eye remembers the land: warmer lights, calmer greens, all places alike in brightness.
export const GROUND = /* glsl */ `
const vec3 GREY = vec3(0.3, 0.59, 0.11);
vec3 paintGround(vec2 at, vec2 uv) {
  vec4 cover = texture(uCover, uv), ways = texture(uWays, uv);
  vec3 c = texture(uPhoto, uv).rgb;
  c *= min(3.2, pow(max(dot(c, GREY), 0.012), uTone - 1.0));
  // Shade in a photo is blue; lifted, it would turn the rocks blue.
  c.b = mix(min(c.b, max(c.r, c.g) * 0.9 + 0.012), c.b, smoothstep(0.3, 0.55, dot(c, GREY)));
  c = mix(vec3(dot(c, GREY)), c, 1.12 * (0.72 + 0.28 * uTone));
  c = pow(max(c, 0.0), vec3(0.95, 0.97, 1.03)) * 1.12;
  float leafy = max(0.0, c.g - max(c.r, c.b * 1.08));
  c = max(c + leafy * vec3(0.34, -0.30, -0.10), 0.0);
  // What is vivid already, as ripe fields are, is calmed the most, and pale ground keeps its detail.
  float most = max(c.r, max(c.g, c.b)), least = min(c.r, min(c.g, c.b)), light = dot(c, GREY);
  c = mix(c, vec3(light), 0.5 * smoothstep(0.3, 0.75, (most - least) / max(most, 0.01)) * smoothstep(0.2, 0.5, light));
  c *= 1.0 - 0.2 * smoothstep(0.45, 0.95, light);
  float wood = smoothstep(0.35, 0.65, cover.r);
  c = mix(c, dot(c, GREY) * vec3(1.0, 1.1, 0.66), 0.4 * wood);
  // The photo ends where the eye goes on: a little grain, more of it on the treetops.
  vec2 q = (at + 1.0) * 1024.0;
  c *= 1.0 + 0.10 * (noise2(q / 1.6) - 0.5) + wood * 0.22 * (noise2(q / 3.2) - 0.5);
  c = mix(c, mix(c_water[0], c_water[1], noise2(q / vec2(150.0, 90.0))), 0.86 * smoothstep(0.42, 0.56, cover.g));
  c = mix(c, c_track[0], 0.28 * ways.g);
  return clamp(c * c_tint[0], 0.0, 1.0);
}
`

// A thin soil over layers of rock.
export const WALL = /* glsl */ `
vec3 paintWall(vec3 p, float depth) {
  float y = depth + 0.05 * (fbm3(p * vec3(2.2, 0.0, 2.2), 3) - 0.5);
  float bands = fbm3(vec3(3.0, y * 34.0, 5.0), 4), grain = fbm3(p * vec3(26.0, 150.0, 26.0), 4), fine = fbm3(p * vec3(150.0, 240.0, 150.0), 3);
  vec3 rock = mix(vec3(0.07, 0.063, 0.056), vec3(0.2, 0.178, 0.156), smoothstep(0.3, 0.7, 0.62 * bands + 0.38 * grain)) * (0.72 + 0.56 * fine);
  vec3 soil = vec3(0.105, 0.066, 0.038) * (0.75 + 0.5 * fine);
  return mix(soil, rock, smoothstep(0.012, 0.022, depth + 0.012 * (grain - 0.5)));
}
`
