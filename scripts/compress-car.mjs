#!/usr/bin/env node
/**
 * Builds the hero car (public/models/car.glb) from the Khronos "Car Concept" sample asset.
 *
 *   node scripts/compress-car.mjs <in.glb> public/models/car.glb
 *
 * Source: https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept
 * Licence: CC BY 4.0. © 2024 Darmstadt Graphics Group GmbH, model and textures by Eric Chadwick.
 * The Khronos and 3D Commerce logos in the source are trademarks, NOT covered by CC BY, so this
 * script removes every one of them. Notes for the 3D scene live in docs/3d-asset-notes.md.
 *
 * What it does, in order:
 *  1. Drops KHR_materials_variants and the unused variant materials (paint is set in code).
 *  2. Names the unnamed material ("Panel", per the source README) and the unnamed tyre nodes/meshes.
 *  3. Removes the trademarks:
 *     - Khronos plate texture -> generated "ASHU MOTORS" plate (black, light text, thin red border).
 *     - The same Khronos texture was also wired as *emissive* on Panel, Hardware, Mirror, Brake,
 *       Rim1 and Rim2. Their UVs only sample its black margin (max texel 4/255, so no visible light),
 *       except the steering-wheel emblem, which showed the glowing Khronos swirl. Those emissive
 *       links are removed (emissive -> 0), so nothing outside the plate can show a logo or the new
 *       plate's border.
 *     - Tyre sidewall colour map (Khronos + 3D Commerce logos on a flat grey) -> plain grey factor.
 *     - Tyre sidewall normal map: the two embossed logos are flattened and the edge rings under
 *       them rebuilt; the generic tyre markings (size, treadwear, DOT code) stay.
 *  4. dedup + prune + weld; textures resized to <= 1024 px and encoded as WebP; geometry
 *     reordered, quantized and compressed with EXT_meshopt_compression. Normals keep 10 bits on
 *     glossy surfaces (paint, glass, chrome, mirror) and drop to 8 bits everywhere else.
 * Meshes and materials stay separate: no join, flatten, palette or instancing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, KHRMaterialsVariants } from '@gltf-transform/extensions';
import { compressTexture, dedup, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) {
  console.error('Usage: node scripts/compress-car.mjs <in.glb> public/models/car.glb');
  process.exit(1);
}

const MAX_TEXTURE = 1024;
const GLOSSY = /^(Paint \d|Glass$|Rim2$|Mirror$)/; // materials whose reflections need 10-bit normals
const PLATE_RED = '#C8102E'; // logo red: --red-600 in src/styles/tokens.css, .btn--call
const PLATE_BLACK = '#0B0B0C';
const PLATE_TEXT = '#ECEEF1';

const mb = (bytes) => `${(bytes / 1e6).toFixed(2)} MB (${bytes.toLocaleString('en-US')} bytes)`;
const fail = (msg) => {
  console.error(`compress-car: ${msg}`);
  process.exit(1);
};

/** gltf-transform logger that prints each distinct message once, with a repeat count. */
class CollapsingLogger extends Logger {
  #seen = new Map();
  constructor() { super(Logger.Verbosity.INFO); }
  info(text) { this.#note('info', text); }
  warn(text) { this.#note('warn', text); }
  #note(level, text) {
    const key = `${level}: ${text}`;
    if (!this.#seen.has(key)) console.log(key);
    this.#seen.set(key, (this.#seen.get(key) ?? 0) + 1);
  }
  flush() {
    for (const [key, n] of this.#seen) if (n > 1) console.log(`${key} (x${n})`);
    if ([...this.#seen.keys()].some((k) => k.includes('Skipping TEXCOORD'))) {
      console.log('  (those UV sets run outside 0-1, so they stay float32; about 23 KB in total)');
    }
    this.#seen.clear();
  }
}

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const inBytes = fs.statSync(inPath).size;
const doc = await io.read(inPath);
const root = doc.getRoot();
doc.setLogger(new CollapsingLogger());
const material = (name) => root.listMaterials().find((m) => m.getName() === name);

// Guard: this script is written for CarConcept; refuse anything else rather than guess.
for (const name of ['License', 'Tireside', 'Hardware', 'Paint 1 Carmine', 'Paint 2 Carmine', 'Glass']) {
  if (!material(name)) fail(`material "${name}" not found; is the input Khronos CarConcept.glb?`);
}

// 1. Variants: keep the default (Carmine) assignments, drop the alternates.
doc.createExtension(KHRMaterialsVariants).dispose();

// 2. Names, so the scene code can find parts without indices.
const unnamed = root.listMaterials().filter((m) => !m.getName());
if (unnamed.length === 1) unnamed[0].setName('Panel'); // index 2 in the source README's material list
for (const node of root.listNodes()) {
  const parent = node.getParentNode();
  if (!node.getName() && node.getMesh() && parent?.getName().startsWith('Wheel')) node.setName(`${parent.getName()}Tire`);
}
for (const mesh of root.listMeshes()) {
  const owner = mesh.listParents().find((p) => p.propertyType === 'Node');
  if (!mesh.getName() && owner?.getName()) mesh.setName(owner.getName());
}

// 3a. The Khronos plate texture, and the emissive links that point at it.
const licence = material('License');
const logo = licence.getBaseColorTexture();
if (!logo) fail('License has no base colour texture');
for (const m of root.listMaterials()) {
  if (m.getEmissiveTexture() === logo) m.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
}
const [plateW, plateH] = logo.getSize() ?? [512, 128];
logo
  .setImage(await renderPlate(plateW, plateH))
  .setMimeType('image/png')
  .setURI('ashu-motors-plate.png')
  .setName('ashu-motors-plate');

// 3b. Tyre sidewall colour: the map is one flat grey plus the two logos. Use the grey as a factor.
const tireside = material('Tireside');
const sideColour = tireside.getBaseColorTexture();
if (sideColour) {
  const [r, g, b] = await dominantColour(sideColour.getImage());
  tireside.setBaseColorFactor([srgbToLinear(r), srgbToLinear(g), srgbToLinear(b), 1]).setBaseColorTexture(null);
}

// 3c. Tyre sidewall normal map: flatten the annular sectors holding the embossed logos.
const sideNormal = tireside.getNormalTexture();
if (!sideNormal) fail('Tireside has no normal texture');
sideNormal.setImage(await flattenSidewallLogos(sideNormal.getImage())).setMimeType('image/png');

// Credit + change note travel inside the file too (CC BY asks for both).
root.getAsset().copyright =
  'Car Concept (c) 2024 Darmstadt Graphics Group GmbH, model and textures by Eric Chadwick, CC BY 4.0 ' +
  '(https://creativecommons.org/licenses/by/4.0/), from KhronosGroup/glTF-Sample-Assets. Modified for ' +
  'Ashu Motors: Khronos and 3D Commerce logos removed, licence plate replaced, material variants removed, ' +
  'textures resized to WebP, geometry compressed.';

// 4. Clean up, then compress.
await doc.transform(dedup({ keepUniqueNames: true }), prune());
// prune() drops the variant materials but not their extension blocks (e.g. the Pearl paint's
// iridescence, which still holds a texture). Dispose orphans, then any extension left unused.
for (const ext of root.listExtensionsUsed()) {
  if (!ext.extensionName.startsWith('KHR_materials_')) continue;
  for (const prop of ext.listProperties()) {
    if (!prop.listParents().some((p) => p.propertyType === 'Material')) prop.dispose();
  }
  if (ext.listProperties().length === 0) ext.dispose();
}
// "Panel Sides" carries a normal map at scale 0, which has no effect; dropping it lets prune()
// remove the tangents and UVs that only it used.
for (const m of root.listMaterials()) {
  if (m.getNormalTexture() && m.getNormalScale() === 0) m.setNormalTexture(null);
}
await doc.transform(prune(), weld());

// Normal precision where it shows: glossy surfaces (clearcoat paint, glass, chrome, mirror) keep
// 10-bit normals; 8-bit normals there leave visible streaks in sharp reflections. Every other
// normal, and every tangent (they only orient normal-map detail such as the paint flakes), is
// stored at 8 bits now; quantize() skips attributes that are already this compact, so the split
// survives meshopt() below.
for (const mesh of root.listMeshes()) {
  for (const prim of mesh.listPrimitives()) {
    const glossy = GLOSSY.test(prim.getMaterial()?.getName() ?? '');
    for (const semantic of glossy ? ['TANGENT'] : ['NORMAL', 'TANGENT']) {
      const src = prim.getAttribute(semantic);
      if (!src || src.getComponentSize() === 1) continue;
      const out = new Int8Array(src.getArray().length);
      const el = [];
      for (let i = 0, k = 0; i < src.getCount(); i++) {
        src.getElement(i, el);
        for (const v of el) out[k++] = Math.round(Math.max(-1, Math.min(1, v)) * 127);
      }
      prim.setAttribute(semantic, src.clone().setArray(out).setNormalized(true));
    }
  }
}

nameTextures();
const flakes = root.listTextures().filter(isNearestSampled);
for (const texture of root.listTextures()) {
  const isNormal = slotsOf(texture).includes('normalTexture');
  await compressTexture(texture, {
    encoder: sharp,
    targetFormat: 'webp',
    resize: [MAX_TEXTURE, MAX_TEXTURE],
    // Paint flakes are per-pixel noise read with NEAREST filtering: any lossy step smears them.
    ...(flakes.includes(texture) ? { lossless: true } : { quality: isNormal ? 90 : 82 }),
  });
}
doc.createExtension(EXTTextureWebP).setRequired(true);

await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeTexcoord: 14 }));

// quantize() moves meshes off parent nodes into new unnamed children; give them readable names.
for (const node of root.listNodes()) {
  const parent = node.getParentNode();
  if (!node.getName() && node.getMesh() && parent) node.setName(`${parent.getName()}Mesh`);
}

doc.getLogger().flush();
fs.mkdirSync(path.dirname(outPath), { recursive: true });
await io.write(outPath, doc);
const outBytes = fs.statSync(outPath).size;
console.log(`compress-car: ${path.basename(inPath)} ${mb(inBytes)} -> ${path.basename(outPath)} ${mb(outBytes)}`);
console.log(`  ${root.listMeshes().length} meshes, ${root.listMaterials().length} materials, ${root.listTextures().length} textures`);
for (const t of root.listTextures()) {
  const [w, h] = t.getSize() ?? [0, 0];
  console.log(`  ${t.getName().padEnd(26)} ${`${w}x${h}`.padEnd(10)} ${(t.getImage().byteLength / 1024).toFixed(0)} KB`);
}

// ---------------------------------------------------------------------------------------------

/** Black plate, light "ASHU MOTORS", thin red border. Glyphs are vector strokes, so the result
 * does not depend on which fonts the machine has. The border is inset to sit inside the plate
 * mesh's visible face (its UVs run u 0.052-0.948, v -0.043-1.043 with chamfered corners). */
async function renderPlate(w, h) {
  // Designed on a 512x128 grid (the viewBox); rendered at the source texture's size.
  const sw = 7; // stroke width
  const r = 8; // corner radius of the stroke centreline
  const capH = 56;
  const y0 = (128 - capH) / 2;
  const T = y0 + sw / 2;
  const B = y0 + capH - sw / 2;
  const M = y0 + capH / 2;
  const glyphs = {
    A: (x, gw) => { const L = x + sw / 2, R = x + gw - sw / 2; return `M${L},${B}V${T + r}A${r},${r} 0 0 1 ${L + r},${T}H${R - r}A${r},${r} 0 0 1 ${R},${T + r}V${B}M${L},${M + 2}H${R}`; },
    S: (x, gw) => { const L = x + sw / 2, R = x + gw - sw / 2; return `M${R},${T + r}A${r},${r} 0 0 0 ${R - r},${T}H${L + r}A${r},${r} 0 0 0 ${L},${T + r}V${M - r}A${r},${r} 0 0 0 ${L + r},${M}H${R - r}A${r},${r} 0 0 1 ${R},${M + r}V${B - r}A${r},${r} 0 0 1 ${R - r},${B}H${L + r}A${r},${r} 0 0 1 ${L},${B - r}`; },
    H: (x, gw) => { const L = x + sw / 2, R = x + gw - sw / 2; return `M${L},${y0}V${y0 + capH}M${R},${y0}V${y0 + capH}M${L},${M}H${R}`; },
    U: (x, gw) => { const L = x + sw / 2, R = x + gw - sw / 2; return `M${L},${y0}V${B - r}A${r},${r} 0 0 0 ${L + r},${B}H${R - r}A${r},${r} 0 0 0 ${R},${B - r}V${y0}`; },
    M: (x, gw) => { const L = x + sw / 2, R = x + gw - sw / 2; return `M${L},${y0 + capH}V${T}L${x + gw / 2},${M + 6}L${R},${T}V${y0 + capH}`; },
    O: (x, gw) => { const L = x + sw / 2, R = x + gw - sw / 2; return `M${L + r},${T}H${R - r}A${r},${r} 0 0 1 ${R},${T + r}V${B - r}A${r},${r} 0 0 1 ${R - r},${B}H${L + r}A${r},${r} 0 0 1 ${L},${B - r}V${T + r}A${r},${r} 0 0 1 ${L + r},${T}Z`; },
    T: (x, gw) => `M${x},${T}H${x + gw}M${x + gw / 2},${T}V${y0 + capH}`,
    R: (x, gw) => { const L = x + sw / 2, R = x + gw - sw / 2; return `M${L},${y0 + capH}V${T}H${R - r}A${r},${r} 0 0 1 ${R},${T + r}V${M - r}A${r},${r} 0 0 1 ${R - r},${M}H${L}M${x + 12},${M}L${R},${B}`; },
  };
  const widths = { M: 34, ' ': 8 };
  const gap = 9;
  const text = 'ASHU MOTORS';
  const total = [...text].reduce((sum, c) => sum + (widths[c] ?? 26), 0) + gap * (text.length - 1);
  let x = (512 - total) / 2;
  let d = '';
  for (const c of text) {
    const gw = widths[c] ?? 26;
    if (glyphs[c]) d += glyphs[c](x, gw);
    x += gw + gap;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 512 128">
  <rect width="512" height="128" fill="${PLATE_BLACK}"/>
  <rect x="44" y="10" width="424" height="108" rx="10" fill="none" stroke="${PLATE_RED}" stroke-width="4"/>
  <path d="${d}" fill="none" stroke="${PLATE_TEXT}" stroke-width="${sw}" stroke-linecap="butt" stroke-linejoin="round"/>
</svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}

/** Most common RGB value of an image (the flat rubber grey of the sidewall map). */
async function dominantColour(bytes) {
  const { data, info } = await sharp(Buffer.from(bytes)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const counts = new Map();
  for (let i = 0; i < data.length; i += info.channels) {
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const [key] = [...counts].sort((a, b) => b[1] - a[1])[0];
  return [(key >> 16) & 255, (key >> 8) & 255, key & 255];
}

function srgbToLinear(c8) {
  const c = c8 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** The sidewall map is radial around the image centre. Measured on the 1024 px source: rings at
 * r ~445-450 and r >= 504; the Khronos mark sits between them at 166-197 deg, the 3D Commerce mark
 * at -9-10 deg (image coords, atan2(y, x)), and the tip of its swoosh reaches r ~507, onto the
 * outer edge ring. Inside each sector (a few degrees of margin added):
 *  - r 451-503.5, flat in the source just outside the sectors: filled with the flat normal;
 *  - r > 503.5, the edge rings: rebuilt from the same radius 40 deg away, with the normal's
 *    direction rotated by the same angle, so the rings continue unbroken. */
async function flattenSidewallLogos(bytes) {
  const { data, info } = await sharp(Buffer.from(bytes)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const src = Buffer.from(data);
  const { width: w, height: h, channels: ch } = info;
  const k = w / 1024;
  const cx = w / 2;
  const cy = h / 2;
  const rMin = 451 * k;
  const rMax = 503.5 * k;
  const rEdge = 512 * k;
  const ROTATE = 40; // degrees between a patched pixel and the clean pixel it copies
  const sectors = [[160, 204], [-15, 16]];
  const inSector = (deg) => sectors.some(([a, b]) => ((deg - a) % 360 + 360) % 360 <= b - a);
  const px = (x, y, c) => src[(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * ch + c];
  const bilinear = (x, y, c) => {
    const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), fx = x - 0.5 - x0, fy = y - 0.5 - y0;
    return px(x0, y0, c) * (1 - fx) * (1 - fy) + px(x0 + 1, y0, c) * fx * (1 - fy)
      + px(x0, y0 + 1, c) * (1 - fx) * fy + px(x0 + 1, y0 + 1, c) * fx * fy;
  };
  // Flat value sampled from a clean stretch of the same annulus (155-159 deg).
  const ref = [0, 0, 0];
  let n = 0;
  for (let deg = 155; deg < 159; deg += 0.25) {
    for (let r = rMin + 4 * k; r < rMax - 4 * k; r += 1) {
      const a = (deg * Math.PI) / 180;
      for (let c = 0; c < 3; c++) ref[c] += px(Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a)), c);
      n++;
    }
  }
  const flat = ref.map((v) => Math.round(v / n));
  const t = (ROTATE * Math.PI) / 180;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const r = Math.hypot(dx, dy);
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (r < rMin || r > rEdge || !inSector(deg)) continue;
      const i = (y * w + x) * ch;
      if (r <= rMax) {
        data[i] = flat[0]; data[i + 1] = flat[1]; data[i + 2] = flat[2];
        continue;
      }
      // Tangent-space normal: R = +x (right), G = +y (up, i.e. -y in image rows).
      const a = ((deg - ROTATE) * Math.PI) / 180;
      const sx = cx + r * Math.cos(a);
      const sy = cy + r * Math.sin(a);
      const nx = bilinear(sx, sy, 0) / 127.5 - 1;
      const ny = -(bilinear(sx, sy, 1) / 127.5 - 1);
      const rx = nx * Math.cos(t) - ny * Math.sin(t);
      const ry = nx * Math.sin(t) + ny * Math.cos(t);
      data[i] = Math.round((rx + 1) * 127.5);
      data[i + 1] = Math.round((1 - ry) * 127.5);
      data[i + 2] = Math.round(bilinear(sx, sy, 2));
    }
  }
  return new Uint8Array(await sharp(data, { raw: { width: w, height: h, channels: ch } }).png().toBuffer());
}

function slotsOf(texture) {
  return texture.listParents().filter((p) => p.propertyType === 'Material').flatMap((m) => materialSlots(m, texture));
}

function materialSlots(m, texture) {
  const slots = [];
  if (m.getBaseColorTexture() === texture) slots.push('baseColorTexture');
  if (m.getNormalTexture() === texture) slots.push('normalTexture');
  if (m.getOcclusionTexture() === texture) slots.push('occlusionTexture');
  if (m.getEmissiveTexture() === texture) slots.push('emissiveTexture');
  if (m.getMetallicRoughnessTexture() === texture) slots.push('metallicRoughnessTexture');
  return slots;
}

function textureInfosOf(texture) {
  const infos = [];
  for (const m of texture.listParents().filter((p) => p.propertyType === 'Material')) {
    if (m.getBaseColorTexture() === texture) infos.push(m.getBaseColorTextureInfo());
    if (m.getNormalTexture() === texture) infos.push(m.getNormalTextureInfo());
    if (m.getOcclusionTexture() === texture) infos.push(m.getOcclusionTextureInfo());
    if (m.getEmissiveTexture() === texture) infos.push(m.getEmissiveTextureInfo());
    if (m.getMetallicRoughnessTexture() === texture) infos.push(m.getMetallicRoughnessTextureInfo());
  }
  return infos.filter(Boolean);
}

function isNearestSampled(texture) {
  return textureInfosOf(texture).some((info) => info.getMagFilter() === 9728); // NEAREST
}

/** Readable texture names for the notes: "<material>-<slot>", or a role name when shared. */
function nameTextures() {
  const short = { baseColorTexture: 'color', normalTexture: 'normal', occlusionTexture: 'ao', emissiveTexture: 'emissive', metallicRoughnessTexture: 'metal-rough' };
  for (const t of root.listTextures()) {
    if (t === logo) continue;
    const users = t.listParents().filter((p) => p.propertyType === 'Material');
    const slots = [...new Set(users.flatMap((m) => materialSlots(m, t)))];
    const kebab = (str) => str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    let name;
    if (slots.includes('occlusionTexture') && users.length > 3) name = 'ao-baked-uv2';
    else if (isNearestSampled(t)) name = 'paint-flakes-normal';
    else if (users.length > 1) name = `${kebab(users[0].getName())}-and-${users.length - 1}-more-${short[slots[0]]}`;
    else name = `${kebab(users[0].getName())}-${short[slots[0]]}`;
    t.setName(name).setURI(`${name}.png`);
  }
}
