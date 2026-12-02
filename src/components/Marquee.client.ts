/** Marquee section behaviour (markup and styles: Marquee.astro). Runs from sections.client.ts. */
import { gsap, reducedMotion } from '../lib/gsap';

const root = document.querySelector<HTMLElement>('[data-marquee]');
const track = root?.querySelector<HTMLElement>('[data-marquee-track]');
const group = track?.firstElementChild as HTMLElement | null | undefined;

if (root && track && group && !reducedMotion()) {
  const BASE = 42;        // px per second per unit of boost
  const MAX_BOOST = 6;    // up to 6x on a fast scroll
  const setX = gsap.quickSetter(track, 'x', 'px') as (v: number) => void;
  let period = group.getBoundingClientRect().width;
  let x = 0;
  let dir = 1;            // 1 = drift left (scrolling down), -1 = drift right (scrolling up)
  let boost = 0;
  let running = false;

  const tick = (_time: number, deltaMs: number) => {
    const dt = Math.min(deltaMs, 50) / 1000;
    const v = window.__ashuLenis?.velocity ?? 0;
    if (v > 0.2) dir = 1;
    else if (v < -0.2) dir = -1;
    const target = Math.min(Math.abs(v) / 5, MAX_BOOST);
    // ease toward the target boost: quick to rise, slower to settle
    const k = target > boost ? 10 : 3;
    boost += (target - boost) * (1 - Math.exp(-k * dt));
    if (!target && boost < 0.01) boost = 0;
    if (!boost) return; // the page is still, so the band is still
    x -= dir * BASE * boost * dt;
    if (period > 0) x = gsap.utils.wrap(-period, 0, x);
    setX(x);
  };

  const start = () => { if (!running) { running = true; gsap.ticker.add(tick); } };
  const stop = () => { if (running) { running = false; gsap.ticker.remove(tick); } };

  new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()), { rootMargin: '80px 0px' }).observe(root);
  new ResizeObserver(() => { period = group.getBoundingClientRect().width; }).observe(group);
}
