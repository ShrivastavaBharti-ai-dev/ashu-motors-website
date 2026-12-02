/**
 * Smooth scroll (Lenis) + GSAP ScrollTrigger, set up once for the whole page.
 * Called from Base.astro. Islands never create their own Lenis.
 */
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { gsap, ScrollTrigger, reducedMotion } from './gsap';

declare global {
  interface Window { __ashuLenis?: Lenis | null }
}

let started = false;

export function getLenis(): Lenis | null {
  return window.__ashuLenis ?? null;
}

export function initMotion(): void {
  if (started) return;
  started = true;
  ScrollTrigger.config({ ignoreMobileResize: true });

  // Reduced motion: no smooth scrolling at all, native scroll only.
  if (!reducedMotion()) {
    const lenis = new Lenis({
      autoRaf: false,
      anchors: true, // the header offset comes from html { scroll-padding-top } (global.css)
      syncTouch: false, // phones keep native touch scrolling
    });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    window.__ashuLenis = lenis;
  } else {
    window.__ashuLenis = null;
  }

  // Layout can change after fonts load or islands hydrate: re-measure triggers.
  let t = 0;
  const refresh = () => {
    clearTimeout(t);
    t = window.setTimeout(() => ScrollTrigger.refresh(), 150);
  };
  document.fonts?.ready.then(refresh);
  new ResizeObserver(refresh).observe(document.body);
  window.dispatchEvent(new CustomEvent('ashu:motion-ready'));
}
