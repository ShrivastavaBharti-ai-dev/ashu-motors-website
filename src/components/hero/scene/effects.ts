/**
 * Wash-cycle effects around the car: snow foam shell, soap bubbles, rinse gantry with water
 * spray and mist, the wet floor with its contact shadow, and Shine sparkles.
 * Each is one draw call; anything idle is hidden so it costs nothing.
 */
import * as THREE from 'three';
import { NOISE, CLEAN, CAR, rinseFrontZ } from './glsl';
import type { WashUniforms } from './car';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ foam shell */

export function createFoam(skin: THREE.BufferGeometry, U: WashUniforms): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ name: 'ashu-foam', color: 0xffffff, roughness: 0.62, metalness: 0 });
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = -2;
  mat.polygonOffsetUnits = -2;
  mat.side = THREE.DoubleSide;
  mat.customProgramCacheKey = () => 'ashu-foam';
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uFoam: U.uFoam, uSweep: U.uSweep, uFoamGlow: U.uFoamGlow });
    const pars = `
uniform float uFoam;
uniform float uSweep;
varying vec3 vFoamWP;
${NOISE}${CLEAN}
// > 0 where foam sits. Snow foam lands on the roof first and slides down the panels;
// the rinse front washes it off, the lower panels last.
float foamCover(vec3 wp, float lump) {
  float h = clamp(wp.y / ${CAR.height.toFixed(2)}, 0.0, 1.0);
  // Behind the rinse front the foam slides off: the lower panels and drip runs clear a little later.
  float runs = ashuNoise(vec3((wp.x + wp.z) * 9.0, wp.y * 1.2, 0.0));
  float rinsed = ashuCleanAt(wp, uSweep - 0.06 * (1.0 - h) - 0.05 * runs);
  return uFoam * 1.35 - 0.08 - (1.0 - h) * 0.55 - lump * 0.45 - rinsed * 1.6;
}`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${pars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFoamWP = (modelMatrix * vec4(position, 1.0)).xyz;
float lump = ashuFbm(vFoamWP * 2.6);
float thick = smoothstep(0.0, 0.4, foamCover(vFoamWP, lump));
transformed += normalize(objectNormal) * (0.006 + 0.06 * thick * (0.5 + 0.5 * ashuNoise(vFoamWP * 7.0)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${pars}
uniform float uFoamGlow;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float fCover = foamCover(vFoamWP, ashuFbm(vFoamWP * 2.6)) + (ashuNoise(vFoamWP * 16.0) - 0.5) * 0.12;
if (fCover < 0.0) discard;
float fEdge = smoothstep(0.0, 0.1, fCover);
diffuseColor.rgb *= mix(0.82, 1.0, fEdge);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // Soft billows: tilt the normal with a smooth 3D noise field (no screen derivatives,
  // which turn pixel-scale noise into 2x2 blocks).
  vec3 q = vFoamWP * 9.0;
  vec3 jit = vec3(ashuNoise(q), ashuNoise(q + 31.7), ashuNoise(q + 57.3)) - 0.5;
  normal = normalize(normal + mat3(viewMatrix) * jit * 0.9);
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // Soap-film sheen at grazing angles.
  float fr = pow(1.0 - saturate(dot(nonPerturbedNormal, normalize(vViewPosition))), 4.0);
  vec3 film = 0.5 + 0.5 * cos(6.2832 * (fr * 1.6 + vFoamWP.y * 0.9 + vec3(0.0, 0.33, 0.67)));
  totalEmissiveRadiance += diffuseColor.rgb * uFoamGlow * fEdge + film * fr * 0.12;
}`);
  };
  const mesh = new THREE.Mesh(skin, mat);
  mesh.name = 'foam';
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/* ------------------------------------------------------------------ soap bubbles */

/** Soap-film bubbles: Shivang's fresnel shader from the old site (legacy-index.html). */
export class Bubbles {
  mesh: THREE.InstancedMesh;
  private mat: THREE.ShaderMaterial;
  private seeds: { x: number; z: number; y0: number; r: number; v: number; ph: number; born: number; drift: number }[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  private p = new THREE.Vector3();

  constructor(count: number) {
    this.mat = new THREE.ShaderMaterial({
      name: 'ashu-bubbles',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, uLight: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 n; varying vec3 v;
        void main() {
          vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          n = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          v = normalize(-p.xyz);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        uniform float t; uniform float uLight;
        varying vec3 n; varying vec3 v;
        void main() {
          float f = 1.0 - max(dot(n, v), 0.0);
          float rim = pow(f, 2.2);
          vec3 film = 0.55 + 0.45 * cos(6.2832 * (f * 3.2 + n.y * 0.7 + n.x * 0.4 + t * 0.06 + vec3(0.0, 0.33, 0.67)));
          float spec = pow(max(dot(reflect(-normalize(vec3(-0.5, 0.7, 0.6)), n), v), 0.0), 40.0);
          vec4 c = vec4(film * rim * 0.9 + vec3(spec * 1.2), rim * 0.85 + spec);
          // Showroom (light) theme: additive light vanishes on white, so tint the film darker instead.
          gl_FragColor = mix(c, vec4(film * 0.62, rim * 0.7 + spec * 0.5), uLight);
        }`,
    });
    const geo = new THREE.IcosahedronGeometry(1, 2);
    this.mesh = new THREE.InstancedMesh(geo, this.mat, count);
    this.mesh.name = 'bubbles';
    this.mesh.frustumCulled = false;
    const rand = rng(11);
    for (let i = 0; i < count; i++) {
      const side = rand() < 0.5 ? -1 : 1;
      this.seeds.push({
        x: side * (0.6 + rand() * 0.75),
        z: -1.9 + rand() * 4.4,
        y0: 0.2 + rand() * 0.7,
        r: 0.025 + Math.pow(rand(), 2.2) * 0.09,
        v: 0.06 + rand() * 0.12,
        ph: rand() * 10,
        born: rand(),
        drift: (rand() - 0.5) * 0.3,
      });
    }
  }

  setTheme(light: boolean): void {
    this.mat.uniforms.uLight.value = light ? 1 : 0;
    this.mat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
  }

  /** returns true when any bubble is visible */
  update(time: number, foam: number, sweep: number, p: number): boolean {
    this.mat.uniforms.t.value = time;
    const edge = sweep * 1.3 - 0.15;
    const fadeOut = 1 - smooth(0.66, 0.74, p);
    let any = false;
    this.seeds.forEach((b, i) => {
      const life = ((time * b.v + b.ph) % 1.6) / 1.6; // 0..1 rise cycle
      const born = smooth(b.born * 0.75, b.born * 0.75 + 0.18, foam);
      const sPos = (CAR.zFront - b.z) / CAR.length;
      const pop = smooth(sPos - 0.04, sPos + 0.02, edge);
      const swell = 1 + 0.35 * Math.sin(Math.PI * Math.min(1, pop * 1.4));
      const env = Math.sin(Math.PI * life);
      const k = born * (1 - pop) * fadeOut * Math.min(1, env * 2.2);
      const r = b.r * k * swell;
      if (r > 0.002) any = true;
      this.p.set(
        b.x + b.drift * life + Math.sin(time * 0.8 + b.ph) * 0.03,
        b.y0 + life * 0.55,
        b.z + Math.cos(time * 0.7 + b.ph) * 0.03,
      );
      const wob = Math.sin(time * 2 + b.ph) * 0.04;
      this.s.set(r * (1 + wob), r * (1 - wob), r);
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    return any;
  }
}

/* ------------------------------------------------------------------ rinse gantry, spray, mist */

function dissolve(mat: THREE.Material, U: WashUniforms, key: string) {
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGantryVis = U.uGantryVis;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uGantryVis;\nvarying vec3 vGWP;\n${NOISE}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (ashuNoise(vGWP * 7.0) * 0.98 + 0.01 > uGantryVis) discard;');
  };
}

export class Gantry {
  group = new THREE.Group();
  private spray: THREE.LineSegments;
  private sprayMat: THREE.ShaderMaterial;
  private mist: THREE.Points;
  private mistMat: THREE.ShaderMaterial;

  constructor(U: WashUniforms, streaks: number) {
    this.group.name = 'gantry';
    const W = 1.46, H = 1.4, R = 0.22;
    // Inverted-U frame as one polished tube with rounded shoulders.
    const path = new THREE.CurvePath<THREE.Vector3>();
    const v = (x: number, y: number) => new THREE.Vector3(x, y, 0);
    path.add(new THREE.LineCurve3(v(-W, 0), v(-W, H - R)));
    path.add(new THREE.QuadraticBezierCurve3(v(-W, H - R), v(-W, H), v(-W + R, H)));
    path.add(new THREE.LineCurve3(v(-W + R, H), v(W - R, H)));
    path.add(new THREE.QuadraticBezierCurve3(v(W - R, H), v(W, H), v(W, H - R)));
    path.add(new THREE.LineCurve3(v(W, H - R), v(W, 0)));
    const chrome = new THREE.MeshStandardMaterial({ name: 'ashu-gantry', color: 0xd4d9e0, metalness: 1, roughness: 0.16, envMapIntensity: 1.7 });
    dissolve(chrome, U, 'ashu-gantry-chrome');
    const tube = new THREE.Mesh(new THREE.TubeGeometry(path, 96, 0.045, 12, false), chrome);

    // Signal-red jet bar under the top rail, with feet in the same red.
    const redGeo = [
      new THREE.BoxGeometry(2 * (W - R) - 0.1, 0.06, 0.1).translate(0, H - 0.085, 0),
      new THREE.BoxGeometry(0.2, 0.05, 0.34).translate(-W, 0.025, 0),
      new THREE.BoxGeometry(0.2, 0.05, 0.34).translate(W, 0.025, 0),
      new THREE.BoxGeometry(0.05, H - 0.5, 0.08).translate(-W + 0.075, (H - 0.5) / 2 + 0.2, 0),
      new THREE.BoxGeometry(0.05, H - 0.5, 0.08).translate(W - 0.075, (H - 0.5) / 2 + 0.2, 0),
    ];
    const red = new THREE.MeshStandardMaterial({ name: 'ashu-gantry-red', color: 0xc8102e, metalness: 0.2, roughness: 0.35 });
    dissolve(red, U, 'ashu-gantry-red');
    const bar = new THREE.Mesh(mergeBoxes(redGeo), red);

    // LED strip on the underside of the jet bar.
    const led = new THREE.MeshBasicMaterial({ name: 'ashu-gantry-led', color: new THREE.Color(1.6, 1.75, 2) });
    dissolve(led, U, 'ashu-gantry-led');
    const strip = new THREE.Mesh(new THREE.BoxGeometry(2 * (W - R) - 0.2, 0.012, 0.03).translate(0, H - 0.121, 0), led);

    this.group.add(tube, bar, strip);

    // Water: thin streaks from 25 top nozzles and 2 x 9 side nozzles, animated in the vertex shader.
    const rand = rng(3);
    const nozzles: { o: THREE.Vector3; d: THREE.Vector3 }[] = [];
    for (let i = 0; i < 25; i++) nozzles.push({ o: v(-1.2 + (2.4 * i) / 24, H - 0.12), d: new THREE.Vector3(0, -1, -0.32) });
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
      nozzles.push({ o: v(side * (W - 0.1), 0.22 + i * 0.15), d: new THREE.Vector3(-side, -0.08, -0.32) });
    }
    const per = Math.max(8, Math.floor(streaks / nozzles.length));
    const n = per * nozzles.length;
    const origin = new Float32Array(n * 6), dir = new Float32Array(n * 6), seed = new Float32Array(n * 2), head = new Float32Array(n * 2);
    let k = 0;
    for (const nz of nozzles) for (let j = 0; j < per; j++, k++) {
      const d = nz.d.clone().add(new THREE.Vector3((rand() - 0.5) * 0.5, (rand() - 0.5) * 0.12, (rand() - 0.5) * 0.25)).normalize();
      const s = rand();
      for (let e = 0; e < 2; e++) {
        const i = k * 2 + e;
        origin.set([nz.o.x, nz.o.y, nz.o.z], i * 3);
        dir.set([d.x, d.y, d.z], i * 3);
        seed[i] = s;
        head[i] = e;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(origin, 3));
    g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aHead', new THREE.BufferAttribute(head, 1));
    this.sprayMat = new THREE.ShaderMaterial({
      name: 'ashu-spray',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uColor: { value: new THREE.Color(0.75, 0.86, 1) }, uAlpha: { value: 0.55 } },
      vertexShader: /* glsl */ `
        attribute vec3 aDir; attribute float aSeed; attribute float aHead;
        uniform float uTime; uniform float uOn;
        varying float vA;
        void main() {
          float ph = fract(uTime * (1.4 + aSeed * 0.9) + aSeed * 17.3);
          float dist = ph * 1.3;
          float len = 0.06 + 0.1 * aSeed;
          float d = max(dist - (1.0 - aHead) * len, 0.0);
          vec3 pos = position + aDir * d;
          vA = uOn * (1.0 - ph) * smoothstep(0.0, 0.06, ph) * (0.35 + 0.65 * aHead);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uAlpha;
        varying float vA;
        void main() { gl_FragColor = vec4(uColor, vA * uAlpha); }`,
    });
    this.spray = new THREE.LineSegments(g, this.sprayMat);
    this.spray.frustumCulled = false;
    this.spray.name = 'spray';

    // Mist: a few soft sprites where the jets hit the roof and the sides.
    const mc = 44;
    const mp = new Float32Array(mc * 3), ms = new Float32Array(mc);
    for (let i = 0; i < mc; i++) {
      const top = i < 26;
      mp.set(top
        ? [(rand() - 0.5) * 1.9, 1.05 + rand() * 0.35, -0.2 - rand() * 0.5]
        : [(i % 2 ? 1 : -1) * (1.05 + rand() * 0.3), 0.25 + rand() * 0.75, -0.25 - rand() * 0.5], i * 3);
      ms[i] = rand();
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    mg.setAttribute('aSeed', new THREE.BufferAttribute(ms, 1));
    this.mistMat = new THREE.ShaderMaterial({
      name: 'ashu-mist',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uScale: { value: 800 }, uColor: { value: new THREE.Color(0.8, 0.88, 1) }, uAlpha: { value: 0.09 } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime; uniform float uScale; uniform float uOn;
        varying float vA;
        void main() {
          vec3 p = position;
          float ph = fract(uTime * 0.25 + aSeed);
          p.y += ph * 0.25; p.x += sin(uTime * 0.6 + aSeed * 9.0) * 0.06;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uScale * (0.25 + 0.3 * aSeed) / -mv.z;
          vA = uOn * sin(3.14159 * ph);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; uniform float uAlpha; varying float vA;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.0, r);
          gl_FragColor = vec4(uColor, a * a * vA * uAlpha);
        }`,
    });
    this.mist = new THREE.Points(mg, this.mistMat);
    this.mist.frustumCulled = false;
    this.mist.name = 'mist';
    this.group.add(this.spray, this.mist);
  }

  setTheme(light: boolean): void {
    for (const m of [this.sprayMat, this.mistMat]) m.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
    this.sprayMat.uniforms.uColor.value.set(light ? '#5b7a9c' : '#dcecff');
    this.sprayMat.uniforms.uAlpha.value = light ? 0.55 : 0.8;
    this.mistMat.uniforms.uColor.value.set(light ? '#ffffff' : '#d6e4ff');
    this.mistMat.uniforms.uAlpha.value = light ? 0.25 : 0.13;
  }

  setPixelScale(px: number): void {
    this.mistMat.uniforms.uScale.value = px;
  }

  /** p, sweep from the hero state. returns true while visible */
  update(U: WashUniforms, time: number, p: number, sweep: number): boolean {
    const vis = smooth(0.4, 0.46, p) * (1 - smooth(0.7, 0.77, p));
    U.uGantryVis.value = vis;
    this.group.visible = vis > 0.001;
    // After the sweep the gantry keeps rolling back off the car while it dissolves.
    const tail = smooth(0.68, 0.77, p);
    this.group.position.z = rinseFrontZ(sweep) - tail * 1.6;
    const on = smooth(0.44, 0.47, p) * (1 - smooth(0.67, 0.71, p));
    this.sprayMat.uniforms.uOn.value = on;
    this.sprayMat.uniforms.uTime.value = time;
    this.mistMat.uniforms.uOn.value = on;
    this.mistMat.uniforms.uTime.value = time;
    this.spray.visible = this.mist.visible = on > 0.001;
    return this.group.visible;
  }
}

function mergeBoxes(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  let off = 0;
  for (const g of list) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); }
    for (const i of g.index!.array) idx.push(i + off);
    off += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}

/* ------------------------------------------------------------------ floor */

export class Floor {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      name: 'ashu-floor',
      transparent: true,
      depthWrite: false,
      uniforms: {
        uShadow: { value: new THREE.Color(0, 0, 0) },
        uShadowA: { value: 0.85 },
        uPad: { value: new THREE.Color(0, 0, 0) },
        uPadA: { value: 0.25 },
        uSheen: { value: new THREE.Color(1, 1, 1) },
        uSheenA: { value: 0.1 },
        uPaint: { value: new THREE.Color(0.7, 0.05, 0.1) },
        uWet: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWP;
        void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uShadow; uniform float uShadowA; uniform vec3 uPad; uniform float uPadA;
        uniform vec3 uSheen; uniform float uSheenA; uniform vec3 uPaint; uniform float uWet;
        varying vec3 vWP;
        float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
        float blob(vec2 p, vec2 c, vec2 r) { vec2 q = (p - c) / r; return exp(-dot(q, q) * 2.5); }
        void main() {
          vec2 p = vWP.xz;
          vec2 c = p - vec2(0.0, 0.24);
          float d = sdBox(c, vec2(0.86, 1.92));
          float contact = exp(-max(d, 0.0) * 5.0) * smoothstep(-0.9, 0.0, d) ;
          float core = 1.0 - smoothstep(-0.7, 0.25, d);
          float tyres = blob(p, vec2(0.98, 1.49), vec2(0.2, 0.36)) + blob(p, vec2(-0.98, 1.49), vec2(0.2, 0.36))
                      + blob(p, vec2(0.98, -1.31), vec2(0.2, 0.36)) + blob(p, vec2(-0.98, -1.31), vec2(0.2, 0.36));
          float shadow = clamp(0.5 * contact + 0.5 * core + 0.5 * tyres, 0.0, 1.0);
          float soft = exp(-max(sdBox(c, vec2(1.0, 2.1)), 0.0) * 1.1) ;
          float r = length(c * vec2(0.62, 0.42));
          float pad = 1.0 - smoothstep(0.6, 1.7, r);
          // Wet floor: a blurred smear of the body colour just outside the sills, plus faint lamp streaks.
          float rim = exp(-pow(max(d, 0.0) / 0.32, 2.0)) * step(0.0, d);
          float streaks = 0.0;
          for (int i = -1; i <= 1; i++) {
            float x = float(i) * 2.2 * 0.42;
            streaks += exp(-pow((p.x - x) / 0.05, 2.0));
          }
          streaks *= pad * (1.0 - core);
          vec4 col = vec4(uPad, uPadA * pad);
          col = mix(col, vec4(uShadow, 1.0), uShadowA * (0.35 * soft + 0.65 * shadow));
          col.rgb = mix(col.rgb, uPaint * 0.6, uWet * rim * 0.4);
          col.a = max(col.a, uWet * rim * 0.22);
          col.rgb += uSheen * streaks * uSheenA * uWet;
          col.a = max(col.a, streaks * uSheenA * uWet);
          gl_FragColor = col;
        }`,
    });
    const geo = new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2).translate(0, 0.002, 0.24);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.name = 'floor';
    this.mesh.renderOrder = -1;
  }

  setTheme(light: boolean): void {
    const u = this.mat.uniforms;
    if (light) {
      u.uShadow.value.set('#2a3038');
      u.uShadowA.value = 0.55;
      u.uPad.value.set('#c9d0d9');
      u.uPadA.value = 0.35;
      u.uSheen.value.set('#ffffff');
      u.uSheenA.value = 0.0;
    } else {
      u.uShadow.value.set('#000000');
      u.uShadowA.value = 0.9;
      u.uPad.value.set('#0b0c0f');
      u.uPadA.value = 0.42;
      u.uSheen.value.set('#dfe8ff');
      u.uSheenA.value = 0.12;
    }
  }
}

/* ------------------------------------------------------------------ sparkles */

export class Sparkles {
  points: THREE.Points;
  private mat: THREE.ShaderMaterial;

  constructor(glints: THREE.Vector3[]) {
    const pos = new Float32Array(glints.length * 3), seed = new Float32Array(glints.length);
    glints.forEach((g, i) => { pos.set([g.x, g.y, g.z], i * 3); seed[i] = i / glints.length; });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.mat = new THREE.ShaderMaterial({
      name: 'ashu-sparkles',
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uShine: { value: 0 }, uLive: { value: 1 }, uSize: { value: 60 }, uLight: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime; uniform float uShine; uniform float uLive; uniform float uSize;
        varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          // Each glint flashes once as the shine sweep passes it, then twinkles while the scene is live.
          float pass = exp(-pow((uShine - (0.12 + aSeed * 0.8)) / 0.06, 2.0));
          float tw = pow(max(0.0, sin(uTime * (1.1 + aSeed * 1.9) + aSeed * 40.0)), 6.0) * uLive * smoothstep(0.9, 1.0, uShine);
          vA = max(pass, tw * 0.9);
          gl_PointSize = uSize * (0.5 + 0.7 * vA);
          gl_Position = projectionMatrix * mv;
          gl_Position.z -= 0.002 * gl_Position.w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uLight;
        varying float vA;
        void main() {
          vec2 q = gl_PointCoord - 0.5;
          float r = length(q);
          float star = max(exp(-abs(q.x) * 48.0) * exp(-abs(q.y) * 5.5), exp(-abs(q.y) * 48.0) * exp(-abs(q.x) * 5.5));
          float core = exp(-r * r * 180.0) + 0.25 * exp(-r * r * 30.0);
          float a = (star * 0.9 + core) * vA;
          // Night bay: additive warm white. Showroom: added light vanishes on the pale bay, so draw
          // steel rays (as the light-theme glare) with a white-hot centre over normal blending.
          vec3 steel = vec3(0.357, 0.384, 0.439);
          float hot = clamp(exp(-r * r * 260.0) * 1.6, 0.0, 1.0);
          vec4 lit = vec4(mix(steel, vec3(1.0), hot), clamp(a * 1.15, 0.0, 1.0));
          gl_FragColor = mix(vec4(vec3(1.0, 0.97, 0.92) * a, a), lit, uLight);
        }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.name = 'sparkles';
    this.points.frustumCulled = false;
  }

  setSize(px: number): void { this.mat.uniforms.uSize.value = px * (this.mat.uniforms.uLight.value ? 1.2 : 1); }

  setTheme(light: boolean): void {
    this.mat.uniforms.uLight.value = light ? 1 : 0;
    this.mat.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending;
  }

  update(time: number, shine: number, live: number): boolean {
    const u = this.mat.uniforms;
    u.uTime.value = time;
    u.uShine.value = shine;
    u.uLive.value = live;
    this.points.visible = shine > 0.05;
    return this.points.visible;
  }
}
