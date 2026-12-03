/**
 * The hero car: load public/models/car.glb, swap in the wash-cycle materials and merge every
 * mesh per material into world-space geometry, so the whole car draws in ~23 calls
 * (109 meshes as authored; see docs/3d-asset-notes.md §11).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NOISE, CLEAN, DUST } from './glsl';

/** Uniforms shared by every wash-cycle material (one object, many programs). */
export interface WashUniforms {
  uSweep: { value: number };
  uTime: { value: number };
  uShine: { value: number };
  uShinePos: { value: number };
  uShineCol: { value: THREE.Color };
  uDustCol: { value: THREE.Color };
  uFoam: { value: number };
  uFoamGlow: { value: number };
  uGantryVis: { value: number };
}

export function createWashUniforms(): WashUniforms {
  return {
    uSweep: { value: 0 },
    uTime: { value: 0 },
    uShine: { value: 0 },
    uShinePos: { value: 0 },
    uShineCol: { value: new THREE.Color(1, 1, 1) },
    // Jabalpur road dust: warm, pale and chalky.
    uDustCol: { value: new THREE.Color('#9c8f7b') },
    uFoam: { value: 0 },
    uFoamGlow: { value: 0.3 },
    uGantryVis: { value: 0 },
  };
}

interface GrimeOptions {
  /** how much dust this surface holds (1 = paint) */
  dust: number;
  /** strength of the travelling Shine highlight on this surface (0 = none) */
  shine: number;
  glass?: boolean;
  /** dust also dims emissive (lamps) */
  lamp?: boolean;
}

/**
 * Inject the dust / rinse / shine layer into a Standard or Physical material.
 * Dirt is computed from world position (quantized meshes: object space is not metres).
 */
export function addGrime(mat: THREE.MeshStandardMaterial, U: WashUniforms, o: GrimeOptions): void {
  const key = `ashu-grime-${o.dust}-${o.shine}-${o.glass ? 1 : 0}-${o.lamp ? 1 : 0}`;
  mat.defines = {
    ...(mat.defines ?? {}),
    ASHU_DUST: o.dust.toFixed(3),
    ...(o.shine > 0 ? { ASHU_SHINE: o.shine.toFixed(3) } : {}),
    ...(o.glass ? { ASHU_GLASS: '' } : {}),
    ...(o.lamp ? { ASHU_LAMP: '' } : {}),
  };
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uSweep: U.uSweep, uShine: U.uShine, uShinePos: U.uShinePos, uShineCol: U.uShineCol, uDustCol: U.uDustCol,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAshuWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAshuWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vAshuWP;
uniform float uSweep;
uniform float uShine;
uniform float uShinePos;
uniform vec3 uShineCol;
uniform vec3 uDustCol;
${NOISE}${CLEAN}${DUST}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
vec3 ashuNW = inverseTransformDirection(normal, viewMatrix);
float ashuDirt = ashuDust(vAshuWP, ashuNW) * (1.0 - ashuClean(vAshuWP)) * ASHU_DUST;
float ashuGrain = ashuNoise(vAshuWP * 42.0);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), 0.55 * ashuDirt);
diffuseColor.rgb = mix(diffuseColor.rgb, uDustCol * (0.8 + 0.4 * ashuGrain), 0.8 * ashuDirt);
metalnessFactor = mix(metalnessFactor, 0.0, ashuDirt);
roughnessFactor = mix(roughnessFactor, 0.94, ashuDirt);
#ifdef ASHU_GLASS
diffuseColor.a = mix(diffuseColor.a, 0.96, ashuDirt);
#endif
#ifdef ASHU_LAMP
totalEmissiveRadiance *= 1.0 - 0.85 * ashuDirt;
#endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoat *= 1.0 - ashuDirt;
#endif`)
      .replace('#include <opaque_fragment>', `#ifdef ASHU_SHINE
{
  // Shine: two strip lights travel nose to tail (uShinePos 0..1) and are reflected exactly
  // (ray vs plane) in the clearcoat: one overhead bar across the car, one wand on the camera side.
  vec3 V = normalize(vViewPosition);
  vec3 rW = inverseTransformDirection(reflect(-V, normal), viewMatrix);
  float band = 0.0;
  if (rW.y > 0.04) {
    vec3 H = vAshuWP + rW * ((2.7 - vAshuWP.y) / rW.y);
    band += exp(-pow((H.z - mix(6.0, -6.0, uShinePos)) / 0.16, 2.0)) * (1.0 - smoothstep(1.8, 3.0, abs(H.x)));
  }
  if (rW.x > 0.04) {
    vec3 H = vAshuWP + rW * ((3.4 - vAshuWP.x) / rW.x);
    band += exp(-pow((H.z - mix(2.0, -5.5, uShinePos)) / 0.18, 2.0)) * smoothstep(-0.3, 0.3, H.y) * (1.0 - smoothstep(1.6, 2.6, H.y));
  }
  float fres = 0.04 + 0.96 * pow(1.0 - saturate(dot(normal, V)), 5.0);
  outgoingLight += uShineCol * (band * fres * uShine * ASHU_SHINE * (1.0 - ashuDirt));
}
#endif
#include <opaque_fragment>`);
  };
}

/* ------------------------------------------------------------------ geometry */

const ATTRS = ['position', 'normal', 'uv', 'uv1', 'tangent'] as const;
type AnyAttr = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

function toFloat(a: AnyAttr): THREE.BufferAttribute {
  const n = a.count, s = a.itemSize, out = new Float32Array(n * s);
  for (let i = 0; i < n; i++) {
    out[i * s] = a.getX(i);
    if (s > 1) out[i * s + 1] = a.getY(i);
    if (s > 2) out[i * s + 2] = a.getZ(i);
    if (s > 3) out[i * s + 3] = a.getW(i);
  }
  return new THREE.BufferAttribute(out, s);
}

/** Copy a mesh's geometry to float attributes and bake its world matrix in. */
function bake(mesh: THREE.Mesh, names: readonly string[]): THREE.BufferGeometry {
  const src = mesh.geometry;
  const g = new THREE.BufferGeometry();
  for (const name of names) {
    const a = src.getAttribute(name) as AnyAttr | undefined;
    if (a) g.setAttribute(name, toFloat(a));
  }
  const count = (g.getAttribute('position') as THREE.BufferAttribute).count;
  const index = src.index ? Uint32Array.from(src.index.array) : Uint32Array.from({ length: count }, (_, i) => i);
  if (mesh.matrixWorld.determinant() < 0) {
    for (let i = 0; i < index.length; i += 3) { const t = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = t; }
  }
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.applyMatrix4(mesh.matrixWorld);
  return g;
}

/** Merge geometries that may not share every attribute (fills or drops the odd ones out). */
function mergeAll(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (list.length === 1) return list[0];
  const names = new Set<string>();
  for (const g of list) for (const n of Object.keys(g.attributes)) names.add(n);
  for (const name of names) {
    const missing = list.filter((g) => !g.getAttribute(name));
    if (!missing.length) continue;
    if (name === 'tangent' || name === 'position' || name === 'normal') {
      for (const g of list) g.deleteAttribute(name);
      continue;
    }
    for (const g of missing) {
      const count = g.getAttribute('position').count;
      const other = g.getAttribute(name === 'uv' ? 'uv1' : 'uv') as THREE.BufferAttribute | undefined;
      g.setAttribute(name, other ? other.clone() : new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
  }
  const merged = mergeGeometries(list, false);
  if (!merged) throw new Error('merge failed');
  for (const g of list) g.dispose();
  return merged;
}

/* ------------------------------------------------------------------ car */

export interface Car {
  group: THREE.Group;
  paint: THREE.MeshPhysicalMaterial;
  lamps: { mat: THREE.MeshStandardMaterial; base: number }[];
  /** exterior skin (position + normal, world space) for the foam shell */
  skin: THREE.BufferGeometry;
  /** upward-facing points on the paint for sparkles */
  glints: THREE.Vector3[];
  meshCount: number;
}

const FOAM_SKIN = new Set(['Paint 1 Carmine', 'Paint 2 Carmine', 'Glass', 'Headlight', 'Brakelight', 'Signallight', 'Mirror', 'License']);

const GRIME: Record<string, GrimeOptions> = {
  'Paint 2 Carmine': { dust: 1, shine: 0.6 },
  Glass: { dust: 0.85, shine: 0.8, glass: true },
  Panel: { dust: 0.7, shine: 0 },
  Mirror: { dust: 0.6, shine: 0.6 },
  Rim1: { dust: 0.9, shine: 0 },
  Rim2: { dust: 0.9, shine: 0.4 },
  Tireside: { dust: 0.9, shine: 0 },
  Tiretread: { dust: 1, shine: 0 },
  Disc: { dust: 0.6, shine: 0 },
  Brake: { dust: 0.6, shine: 0 },
  Hardware: { dust: 0.6, shine: 0 },
  License: { dust: 0.6, shine: 0 },
  Headlight: { dust: 0.8, shine: 0.5, lamp: true },
  Brakelight: { dust: 0.8, shine: 0.5, lamp: true },
  Signallight: { dust: 0.8, shine: 0.5, lamp: true },
};

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function loadCar(
  url: string,
  manager: THREE.LoadingManager,
  onBytes: (fraction: number) => void,
): Promise<THREE.Object3D> {
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url, (e) => {
    const total = e.lengthComputable && e.total ? e.total : 2_726_748;
    onBytes(Math.min(1, e.loaded / total));
  });
  return gltf.scene;
}

export function buildCar(root: THREE.Object3D, U: WashUniforms, paintHex: string, phone: boolean): Car {
  root.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.Mesh[]>();
  let meshCount = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshCount++;
    const mat = m.material as THREE.Material;
    // Phones: the cabin is barely visible behind tinted glass. Skip the heavy interior.
    if (phone && /^Interior/.test(m.name) && !/^InteriorDoor/.test(m.name)) return;
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat)!.push(m);
  });

  const group = new THREE.Group();
  group.name = 'car';
  const skinParts: THREE.BufferGeometry[] = [];
  const lamps: Car['lamps'] = [];

  const paint = new THREE.MeshPhysicalMaterial({
    name: 'ashu-paint',
    color: new THREE.Color(paintHex),
    metalness: 0.6,
    roughness: 0.36,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    side: THREE.DoubleSide,
  });
  addGrime(paint, U, { dust: 1, shine: 1 });

  let paintGeo: THREE.BufferGeometry | null = null;

  for (const [orig, meshes] of byMat) {
    const name = orig.name;
    if (FOAM_SKIN.has(name)) for (const m of meshes) skinParts.push(bake(m, ['position', 'normal']));

    let mat: THREE.Material;
    if (name === 'Paint 1 Carmine') {
      mat = paint;
    } else if (name === 'Paint 2 Carmine') {
      const graphite = new THREE.MeshPhysicalMaterial({
        name: 'ashu-graphite', color: 0x26292e, metalness: 0.55, roughness: 0.34,
        clearcoat: 0.85, clearcoatRoughness: 0.05, side: THREE.DoubleSide,
      });
      addGrime(graphite, U, GRIME[name]);
      mat = graphite;
    } else if (name === 'Glass') {
      // Tinted, non-transmissive glass: one pass instead of three's transmission double render.
      const glass = new THREE.MeshPhysicalMaterial({
        name: 'ashu-glass', color: 0x07090c, metalness: 0, roughness: 0.02,
        transparent: true, opacity: 0.74, side: THREE.DoubleSide, envMapIntensity: 1.3,
      });
      glass.forceSinglePass = true;
      addGrime(glass, U, GRIME[name]);
      mat = glass;
    } else {
      const std = orig as THREE.MeshStandardMaterial;
      if (GRIME[name] && std.isMeshStandardMaterial) addGrime(std, U, GRIME[name]);
      if (GRIME[name]?.lamp) lamps.push({ mat: std, base: std.emissiveIntensity });
      mat = std;
    }

    const geo = mergeAll(meshes.map((m) => bake(m, ATTRS)));
    if (name === 'Paint 1 Carmine') paintGeo = geo;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.matrixAutoUpdate = false;
    // Glass after the opaque body and foam.
    if (name === 'Glass') mesh.renderOrder = 2;
    group.add(mesh);
  }

  const skin = mergeAll(skinParts);

  // Sparkle anchors: random up-facing spots on the body colour.
  const glints: THREE.Vector3[] = [];
  if (paintGeo) {
    const pos = paintGeo.getAttribute('position'), nor = paintGeo.getAttribute('normal');
    const rand = rng(7);
    for (let tries = 0; glints.length < 18 && tries < 5000; tries++) {
      const i = Math.floor(rand() * pos.count);
      if (nor.getY(i) < 0.55 || pos.getY(i) < 0.55) continue;
      const p = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (glints.some((g) => g.distanceTo(p) < 0.45)) continue;
      glints.push(p.addScaledVector(new THREE.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i)), 0.012));
    }
  }

  return { group, paint, lamps, skin, glints, meshCount };
}
