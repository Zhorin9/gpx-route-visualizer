// How much of a lamp's light comes through; one look at a map drawn once for the whole picture.
export const CLOUD_SHADE = /* glsl */ `
uniform sampler2D uCloudShade;
uniform vec4 uSky2; // height of the clouds, reach of the map, on for this lamp, depth of the shade
float throughClouds(vec3 p) {
  if (uSky2.z < 0.5) return 1.0;
  vec2 at = p.xz + uToLamp.xz / max(uToLamp.y, 0.05) * (uSky2.x - p.y);
  vec2 uv = at / uSky2.y / 2.0 + 0.5;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 1.0;
  return mix(1.0, texture(uCloudShade, uv).r, uSky2.w);
}
`
