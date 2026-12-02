# Hero car asset notes (`public/models/car.glb`)

For A2 (3D scene). Everything below was measured on the committed file in three r187 (GLTFLoader + MeshoptDecoder, RoomEnvironment), not copied from the source README.

| | |
|---|---|
| File | `public/models/car.glb` |
| Size | **2.73 MB** (2,726,748 bytes), down from 11.78 MB (11,778,688 bytes) |
| sha256 | `5e2cc1871a107259d17b5fdf563d8d5f8c018e889d1b87eaea53a75d915c71d1` (the script is deterministic) |
| Contents | 97 glTF meshes (109 three.js `Mesh` objects), 23 materials, 12 WebP textures, 213,347 triangles |
| Required extensions | `EXT_meshopt_compression`, `KHR_mesh_quantization`, `EXT_texture_webp` |
| Other extensions | `KHR_materials_clearcoat`, `KHR_materials_emissive_strength`, `KHR_materials_transmission`, `KHR_texture_transform` |
| Validator | 0 errors, 0 warnings (one info line: the validator cannot inspect meshopt) |

## 1. Source and licence

- **Source:** Khronos glTF-Sample-Assets, "Car Concept":
  https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept
  (GLB: `Models/CarConcept/glTF-Binary/CarConcept.glb`, git blob `c0f38c989a78cc4ba63253b5338705e0afb0142f`, 11,778,688 bytes).
- **Licence:** CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/) for the model and textures. Its `LICENSE.md` and `metadata.json` say:
  - artist Eric Chadwick, owner Darmstadt Graphics Group GmbH, 2024;
  - the Khronos logo and the 3D Commerce logo are Khronos trademarks under `LicenseRef-LegalMark-Khronos`, which says "there is no right to use the Mark in any other context". So **every logo was removed** (section 3).
- **Attribution line to show on the site.** CC BY requires credit plus a note that the work was changed:
  > 3D car: "Car Concept" by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, CC BY 4.0, modified (logos removed, plate replaced, compressed).
- The same credit is stored in the file's `asset.copyright`.
- Never commit the original GLB. The repo has only the script and the output.

## 2. Rebuild

```sh
# download (data only; nothing in it is executed)
curl -L --create-dirs -o /tmp/carconcept/CarConcept.glb \
  https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb
node scripts/compress-car.mjs /tmp/carconcept/CarConcept.glb public/models/car.glb
```

The script refuses any input that lacks CarConcept's material names. It prints the before and after sizes and lists every texture. The one repeated warning, `quantize: Skipping TEXCOORD_0; out of [0,1] range (x15)`, is expected: those UV sets stay float32, about 23 KB in all.

## 3. What changed from the source

1. **Variants dropped.** `KHR_materials_variants` is gone, along with the six alternate materials (Pearl and Graphite paint, Pearl and Graphite interior) and their iridescence texture. The default Carmine assignment stays. Paint colour is set in code.
2. **Logos removed:**
   - Khronos plate texture → a generated **"ASHU MOTORS"** plate: black, light lettering, thin `#C8102E` border, 512×128 like the original. The letters are vector strokes, so the result doesn't depend on installed fonts.
   - The same Khronos texture was also wired as **emissive** on Panel, Hardware, Mirror, Brake, Rim1 and Rim2.
     - Their UVs sample only its black margin (max texel 4/255), so they emitted no visible light.
     - The exception was the steering-wheel emblem (`InteriorSteeringEmblem`, material Hardware), which showed a glowing Khronos swirl.
     - Those emissive links are removed (emissive set to 0). The emblem is now a plain metal cap.
   - Tyre sidewall colour map: it was one flat grey plus the Khronos and 3D Commerce logos. Replaced by a plain grey `baseColorFactor` (sRGB 29,29,29).
   - Tyre sidewall normal map: the two embossed logos are flattened. The edge ring under the 3D Commerce swoosh is rebuilt from a clean stretch of the same ring. Generic tyre markings stay ("245/45R17 95Y", treadwear, DOT code, "OUTSIDE").
3. **Names added** (none existed before):
   - material #2 is now `Panel` (named after the source README's material index list);
   - tyre nodes are `Wheel{FrontL,FrontR,RearL,RearR}Tire`;
   - unnamed meshes take their node's name.
4. **Panel Sides:** its normal map had scale 0 (no visible effect), so it was dropped.
5. **Textures:**
   - all resized to at most 1024 px (only the 2048 px AO map changed) and stored as WebP;
   - quality 90 for normal maps, 82 for the rest;
   - lossless for the paint-flake map, which is per-pixel noise sampled with NEAREST.
6. **Geometry:**
   - meshopt-compressed (`level: medium`) with quantization: positions 14 bits per mesh, UVs 14 bits;
   - normals stay at **10 bits on glossy surfaces** (Paint 1/2 Carmine, Glass, Rim2, Mirror). An A/B test with 8-bit octahedral normals showed blotchy streaks in clearcoat highlights;
   - every other normal, and all tangents, use 8 bits.
7. **Not done, on purpose:** no join, flatten, palette, instancing or simplification. Meshes, materials and names stay separate.

## 4. Axes, units, bounds (world space after load, metres)

- **Up:** +Y.
- **Nose (forward):** **+Z** (headlights at z = +2.18; tail lights at z = −1.57; plate at z = −1.90).
- The car's **left** side (driver's left, facing forward) is **+X**.
- **Ground:** **y = 0**. Tyre bottoms sit at −0.0002 (left) and +0.0012 (right).
- The root node `BodyUnderside` carries a Z-up → Y-up matrix. Inside it, the local frame is Z-up: local +Z is world +Y, and local +Y is world −Z.

| Box | min | max | size |
|---|---|---|---|
| Whole car (precise, from vertices) | (−1.2714, −0.0002, −1.9403) | (1.2709, 1.1486, 2.4172) | 2.542 × 1.149 × 4.358 |
| Centre of the box | (−0.0002, 0.5742, 0.2385) | | |
| `Paint 1 Carmine` (body colour) | (−1.169, 0.1089, −1.9403) | (1.169, 1.1427, 2.4172) | |
| `Paint 2 Carmine` (dark accent) | (−1.1663, 0.1078, −1.9379) | (1.1663, 1.1486, 2.3986) | |
| `Glass` | (−0.9348, 0.8149, −1.6287) | (0.9348, 1.1432, 1.6796) | |

**Dirt, foam and rinse masks:**
- Positions are **quantized** (int16 with per-node dequantization scales), so object-space `position` values are not metres.
- Compute masks from `(modelMatrix * vec4(position, 1.0)).xyz` (world space) and the boxes above.
- Rinse sweep, front (0) to back (1): `s = (2.4172 - worldPos.z) / 4.3575`.

## 5. Wheels

| Wheel node | Centre (world) | Tyre radius | Steer |
|---|---|---|---|
| `WheelFrontL` | (0.9755, 0.3838, 1.4857) | 0.384 | 30° to the car's right |
| `WheelFrontR` | (−0.9767, 0.3838, 1.4840) | 0.383 | 30° to the car's right |
| `WheelRearL` | (0.9825, 0.3838, −1.3141) | 0.384 | 0 |
| `WheelRearR` | (−0.9817, 0.3838, −1.3141) | 0.383 | 0 |

- Wheelbase 2.80 m, track about 1.96 m. Tyre width 0.28 m.
- Each wheel node's **origin is the wheel centre**, and its **local +X is the axle**.
- The authored pose has the **front wheels steered 30°**: their axle points at world (0.866, 0, 0.5). That shows off the rim face in a front-left 3/4 view. To park them straight (tested, axle becomes exactly world +X):
  ```js
  const UP_IN_BODY = new THREE.Vector3(0, 0, 1); // BodyUnderside is Z-up: its local +Z is world +Y
  for (const n of ['WheelFrontL', 'WheelFrontR'])
    car.getObjectByName(n).quaternion.premultiply(
      new THREE.Quaternion().setFromAxisAngle(UP_IN_BODY, THREE.MathUtils.degToRad(30)));
  ```
- **Spinning:** the red brake calipers (`Wheel*BrakePad`) are children of the wheel nodes, so don't rotate the wheel node itself. Put rim, tyre and disc under a pivot instead:
  ```js
  for (const n of ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR']) {
    const wheel = car.getObjectByName(n), spin = new THREE.Object3D();
    for (const c of [...wheel.children]) if (!c.name.endsWith('BrakePad')) spin.add(c);
    wheel.add(spin);           // later: spin.rotation.x += angle  (positive = rolling forward)
  }
  ```
  Tested at 37°: rim vertices kept their distance to the axle (0 mm change), the caliper didn't move, and the tyre centre stayed put.
  - Don't rotate `Wheel*Rim` or `Wheel*Tire` directly. Quantization put their origin at the mesh's box centre, which for the 5-spoke rim is off the axle.

## 6. Hierarchy as loaded by three (names are what `getObjectByName` finds)

Notes on names:
- GLTFLoader turns spaces into `_`: the plate is `License_Plate`.
- Quantization moved meshes off parent nodes into children named `<Parent>Mesh` (e.g. the hood panel is `BodyHoodMesh` under `BodyHood`).
- Two-primitive meshes load as a `Group` with `_1` and `_2` children.

```
BodyUnderside (root, Z-up→Y-up)          BodyUndersideMesh [Mechanical]
  BodyWindshield [Glass]  BodyWindshieldGasket/Wipers/WipersBase [Panel]  Engine [Mechanical]
  InteriorCage/Floor/Pillar/SeatsFrame1/SeatsFrame2/SteeringBase/SteeringDashColumn [Panel]
  InteriorDashMid [Interior 1]  InteriorDashSides, InteriorSeatsColor1 [Interior 3 Carmine]
  InteriorFloormats, InteriorPedalAccel, InteriorPedalBrake [Floormat]  InteriorSeatsColor2 [Interior 2]
  InteriorMid {_1,_2 [Panel Sides]}  InteriorPedalAccelArm/BrakeArm, InteriorSteeringHandleL/R [Hardware]
  InteriorSteeringCylinder → InteriorSteeringEmblem [Hardware], InteriorSteeringWheel01 [Interior 3 Carmine],
                             InteriorSteeringWheel02/03 [Interior 1], InteriorSteeringWheel04, InteriorSteeringCylinderMesh [Panel]
  InteriorSteeringDash [Dashboard]  License_Plate [License]  BodyRoofPanel, BodyPanelsColor2 [Paint 2 Carmine]
  BodyPillars [Paint 1 Carmine]  Axles [Mechanical]
  BodyRearPanelsColor1 (hatch pivot) → BodyRearPanelsColor1Mesh [Paint 1], BodyRearwindow, BodyWindowsRearSides [Glass],
        BodyTaillights [Brakelight], BodyTurnsignalsRear [Signallight], BodyTaillightsPanels, InteriorRearHatch [Panel],
        InteriorRearPanels {_1 [Mechanical], _2 [Interior 1]}
  BodyHood (hood pivot) → BodyHoodMesh [Paint 1], BodyHoodTopgrill [Paint 2], BodyHeadlights [Headlight],
        BodyHoodInterior01/02, BodyHoodUnder [Panel]
  BodyDoorLColor1 / BodyDoorRColor1 (door pivots) → BodyDoor{L,R}Color1Mesh, BodyDoor{L,R}MirrorColor1 [Paint 1],
        BodyDoor{L,R}Color2, BodyDoor{L,R}Handle02, BodyDoor{L,R}MirrorColor2 [Paint 2], BodyDoor{L,R}Mirror [Mirror],
        BodyDoor{L,R}Window [Glass], BodyDoor{L,R}WindowGasket, BodyDoor{L,R}Handle01 [Panel],
        InteriorDoor{L,R}01 {_1 [Mechanical], _2 [Interior 1]}, InteriorDoor{L,R}02 [Interior 1],
        InteriorDoor{L,R}03/04/05 [Interior 3 Carmine], InteriorDoor{L,R}06 [Hardware]
  WheelFrontL/FrontR/RearL/RearR → Wheel*Rim {_1 [Rim2], _2 [Rim1]}, Wheel*BrakeDisc [Disc],
        Wheel*BrakePad [Brake], Wheel*Tire {_1 [Tireside], _2 [Tiretread]}
```

## 7. Materials and their roles (match on `material.name`, which survives loading)

| Role | Material | three type, key values | Meshes, triangles |
|---|---|---|---|
| **Body paint (override this one with `ashu:paint`)** | `Paint 1 Carmine` | Physical; colour #d50000, metalness 1, roughness 0.25, clearcoat 1; flake normal map (repeat 30, normalScale 0.3); double-sided | 7, 38.3k: hood, rear panels, pillars, door skins, mirror caps |
| Two-tone accent (dark graphite) | `Paint 2 Carmine` | Physical; colour #373737, metalness 1, roughness 0.3, clearcoat 0.25; same flakes rotated; double-sided | 9, 24.2k: roof, lower body sides, hood top grille, lower doors, door handles, mirror bases |
| Glass | `Glass` | Physical; **transmission 1**, roughness 0, double-sided | 5, 9.9k |
| Tyres | `Tireside`, `Tiretread` | Standard; #1d1d1d / #181818, normal maps | 4 + 4 |
| Rims | `Rim2` (chrome star centre), `Rim1` (black spokes) | Standard; Rim2 metalness 1 roughness 0.049; Rim1 #030303 | 4 + 4, 48.7k |
| Brakes | `Brake` (red calipers), `Disc` (drilled discs) | Standard; Brake #d30000 metallic | 4 + 4 |
| Lights | `Headlight` (emissive #c2dfff ×10), `Brakelight` (#da0000 ×2), `Signallight` (#e7a000 ×2) | Standard, emissive strength from `KHR_materials_emissive_strength` | 1 each |
| Plate | `License` | Standard; the ASHU MOTORS map; roughness 0.8 | `License_Plate`, rear only (no front plate in the model) |
| Black trim, gaskets, cage | `Panel` | Standard; #0a0a0a, roughness 0.8, double-sided | 21, 49.7k |
| Interior | `Interior 1`, `Interior 2`, `Interior 3 Carmine` (red seats and trim), `Floormat`, `Panel Sides`, `Dashboard` (orange instrument-cluster emissive) | Standard | about 25 meshes |
| Metal bits | `Hardware` (pedal arms, handles, steering emblem), `Mechanical` (underside, engine, axles), `Mirror` (mirror glass, roughness 0) | Standard | |

**AO channel:**
- Every material except the lights and Glass has the baked AO map (`ao-baked-uv2`, intensity 0.85; 0 on the two paints).
- Prune renumbered the UV sets, so AO reads `uv1` on some materials and `uv` (channel 0) on Panel, Panel Sides, Hardware, Mirror, Brake, Rim1 and Rim2.
- If you swap a material, copy `aoMap` **with** `aoMap.channel` from the original.

## 8. Textures (all WebP, embedded)

| Name | Size | Used by |
|---|---|---|
| `ao-baked-uv2` | 1024² | AO for 19 materials |
| `ashu-motors-plate` | 512×128 | License (base colour) |
| `paint-flakes-normal` | 128² (lossless, NEAREST mag filter) | Paint 1 and Paint 2 normal |
| `tireside-normal` | 1024² | Tireside normal (logos removed) |
| `tiretread-normal` | 512×128 | Tiretread normal |
| `mechanical-normal`, `mechanical-metal-rough` | 512² | Mechanical |
| `dashboard-emissive` | 1024×256 | Dashboard (gauges with fuel, rpm, speed and temperature) |
| `disc-color`, `disc-normal` | 128² | Disc |
| `interior-1-and-2-more-normal` | 64×32 | Interior 1, Floormat, Interior 3 Carmine |
| `interior-2-normal` | 32² | Interior 2 |

Estimated GPU memory, mipmapped: about 16 MB.

## 9. Loading

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/car.glb');
```

- No Draco and no KTX2 loader needed.
- WebP is required: every target browser supports it.
- Load and parse took 0.8–1.5 s in headless SwiftShader (CPU), from a local server.

## 10. Cameras (tested in the harness)

All framings look at (0, 0.474, 0.239), which is the box centre lowered 0.1 m. Distances are measured from that point. The 3/4 direction is the unit vector (0.60, 0.19, 0.78): front-left, slightly above.

| Framing | Camera | Result |
|---|---|---|
| Desktop 1440×900, front-left 3/4 | fov 35°, **6 m** | car fills about 67% of the width |
| Desktop wider | fov 35°, about 7 m | about 58% |
| Phone 390×844 portrait, same direction | fov 45°, **12.5 m** | about 83% of the width; 11 m touches the edges |
| Side, plate and tyre close-ups | 8.5 m side; 0.9 m behind the plate; 1.6 m off a tyre | used for the checks below |

For any viewport: `hfov = 2·atan(tan(vfov/2)·aspect)`, and the distance to fit a 4.5 m 3/4 silhouette at fill f is `(4.5·f/2)/tan(hfov/2)`.

## 11. Performance and other things to know

- **Draw calls:**
  - With the source Glass (transmission), three renders the opaque scene twice. The hero view takes **220 calls**, against **105** with the glass hidden; both counts include one call for the harness ground plane.
  - Without glass, that is 104 car meshes and 104 draws.
  - The plan's budget is ≤ 60.
  - Suggested fixes:
    1. Replace `Glass` with a non-transmissive `MeshPhysicalMaterial` (`transparent`, low `opacity`, `envMapIntensity`). This removes the second pass.
    2. Merge static meshes per material at runtime (`BufferGeometryUtils.mergeGeometries` after baking world matrices; keep wheels and calipers apart). That gives about 19 static draws plus 4 wheels × 5.
    3. On phones, consider hiding interior parts that aren't visible behind the tinted glass.
- **Triangles:** 213k. The heaviest are Panel 50k, Rim1 40k, Paint 1 38k and Paint 2 24k.
- **Paint grain:**
  - The source's flake normal map (NEAREST filter, 30× repeat) reads as coarse sparkle at hero distance.
  - For a smooth "Shine" clearcoat, set `normalMap = null` or lower `normalScale` on the paint.
  - The geometry's 10-bit normals give clean reflections (A/B in the verification folder).
- **Paint 2 is not red:** it's a dark graphite two-tone. Decide whether `ashu:paint` tints it as well; the default keeps it dark.
- **Pivots:** doors, hood and rear hatch have pivots (they can open), though nothing needs that.
- **Front plate:** there isn't one.
- **Harness render settings** (all screenshots): `NeutralToneMapping`, `SRGBColorSpace` output, `RoomEnvironment` through PMREM (sigma 0.04), pixel ratio 1.

## 12. Verification (2026-12-03)

- **three r187 in real Chrome:**
  - `channel: 'chrome'`, headless, SwiftShader; GLTFLoader + MeshoptDecoder via an import map; RoomEnvironment.
  - Views: hero, side, front, rear, top, plate, both tyres, cabin, emblem, paint; dark (#15171c) and light (#f4f6f8) backgrounds; desktop and phone framings.
  - **0 console errors or warnings from the page, three or the model.**
  - One harness message, Chrome's "GL Driver Message … GPU stall due to ReadPixels", shows up identically in a control run with **no model and no environment**. It's the headless compositor reading back the canvas, not the asset.
- **Logos:**
  - `gltf-transform inspect` lists 12 textures with no Khronos or 3D Commerce names.
  - Every texture was decoded and checked by eye (contact sheet).
  - Before/after renders of the plate and the steering emblem confirm the removal.
- **Validator:** `gltf-transform validate` gives 0 errors and 0 warnings.
- **Screenshots** (session scratchpad, may be cleaned up): `/private/tmp/claude-501/-Users-harshmishra-Documents-Shivang/1ad463f5-2dd4-4e35-b115-2c72159dc39d/scratchpad/A1/`
  - `verify/car-hero-15171c.png` (main verification shot), `verify/car-hero-f4f6f8.png`, `verify/car-rear-f4f6f8.png`, `verify/car-plate-15171c.png`, `verify/car-tyre-15171c.png`, `verify/car-tyreR-15171c.png`, `verify/car-side-15171c.png`;
  - `verify/before-after-plate.png`, `verify/before-after-emblem.png`, `textures-contact-sheet.png`;
  - `cmp-smooth/sbs-paint.png` (8-bit vs 10-bit normals), `recipe/car-hero-15171c.png` (front wheels straightened);
  - `framing/desktop-1440x900-fov35-d6-dark.png`, `framing/phone-390x844-fov45-d12.5-dark.png`, `framing/phone-390x844-fov45-d11-light.png`;
  - `verify/car-report.json` (all numbers above).
