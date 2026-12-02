/**
 * Hero "wash cycle" scene: Dust -> Snow foam -> Rinse -> Shine, scrubbed by heroState.p.
 * Loaded only through dynamic import() from hero.client.ts. WebGLRenderer only (onBeforeCompile).
 */
import * as THREE from 'three';
import type { HeroState, Theme } from '../hero-state';
import { Environments } from './environment';
import { createWashUniforms, loadCar, buildCar } from './car';
import { createFoam, Bubbles, Gantry, Floor, Sparkles } from './effects';
import { frame, type Viewport } from './framing';

export interface SceneOptions {
  canvas: HTMLCanvasElement;
  /** [data-hero]: rendering pauses while it is off-screen */
  root: HTMLElement;
  /** the poster <img>, whose CSS object-position the camera crop must match */
  posterImg: HTMLImageElement | null;
  /** live heroState (or a frozen copy in poster mode); read every frame */
  state: HeroState;
  derive: (p: number, into: HeroState) => HeroState;
  modelUrl: string;
  phone: boolean;
  /** poster capture: fixed drawing-buffer size, no smoothing, no parallax */
  posterSize: { w: number; h: number } | null;
  debug: boolean;
  onProgress: (fraction: number) => void;
  onContextLost: () => void;
}

export interface HeroScene {
  info(): { calls: number; triangles: number; meshes: number; p: number };
  dispose(): void;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export async function createHeroScene(o: SceneOptions): Promise<HeroScene> {
  const { canvas, state, phone } = o;
  const poster = o.posterSize;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    premultipliedAlpha: true,
    antialias: !phone || !!poster,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: !!poster,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Neutral keeps the paint hue true (ACES pushes reds toward orange).
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  // A little direct light so matte dust and white foam read in the dark bay (no shadows, no draws).
  const hemi = new THREE.HemisphereLight(0xa9b2c3, 0x14161a, 0.5);
  const key = new THREE.DirectionalLight(0xffffff, 1);
  key.position.set(4, 7, 6);
  scene.add(hemi, key);
  const U = createWashUniforms();
  const envs = new Environments(renderer);

  // ---- load
  const manager = new THREE.LoadingManager();
  let bytes = 0;
  manager.onProgress = (_url, loaded, total) => o.onProgress(0.08 + 0.78 * Math.max(bytes, loaded / Math.max(1, total)));
  const root = await loadCar(o.modelUrl, manager, (f) => {
    bytes = f;
    o.onProgress(0.08 + 0.78 * f);
  });
  const car = buildCar(root, U, state.paint, phone);
  scene.add(car.group);

  const foam = createFoam(car.skin, U);
  const bubbles = new Bubbles(phone ? 40 : 120);
  const gantry = new Gantry(U, phone ? 1200 : 2900);
  const floor = new Floor();
  const sparkles = new Sparkles(car.glints);
  scene.add(floor.mesh, foam, bubbles.mesh, gantry.group, sparkles.points);
  o.onProgress(0.9);

  // ---- theme
  let theme: Theme = state.theme;
  const applyTheme = (t: Theme) => {
    theme = t;
    const light = t === 'light';
    scene.environment = envs.get(t);
    renderer.toneMappingExposure = light ? 0.95 : 1.05;
    hemi.intensity = light ? 0.25 : 0.55;
    key.intensity = light ? 0.6 : 1.1;
    U.uFoamGlow.value = light ? 0.05 : 0.34;
    U.uShineCol.value.setScalar(light ? 24 : 36);
    bubbles.setTheme(light);
    gantry.setTheme(light);
    floor.setTheme(light);
    sparkles.setTheme(light);
  };
  applyTheme(theme);

  // ---- size and framing
  const vp: Viewport = { w: 1, h: 1, orient: 'wide', posX: 0.5, posY: 0.6 };
  const tallQuery = matchMedia('(max-aspect-ratio: 4/5)');
  const readViewport = () => {
    if (poster) {
      Object.assign(vp, { w: poster.w, h: poster.h, orient: poster.w / poster.h <= 0.8 ? 'tall' : 'wide', posX: 0.5, posY: 0.5 });
      renderer.setPixelRatio(1);
      renderer.setSize(poster.w, poster.h, false);
    } else {
      const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
      const pos = o.posterImg ? getComputedStyle(o.posterImg).objectPosition.split(' ') : [];
      const pct = (s: string | undefined, d: number) => (s && s.endsWith('%') ? parseFloat(s) / 100 : d);
      Object.assign(vp, { w, h, orient: tallQuery.matches ? 'tall' : 'wide', posX: pct(pos[0], 0.5), posY: pct(pos[1], 0.6) });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2));
      renderer.setSize(w, h, false);
    }
  };
  readViewport();

  // ---- per-frame state
  const local: HeroState = { ...state };
  let sp = state.p;
  let time = poster ? 2.4 : 0;
  let lastChange = 0;
  const paintNow = new THREE.Color(state.paint);
  const paintTarget = new THREE.Color();
  const par = { x: 0, y: 0 }, parTarget = { x: 0, y: 0 };
  let dirty = true;

  const update = (): boolean => {
    o.derive(sp, local);
    const { foam: fa, sweep, shine } = local;
    U.uTime.value = time;
    U.uFoam.value = fa;
    U.uSweep.value = sweep;
    // Shine: the light bars travel nose to tail, then rest on the rear haunch as a softer glint.
    U.uShinePos.value = 0.82 * smooth(0, 1, shine);
    U.uShine.value = smooth(0.0, 0.1, shine) * (1 - 0.45 * smooth(0.8, 1, shine));

    foam.visible = fa > 0.001 && sweep < 0.999;
    const live = poster ? 1 : 1 - smooth(1.5, 3, time - lastChange);
    const bubblesOn = bubbles.update(time, fa, sweep, sp);
    bubbles.mesh.visible = bubblesOn;
    const gantryOn = gantry.update(U, time, sp, sweep);
    sparkles.update(time, shine, live);

    floor.mat.uniforms.uWet.value = smooth(0.46, 0.62, sp) * (1 - 0.6 * smooth(0.8, 1, sp));
    floor.mat.uniforms.uPaint.value.copy(paintNow);
    car.paint.color.copy(paintNow);
    const lamp = 0.06 + 0.94 * smooth(0.8, 0.97, sp);
    for (const l of car.lamps) l.mat.emissiveIntensity = l.base * lamp;

    frame(camera, vp, sp, par);
    const bufH = renderer.getDrawingBufferSize(_size).y;
    gantry.setPixelScale(camera.projectionMatrix.elements[5] * bufH * 0.5);
    sparkles.setSize(Math.min(140, Math.max(36, bufH * 0.075)));
    // Rising bubbles and spray keep moving while the visitor scrolls, then hold still once the
    // page has been idle for 5 s (no endless loop over the hero, WCAG 2.2.2). Any change wakes them.
    const settled = !poster && time - lastChange > 5;
    return ((bubblesOn || gantryOn) && !settled) || live > 0.001;
  };
  const _size = new THREE.Vector2();

  // ---- compile everything up front (hidden objects too) so no shader compiles mid-scroll
  update();
  const shown = new Map<THREE.Object3D, boolean>();
  scene.traverse((obj) => { shown.set(obj, obj.visible); obj.visible = true; });
  // Warm the other theme's environment too: same PMREM size, so the programs are shared.
  envs.get(theme === 'dark' ? 'light' : 'dark');
  // compileAsync only helps with KHR_parallel_shader_compile (and warns without it).
  if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
  else renderer.compile(scene, camera);
  for (const [obj, v] of shown) obj.visible = v;
  o.onProgress(0.97);

  const render = () => {
    renderer.render(scene, camera);
    dirty = false;
  };
  update();
  render();
  o.onProgress(1);

  const info = () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    meshes: car.meshCount,
    p: sp,
  });
  if (o.debug) console.info('[ashu-3d] first frame', info(), renderer.info.memory);

  // ---- loop (live mode only)
  let raf = 0;
  let onScreen = true;
  let last = performance.now();
  let lastStage = local.stage;
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; wake(); }, { rootMargin: '80px' });
  const ro = new ResizeObserver(() => { readViewport(); dirty = true; wake(); });
  const onVis = () => wake();
  const onPointer = (e: PointerEvent) => {
    parTarget.x = (e.clientX / window.innerWidth - 0.5) * -5;
    parTarget.y = (e.clientY / window.innerHeight - 0.5) * 2.5;
    wake();
  };
  const fine = matchMedia('(pointer: fine)').matches;

  function tick(now: number) {
    raf = 0;
    if (!onScreen || document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;

    let changed = dirty;
    const dp = state.p - sp;
    if (Math.abs(dp) > 0.0002) { sp += dp * (1 - Math.exp(-dt * 7)); changed = true; } else sp = state.p;
    paintTarget.set(state.paint);
    const dc = Math.abs(paintTarget.r - paintNow.r) + Math.abs(paintTarget.g - paintNow.g) + Math.abs(paintTarget.b - paintNow.b);
    if (dc > 0.002) { paintNow.lerp(paintTarget, 1 - Math.exp(-dt * 5)); changed = true; } else paintNow.copy(paintTarget);
    if (state.theme !== theme) { applyTheme(state.theme); changed = true; }
    const kp = 1 - Math.exp(-dt * 3);
    const dx = parTarget.x - par.x, dy = parTarget.y - par.y;
    if (Math.abs(dx) + Math.abs(dy) > 0.01) { par.x += dx * kp; par.y += dy * kp; changed = true; }
    if (changed) lastChange = time;

    const animating = update();
    if (changed || animating) render();
    if (o.debug && local.stage !== lastStage) { lastStage = local.stage; console.info('[ashu-3d]', info()); }
    if (changed || animating) raf = requestAnimationFrame(tick);
  }
  function wake() {
    if (poster || raf || !onScreen || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  const lost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(raf);
    raf = 0;
    o.onContextLost();
  };
  canvas.addEventListener('webglcontextlost', lost);

  // Scroll, theme and paint changes arrive through state: poll by waking on the events that move them.
  const wakeEvents = ['scroll', 'ashu:theme', 'ashu:paint', 'ashu:stage'] as const;
  if (!poster) {
    io.observe(o.root);
    ro.observe(canvas);
    document.addEventListener('visibilitychange', onVis);
    for (const ev of wakeEvents) window.addEventListener(ev, wake, { passive: true });
    if (fine) window.addEventListener('pointermove', onPointer, { passive: true });
    wake();
  }

  return {
    info,
    dispose() {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      for (const ev of wakeEvents) window.removeEventListener(ev, wake);
      window.removeEventListener('pointermove', onPointer);
      canvas.removeEventListener('webglcontextlost', lost);
      envs.dispose();
      scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
        for (const mat of mats) mat.dispose();
      });
      renderer.dispose();
    },
  };
}
