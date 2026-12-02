/**
 * OWNER: A3. Headlight-beam theme swap.
 * ThemeToggle calls window.__ashuThemeSwap(apply, button) instead of switching instantly.
 * The new theme is revealed by a circle that grows from the toggle, like a headlight beam.
 * apply() runs exactly once. Reduced motion or no View Transitions API: plain apply().
 * CSS for the ::view-transition pseudo-elements lives in hero/stage-ui.css.
 */
import { reducedMotion } from '../lib/gsap';

declare global {
  interface Window { __ashuThemeSwap?: (apply: () => void, origin: HTMLElement) => void }
}

const DURATION = 550;
const SWAP_CLASS = 'is-theme-swap';
let running = 0; // rapid double toggles overlap; keep transitions frozen until the last one ends

function themeSwap(apply: () => void, origin: HTMLElement): void {
  let applied = false;
  const applyOnce = () => {
    if (applied) return;
    applied = true;
    apply();
  };

  const root = document.documentElement;
  if (reducedMotion() || typeof document.startViewTransition !== 'function') {
    applyOnce();
    return;
  }

  const r = origin.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const ease = getComputedStyle(root).getPropertyValue('--ease-out').trim() || 'cubic-bezier(0.16, 1, 0.3, 1)';

  // Freeze colour transitions so the "new" snapshot is the finished theme, not a half-faded one.
  const release = () => {
    running = Math.max(0, running - 1);
    if (running === 0) root.classList.remove(SWAP_CLASS);
  };
  running += 1;
  root.classList.add(SWAP_CLASS);
  let vt: ViewTransition;
  try {
    vt = document.startViewTransition(applyOnce);
  } catch {
    release();
    applyOnce();
    return;
  }

  vt.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: DURATION, easing: ease, pseudoElement: '::view-transition-new(root)' },
      );
    })
    .catch(() => {});
  vt.finished.catch(() => {}).finally(() => {
    release();
    applyOnce(); // no-op when the transition ran the callback (it always does)
  });
}

window.__ashuThemeSwap = themeSwap;
