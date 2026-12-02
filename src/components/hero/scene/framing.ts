/**
 * Camera framing for the wash cycle.
 *
 * Every shot is composed in a REFERENCE frame that matches a poster image: 1920x1080 ("wide")
 * or 1080x1920 ("tall"). The live canvas then shows exactly the part of that frame the CSS
 * `object-fit: cover` + `object-position` crop shows for the poster, so the poster -> canvas
 * hand-off has no jump at any viewport size.
 *
 * Shots are keyed on p. Each key places the car's projected silhouette at an anchor point and
 * size in the reference frame (auto-fitted per frame), and the camera orbits the car
 * (azimuth from the nose toward the car's left, +X).
 */
import * as THREE from 'three';

export type Orient = 'wide' | 'tall';

interface Key {
  p: number;
  /** degrees from the nose (+Z) toward the car's left (+X) */
  az: number;
  /** degrees above the horizon */
  el: number;
  /** car width as a fraction of the reference frame width */
  fill: number;
  /** car centre in the reference frame, 0..1 from the top-left */
  ax: number;
  ay: number;
}

export const REF: Record<Orient, { w: number; h: number; fov: number; maxH: number; keys: Key[] }> = {
  wide: {
    w: 1920, h: 1080, fov: 28, maxH: 0.34,
    keys: [
      { p: 0.0, az: 62, el: 6, fill: 0.42, ax: 0.645, ay: 0.5 },
      { p: 0.2, az: 54, el: 9, fill: 0.43, ax: 0.645, ay: 0.5 },
      { p: 0.42, az: 34, el: 15, fill: 0.44, ax: 0.64, ay: 0.5 },
      { p: 0.58, az: 70, el: 22, fill: 0.41, ax: 0.65, ay: 0.49 },
      { p: 0.74, az: 58, el: 12, fill: 0.44, ax: 0.645, ay: 0.5 },
      { p: 1.0, az: 40, el: 8, fill: 0.45, ax: 0.645, ay: 0.5 },
    ],
  },
  tall: {
    w: 1080, h: 1920, fov: 30, maxH: 0.2,
    keys: [
      { p: 0.0, az: 40, el: 9, fill: 0.74, ax: 0.5, ay: 0.49 },
      { p: 0.2, az: 36, el: 11, fill: 0.75, ax: 0.5, ay: 0.49 },
      { p: 0.42, az: 24, el: 17, fill: 0.76, ax: 0.5, ay: 0.49 },
      { p: 0.58, az: 52, el: 22, fill: 0.76, ax: 0.5, ay: 0.49 },
      { p: 0.74, az: 40, el: 13, fill: 0.76, ax: 0.5, ay: 0.49 },
      { p: 1.0, az: 30, el: 9, fill: 0.78, ax: 0.5, ay: 0.49 },
    ],
  },
};

/** Silhouette hull of the car: lower body box + cabin box (world metres, notes §4). */
const HULL: THREE.Vector3[] = [];
for (const x of [-1.17, 1.17]) for (const y of [0.0, 0.72]) for (const z of [-1.94, 2.42]) HULL.push(new THREE.Vector3(x, y, z));
for (const x of [-0.86, 0.86]) for (const y of [1.14]) for (const z of [-1.45, 1.25]) HULL.push(new THREE.Vector3(x, y, z));
const TARGET = new THREE.Vector3(0, 0.5, 0.24);

/** Catmull-Rom through the keys (non-uniform spacing), clamped at the ends. */
function curve(keys: Key[], p: number, f: (k: Key) => number): number {
  const n = keys.length;
  if (p <= keys[0].p) return f(keys[0]);
  if (p >= keys[n - 1].p) return f(keys[n - 1]);
  let i = 0;
  while (i < n - 2 && p > keys[i + 1].p) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const t = (p - k1.p) / (k2.p - k1.p);
  const v1 = f(k1), v2 = f(k2);
  const m1 = k2.p - k0.p > 0 ? ((v2 - f(k0)) / (k2.p - k0.p)) * (k2.p - k1.p) : 0;
  const m2 = k3.p - k1.p > 0 ? ((f(k3) - v1) / (k3.p - k1.p)) * (k2.p - k1.p) : 0;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * v1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * v2 + (t3 - t2) * m2;
}

export interface Viewport {
  w: number;
  h: number;
  orient: Orient;
  /** CSS object-position of the poster as fractions */
  posX: number;
  posY: number;
}

const _v = new THREE.Vector4();
const _m = new THREE.Matrix4();
const _dir = new THREE.Vector3();

/** Visible rectangle of the reference frame under object-fit: cover, in 0..1 reference units. */
export function coverRect(vp: Viewport) {
  const ref = REF[vp.orient];
  const scale = Math.max(vp.w / ref.w, vp.h / ref.h);
  const dw = ref.w * scale, dh = ref.h * scale;
  const u0 = -((vp.w - dw) * vp.posX) / dw;
  const v0 = -((vp.h - dh) * vp.posY) / dh;
  return { u0, u1: u0 + vp.w / dw, v0, v1: v0 + vp.h / dh };
}

/**
 * Place `cam` for progress p in viewport vp. Parallax (degrees) is added after fitting.
 * Returns nothing; sets position, quaternion and a custom projection matrix.
 */
export function frame(cam: THREE.PerspectiveCamera, vp: Viewport, p: number, parallax: { x: number; y: number }): void {
  const ref = REF[vp.orient];
  const keys = ref.keys;
  const az = THREE.MathUtils.degToRad(curve(keys, p, (k) => k.az) + parallax.x);
  const el = THREE.MathUtils.degToRad(curve(keys, p, (k) => k.el) + parallax.y);
  let fill = curve(keys, p, (k) => k.fill);
  let ax = curve(keys, p, (k) => k.ax);
  const ay = curve(keys, p, (k) => k.ay);

  // Unusual aspects (e.g. a square desktop window) crop the reference frame hard:
  // keep the whole car inside what is actually visible.
  const r = coverRect(vp);
  const visW = r.u1 - r.u0;
  const margin = 0.04 * visW;
  fill = Math.min(fill, visW - 2 * margin);
  ax = Math.min(Math.max(ax, r.u0 + margin + fill / 2), r.u1 - margin - fill / 2);

  cam.fov = ref.fov;
  cam.aspect = ref.w / ref.h;
  cam.near = 0.1;
  cam.far = 80;
  cam.updateProjectionMatrix();
  _dir.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

  // Fit: iterate distance so the hull's projected width = fill (and height <= maxH).
  let dist = 9;
  let cx = 0, cy = 0;
  for (let it = 0; it < 4; it++) {
    cam.position.copy(TARGET).addScaledVector(_dir, dist);
    cam.lookAt(TARGET);
    cam.updateMatrixWorld(true);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const h of HULL) {
      _v.set(h.x, h.y, h.z, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
      const x = _v.x / _v.w, y = _v.y / _v.w;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    const wFrac = (maxX - minX) / 2, hFrac = (maxY - minY) / 2;
    const k = Math.max(wFrac / fill, hFrac / ref.maxH);
    dist *= k;
    cx = (minX + maxX) / 2;
    cy = (minY + maxY) / 2;
  }

  // Lens shift: move the silhouette centre to the anchor (NDC), then crop to the visible rect.
  const shx = ax * 2 - 1 - cx;
  const shy = 1 - ay * 2 - cy;
  const sx = r.u1 - r.u0, sy = r.v1 - r.v0;
  const ccx = r.u0 + r.u1 - 1; // visible centre in reference NDC
  const ccy = 1 - (r.v0 + r.v1);
  _m.set(
    1 / sx, 0, 0, (shx - ccx) / sx,
    0, 1 / sy, 0, (shy - ccy) / sy,
    0, 0, 1, 0,
    0, 0, 0, 1,
  );
  // Acts on clip space: x' = (x + (shift - centre) * w) / scale, so it composes after the projection.
  const P = cam.projectionMatrix.premultiply(_m);
  cam.projectionMatrixInverse.copy(P).invert();
}
