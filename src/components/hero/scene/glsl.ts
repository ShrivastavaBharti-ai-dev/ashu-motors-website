/**
 * Shared GLSL for the wash cycle. Everything is computed in WORLD space:
 * car.glb positions are meshopt-quantized, so object-space values are not metres
 * (docs/3d-asset-notes.md §4). The car's merged geometry is baked to world space.
 *
 * Car facts used here (notes §4): nose at z = +2.4172, length 4.3575 m, roof ~1.15 m.
 */

export const CAR = {
  zFront: 2.4172,
  length: 4.3575,
  height: 1.15,
} as const;

/** Rinse front position in world z for a sweep value. Must match ashuClean() below. */
export const rinseFrontZ = (sweep: number): number => CAR.zFront - (sweep * 1.3 - 0.15) * CAR.length;

/** Value noise + fbm + the rinse mask. Needs `uniform float uSweep;` declared by the caller. */
export const NOISE = /* glsl */ `
float ashuHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float ashuNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(ashuHash(i), ashuHash(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(ashuHash(i + vec3(0.0, 1.0, 0.0)), ashuHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(ashuHash(i + vec3(0.0, 0.0, 1.0)), ashuHash(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(ashuHash(i + vec3(0.0, 1.0, 1.0)), ashuHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}
float ashuFbm(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * ashuNoise(p);
    p = p * 2.07 + vec3(17.1, 3.7, 9.3);
    a *= 0.5;
  }
  return s / 0.9375;
}
`;

export const CLEAN = /* glsl */ `
// 1 where a rinse sweep at position "sweep" has passed (front -> back), with a wavy, slightly leading top edge.
float ashuCleanAt(vec3 wp, float sweep) {
  float s = (${CAR.zFront.toFixed(4)} - wp.z) / ${CAR.length.toFixed(4)};
  float wob = (ashuNoise(wp * vec3(1.6, 2.4, 1.6)) - 0.5) * 0.09 + (wp.y - 0.6) * 0.05;
  float edge = sweep * 1.3 - 0.15 + wob;
  return 1.0 - smoothstep(edge - 0.03, edge + 0.03, s);
}
float ashuClean(vec3 wp) { return ashuCleanAt(wp, uSweep); }
`;

/** Road dust amount for a world position and world normal (0 clean .. 1 caked). */
export const DUST = /* glsl */ `
float ashuDust(vec3 wp, vec3 nw) {
  float h = clamp(wp.y / ${CAR.height.toFixed(2)}, 0.0, 1.0);
  float low = 1.0 - smoothstep(0.06, 0.55, h);
  float up = smoothstep(0.35, 0.95, nw.y);
  float n = ashuFbm(wp * 1.3);
  float d = 0.4 + 0.55 * low + 0.3 * up;
  d *= smoothstep(0.3, 0.7, n + 0.3 * low + 0.12 * up);
  // Dried rain runs on the vertical panels.
  float runs = ashuNoise(vec3((wp.x + wp.z) * 11.0, wp.y * 0.7, (wp.x - wp.z) * 2.0));
  d *= mix(1.0, 0.7 + 0.5 * runs, 1.0 - up);
  return clamp(d, 0.0, 1.0);
}
`;
