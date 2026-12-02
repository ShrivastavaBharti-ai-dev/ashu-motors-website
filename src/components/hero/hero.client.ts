/**
 * OWNER: A2. Lazy 3D loader for the hero "wash cycle".
 *
 * - Never imports three statically: ./scene is a dynamic import() fetched on the first
 *   scroll / wheel / pointer / touch / key event, or 3 s after `load` on (pointer: fine).
 * - Device gate: no WebGL2, deviceMemory < 4, hardwareConcurrency < 4, Save-Data, reduced
 *   motion or ?lite=1 -> stay on the posters: dusty until the rinse stage, then the clean,
 *   shiny one fades in, so the stage list and the picture always agree. Same if 3D fails.
 * - No WebGL context is created at page load (that can stall the main thread for seconds on
 *   software GL); the renderer makes the real one in start(), after the first interaction.
 * - Events: ashu:3d-progress {progress}, ashu:3d-ready, ashu:3d-failed {reason}.
 *   On ready, [data-hero] gets .is-3d and CSS cross-fades poster -> canvas.
 * - URL flags: ?poster=1&p=0|1&theme=dark|light&w=&h= (poster capture), ?lite=1, ?debug=1.
 */
import { heroState, deriveState, type HeroState, type Theme } from './hero-state';
import { reducedMotion } from '../../lib/gsap';

type Nav = Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };

const hero = document.querySelector<HTMLElement>('[data-hero]');
const canvas = hero?.querySelector<HTMLCanvasElement>('[data-hero-canvas]') ?? null;
const posters = hero ? [...hero.querySelectorAll<HTMLElement>('[data-hero-poster]')] : [];
const query = new URLSearchParams(location.search);
const debug = query.get('debug') === '1';
const posterMode = query.get('poster') === '1';

const emit = (name: string, detail?: unknown) => window.dispatchEvent(new CustomEvent(name, { detail }));
const failed = (reason: string) => emit('ashu:3d-failed', { reason });

/**
 * Lite path and fallbacks (no 3D): the wash cycle in two frames. A copy of the poster with the
 * clean, shiny end-state images sits over the dusty one and fades in from the rinse stage on
 * (.hero.is-clean, see WashCycle.astro). Reduced motion lands on stage 3, so it shows clean.
 */
let posterCycleOn = false;
function posterCycle(): void {
  if (posterCycleOn || !hero) return;
  posterCycleOn = true;
  for (const poster of posters) {
    const clean = poster.cloneNode(true) as HTMLElement;
    clean.removeAttribute('data-hero-poster');
    clean.classList.add('hero-poster--clean');
    const source = clean.querySelector('source');
    const img = clean.querySelector('img');
    if (source && poster.dataset.p1Tall) source.srcset = poster.dataset.p1Tall;
    if (img && poster.dataset.p1Wide) { img.removeAttribute('fetchpriority'); img.src = poster.dataset.p1Wide; }
    poster.after(clean);
  }
  const sync = (stage: number) => hero.classList.toggle('is-clean', stage >= 2);
  sync((window.__ashuHero ?? heroState).stage);
  window.addEventListener('ashu:stage', (e) => sync(Number(e.detail?.stage) || 0));
}

/** The poster image actually on screen (its CSS object-position is the crop the camera matches). */
const visiblePosterImg = (): HTMLImageElement | null =>
  posters.map((p) => p.querySelector('img')).find((img) => img && img.offsetParent !== null) ??
  posters[0]?.querySelector('img') ?? null;

/** Why this device should stay on the poster, or null to go 3D. */
function liteCause(): string | null {
  const nav = navigator as Nav;
  if (query.get('lite') === '1') return 'flag';
  if (reducedMotion()) return 'reduced-motion';
  if (nav.connection?.saveData) return 'save-data';
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory < 4) return 'device-memory';
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency < 4) return 'cpu-cores';
  // Feature test only: creating a context here would block the main thread during load.
  if (!('WebGL2RenderingContext' in window)) return 'no-webgl2';
  return null;
}

const isPhone = (): boolean =>
  matchMedia('(max-width: 760px)').matches ||
  (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600);

/** Poster capture: freeze the state at ?p and the theme at ?theme. */
function posterState(): HeroState {
  const theme: Theme = query.get('theme') === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  const p = Math.min(1, Math.max(0, parseFloat(query.get('p') ?? '0') || 0));
  return deriveState(p, { ...heroState, theme, paint: heroState.paint });
}

let started = false;
async function start(): Promise<void> {
  if (started || !hero || !canvas) return;
  started = true;
  const state = posterMode ? posterState() : (window.__ashuHero ?? heroState);
  try {
    emit('ashu:3d-progress', { progress: 0.03 });
    const { createHeroScene } = await import('./scene/index');
    emit('ashu:3d-progress', { progress: 0.08 });
    const w = parseInt(query.get('w') ?? '', 10), h = parseInt(query.get('h') ?? '', 10);
    const scene = await createHeroScene({
      canvas,
      root: hero,
      posterImg: visiblePosterImg(),
      state,
      derive: deriveState,
      modelUrl: `${import.meta.env.BASE_URL.replace(/\/?$/, '/')}models/car.glb`,
      phone: !posterMode && isPhone(),
      posterSize: posterMode ? { w: w > 0 ? w : 1920, h: h > 0 ? h : 1080 } : null,
      debug,
      onProgress: (progress) => emit('ashu:3d-progress', { progress }),
      onContextLost: () => {
        hero.classList.remove('is-3d');
        posterCycle();
        failed('context-lost');
      },
    });
    hero.classList.add('is-3d');
    emit('ashu:3d-ready');
    if (debug || posterMode) (window as Window & { __ashu3d?: unknown }).__ashu3d = scene;
    if (posterMode) {
      // Two frames later the canvas is composited: tell the capture script it can read it.
      requestAnimationFrame(() => requestAnimationFrame(() => { document.documentElement.dataset.ready = '1'; }));
    }
  } catch (err) {
    // No WebGL2 context after all, the model failed to load, or anything else: posters it is.
    hero.classList.remove('is-3d');
    posterCycle();
    if (debug) console.warn('[ashu-3d] failed', err);
    failed('error');
  }
}

function arm(): void {
  if (!hero || !canvas) return;
  if (posterMode) { start(); return; }

  const cause = liteCause();
  if (cause) {
    posterCycle();
    if (debug) console.info('[ashu-3d] lite:', cause);
    failed('lite');
    return;
  }

  const events = ['scroll', 'wheel', 'pointermove', 'pointerdown', 'touchstart', 'keydown'] as const;
  let timer = 0;
  const go = () => {
    for (const e of events) window.removeEventListener(e, go);
    clearTimeout(timer);
    start();
  };
  for (const e of events) window.addEventListener(e, go, { passive: true, once: true });
  if (matchMedia('(pointer: fine)').matches) {
    const later = () => { timer = window.setTimeout(go, 3000); };
    if (document.readyState === 'complete') later();
    else window.addEventListener('load', later, { once: true });
  }
}

arm();
