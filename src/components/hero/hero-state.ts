/**
 * Shared, framework-free state for the hero "wash cycle".
 * The scroll timeline writes it (created at startup, before any 3D loads).
 * The 3D scene (A2) and the stage UI (A3) only READ it, every frame or on 'ashu:stage'.
 *
 * Phases of p (0..1 over the sticky hero track):
 *   0.00–0.20  Dust   : dirty car, camera settles
 *   0.20–0.45  Foam   : foam coverage 0 -> 1
 *   0.45–0.70  Rinse  : sweep 0 -> 1 removes foam and dirt front to back
 *   0.70–1.00  Shine  : shine 0 -> 1 (clearcoat sweep, sparkles, camera to 3/4 view)
 */
import { ScrollTrigger, reducedMotion } from '../../lib/gsap';

export type Theme = 'light' | 'dark';

export interface HeroState {
  /** raw scroll progress through the hero track, 0..1 */
  p: number;
  /** 0 dust, 1 foam, 2 rinse, 3 shine */
  stage: 0 | 1 | 2 | 3;
  /** foam coverage 0..1 (rises in foam phase, stays 1 until the rinse sweep passes) */
  foam: number;
  /** rinse sweep position 0..1 along the car, front (0) to back (1) */
  sweep: number;
  /** shine amount 0..1 */
  shine: number;
  /** current paint hex (from the swatches) */
  paint: string;
  theme: Theme;
}

const seg = (p: number, a: number, b: number) => Math.min(1, Math.max(0, (p - a) / (b - a)));

export const STAGE_BOUNDS = [0, 0.2, 0.45, 0.7] as const;

export function deriveState(p: number, into: HeroState): HeroState {
  into.p = p;
  into.stage = p < 0.2 ? 0 : p < 0.45 ? 1 : p < 0.7 ? 2 : 3;
  into.foam = seg(p, 0.2, 0.42);
  into.sweep = seg(p, 0.45, 0.68);
  into.shine = seg(p, 0.7, 0.95);
  return into;
}

export const heroState: HeroState = deriveState(0, {
  p: 0, stage: 0, foam: 0, sweep: 0, shine: 0,
  paint: '#B3122A',
  theme: (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light') ? 'light' : 'dark',
});

declare global {
  interface Window { __ashuHero?: HeroState }
  interface WindowEventMap {
    'ashu:stage': CustomEvent<{ stage: number }>;
    'ashu:theme': CustomEvent<{ theme: Theme }>;
    'ashu:paint': CustomEvent<{ hex: string; id: string }>;
    'ashu:3d-progress': CustomEvent<{ progress: number }>;
    'ashu:3d-ready': CustomEvent<void>;
    'ashu:3d-failed': CustomEvent<{ reason: string }>;
    'ashu:motion-ready': CustomEvent<void>;
    /** price menu vehicle choice, followed by the booking builder */
    'ashu:vehicle': CustomEvent<{ id: string }>;
  }
}

/** Called once from WashCycle.astro. Reduced motion: jump straight to the clean, shiny end state. */
export function initHeroTimeline(track: HTMLElement): void {
  window.__ashuHero = heroState;
  window.addEventListener('ashu:theme', (e) => { heroState.theme = e.detail.theme; });
  window.addEventListener('ashu:paint', (e) => { heroState.paint = e.detail.hex; });

  const emitStage = (stage: number) =>
    window.dispatchEvent(new CustomEvent('ashu:stage', { detail: { stage } }));

  if (reducedMotion()) {
    deriveState(1, heroState);
    emitStage(heroState.stage);
    return;
  }

  let last = -1;
  ScrollTrigger.create({
    trigger: track,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      deriveState(self.progress, heroState);
      track.style.setProperty('--hero-p', self.progress.toFixed(4));
      if (heroState.stage !== last) { last = heroState.stage; emitStage(last); }
    },
    onRefresh: (self) => {
      deriveState(self.progress, heroState);
      if (heroState.stage !== last) { last = heroState.stage; emitStage(last); }
    },
  });
}
