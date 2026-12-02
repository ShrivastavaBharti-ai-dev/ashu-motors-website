/**
 * Image-based lighting for both themes, generated on the GPU (no HDR download) and cached.
 * - dark  "Night bay": a black wash bay with overhead gantry strip lights and dim side panels,
 *   which paint crisp streak reflections along the clearcoat.
 * - light "Showroom": three's RoomEnvironment.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Theme } from '../hero-state';

function nightBay(): THREE.Scene {
  const scene = new THREE.Scene();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const add = (mat: THREE.Material, pos: [number, number, number], size: [number, number, number]) => {
    const m = new THREE.Mesh(box, mat);
    m.position.set(...pos);
    m.scale.set(...size);
    scene.add(m);
  };
  const lamp = (i: number, tint = 0xffffff) => new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(i) });

  // Room: near-black walls, a faintly lit floor so lower panels are not pure void.
  add(new THREE.MeshBasicMaterial({ color: 0x050608, side: THREE.BackSide }), [0, 6, 0], [40, 14, 40]);
  add(new THREE.MeshBasicMaterial({ color: 0x15171c }), [0, -0.9, 0], [40, 0.1, 40]);

  // Gantry: three long strips running nose to tail, plus two cross bars.
  for (const x of [-2.2, 0, 2.2]) add(lamp(5.5), [x, 5.6, 0], [0.32, 0.06, 13]);
  for (const z of [-4.5, 4.5]) add(lamp(3.2), [0, 5.4, z], [7, 0.06, 0.28]);

  // Side panels: the classic studio "horizon" band along the doors.
  for (const x of [-7.5, 7.5]) add(lamp(1.35, 0xdfe6f2), [x, 1.6, 0], [0.1, 1.4, 11]);
  // A soft key in front-left (behind the camera) so the nose is not black.
  add(lamp(0.9, 0xe9eef7), [7, 2.8, 8], [5, 3, 0.1]);
  // Warm rim from behind, very low, picks out the tail.
  add(lamp(0.55, 0xffd9c2), [-4, 1.2, -9], [6, 1.2, 0.1]);
  return scene;
}

export class Environments {
  private pmrem: THREE.PMREMGenerator;
  private cache = new Map<Theme, THREE.WebGLCubeRenderTarget>();

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  get(theme: Theme): THREE.Texture {
    let target = this.cache.get(theme);
    if (!target) {
      if (theme === 'dark') {
        const s = nightBay();
        target = this.pmrem.fromScene(s, 0, 0.1, 60);
        s.traverse((o) => {
          if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
        });
      } else {
        const room = new RoomEnvironment();
        target = this.pmrem.fromScene(room, 0.04);
        room.dispose();
      }
      this.cache.set(theme, target);
    }
    return target.texture;
  }

  dispose(): void {
    for (const t of this.cache.values()) t.dispose();
    this.cache.clear();
    this.pmrem.dispose();
  }
}
