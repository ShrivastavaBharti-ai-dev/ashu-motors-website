/** Stats section behaviour (markup and styles: Stats.astro). Runs from sections.client.ts. */
import { gsap, reducedMotion } from '../lib/gsap';

const cluster = document.querySelector<HTMLElement>('[data-cluster]');

// Only animate if the cluster has not been seen yet (e.g. not on a reload further down the page).
if (cluster && !reducedMotion() && cluster.getBoundingClientRect().top > window.innerHeight * 0.9) {
  const counters = [...cluster.querySelectorAll<HTMLElement>('[data-count]')];
  const arcs = [...cluster.querySelectorAll<SVGElement>('[data-arc]')];
  const pointers = [...cluster.querySelectorAll<SVGElement>('[data-pointer]')];
  const notches = [...cluster.querySelectorAll<SVGElement>('.g-notch')];
  const spin = cluster.querySelector<SVGElement>('[data-spin]');

  // Paint the running value via data-v (see CSS); the text node always holds the final value.
  const fmt = (el: HTMLElement, v: number) => {
    el.dataset.v = v.toFixed(Number(el.dataset.dec ?? 0));
  };

  // Zero state (the HTML keeps the final values until this script runs).
  counters.forEach((el) => fmt(el, 0));
  arcs.forEach((el) => gsap.set(el, { strokeDashoffset: 100 }));
  pointers.forEach((el) => gsap.set(el, { rotation: Number(el.dataset.from), svgOrigin: '120 120' }));
  notches.forEach((el) => el.classList.remove('is-lit'));
  if (spin) gsap.set(spin, { rotation: -40, svgOrigin: '80 80' });

  const play = () => {
    const tl = gsap.timeline({ defaults: { duration: 1.6, ease: 'expo.out' } });
    counters.forEach((el, i) => {
      const target = Number(el.dataset.count);
      const o = { v: 0 };
      tl.to(o, {
        v: target,
        onUpdate: () => {
          fmt(el, o.v);
          if (el.closest('.gauge--reviews')) {
            const lit = Math.round(o.v);
            notches.forEach((n, k) => n.classList.toggle('is-lit', k < lit));
          }
        },
        onComplete: () => { delete el.dataset.v; },
      }, i * 0.12);
    });
    arcs.forEach((el, i) => tl.to(el, { strokeDashoffset: 100 - Number(el.dataset.arc) }, i === 0 ? 0 : 0.36));
    pointers.forEach((el, i) => tl.to(el, { rotation: Number(el.dataset.pointer), svgOrigin: '120 120' }, i === 0 ? 0 : 0.36));
    if (spin) tl.to(spin, { rotation: 0, svgOrigin: '80 80' }, 0.24);
  };

  const io = new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { io.disconnect(); play(); }
  }, { threshold: 0.6 });
  io.observe(cluster);
}
