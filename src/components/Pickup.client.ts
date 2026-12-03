/** Pickup section behaviour (markup and styles: Pickup.astro). Runs from sections.client.ts. */
import { gsap, ScrollTrigger, loadRoutePlugins } from '../lib/gsap';

const STEP_AT = [0, 0.12, 0.4, 0.64]; // progress where steps 1-4 begin
const RINSE = 0.1; // share of the scroll the rinse sweep takes

function initPickup(root: HTMLElement) {
  const track = root.querySelector<HTMLElement>('[data-pickup-track]');
  const stage = root.querySelector<HTMLElement>('[data-pickup-stage]');
  const steps = [...root.querySelectorAll<HTMLElement>('[data-step]')];
  if (!track || !stage) return;

  // Stick under the header; if the stage is taller than the screen, stick with its bottom in view instead.
  let stickTop = 64;
  const measure = () => {
    const header = document.querySelector<HTMLElement>('header.top');
    const headerH = header ? header.getBoundingClientRect().height : 64;
    stickTop = Math.round(Math.min(headerH, window.innerHeight - stage.offsetHeight));
    stage.style.top = `${stickTop}px`;
  };

  let active = -1;
  const setStep = (i: number) => {
    if (i === active) return;
    active = i;
    steps.forEach((li, n) => {
      li.dataset.state = n < i ? 'done' : n === i ? 'active' : 'todo';
      if (n === i) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
  };
  const stepAt = (p: number) => STEP_AT.reduce((acc, at, i) => (p >= at ? i : acc), 0);

  const mm = gsap.matchMedia();
  mm.add(
    { wide: '(min-width: 761px)', motion: '(prefers-reduced-motion: no-preference)' },
    (ctx) => {
      const { wide, motion } = ctx.conditions as { wide: boolean; motion: boolean };
      if (!motion) return; // reduced motion: the server-rendered end state stays as it is

      const fig = root.querySelector<HTMLElement>(`[data-route="${wide ? 'wide' : 'tall'}"]`);
      if (!fig) return;
      const q = <T extends Element>(sel: string) => fig.querySelector<T>(sel)!;
      const qa = (sel: string) => [...fig.querySelectorAll<SVGElement>(sel)];
      const legA = q<SVGPathElement>('[data-leg="a"]');
      const legB = q<SVGPathElement>('[data-leg="b"]');
      const trailA = q<SVGPathElement>('[data-trail="a"]');
      const trailB = q<SVGPathElement>('[data-trail="b"]');
      const car = q<SVGGElement>('[data-car]');
      const dirt = q<SVGGElement>('[data-dirt]');
      const ring = qa('[data-ring]');
      const foam = qa('[data-foam] circle');
      const rinse = q<SVGGElement>('[data-rinse]');
      const len = Number(rinse.dataset.len);
      const scale = Number(rinse.dataset.scale);
      const sparkles = qa('[data-sparkles] path');

      root.dataset.live = '';
      active = -1;
      setStep(0);
      measure();

      // Park the car at home, facing along the road.
      const a = legA.getPointAtLength(0);
      const b = legA.getPointAtLength(2);
      gsap.set(car, { x: a.x, y: a.y, rotation: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, transformOrigin: '50% 50%' });
      gsap.set(dirt, { opacity: 1 });
      gsap.set([...foam, ...sparkles], { transformOrigin: '50% 50%', scale: 0, opacity: 0 });

      const drive = { ease: 'power1.inOut', duration: 0.28 };
      const tl = gsap.timeline({ defaults: { ease: 'none' }, onUpdate: () => setStep(stepAt(tl.progress())) });
      tl
        // 1. Call: the phone rings at home
        .fromTo(ring, { scale: 0.7, opacity: 0.9, transformOrigin: '50% 50%' }, { scale: 2, opacity: 0, duration: 0.1 }, 0.01)
        // 2. Pickup: drive to the wash bay, the route draws in behind the car
        .to(car, { motionPath: { path: legA, autoRotate: true }, ...drive }, 0.12)
        .fromTo(trailA, { drawSVG: '0%' }, { drawSVG: '100%', ...drive }, 0.12)
        // 3. Wash & service: foam, rinse, shine
        .to(foam, { scale: 1, opacity: 0.95, duration: 0.05, stagger: { each: 0.003, from: 'random' }, ease: 'back.out(2)' }, 0.41)
        // the rinse curtain sweeps front to back; each bubble pops as it passes
        .fromTo(rinse, { x: len, opacity: 0 }, { opacity: 1, duration: 0.01 }, 0.48)
        .to(rinse, { x: -len, duration: RINSE }, 0.48)
        .to(dirt, { opacity: 0, duration: RINSE * 0.8 }, 0.49)
        .to(rinse, { opacity: 0, duration: 0.01 }, 0.48 + RINSE);
      foam.forEach((c) => {
        const at = 0.48 + RINSE * ((len - Number(c.getAttribute('cx')) * scale) / (2 * len));
        tl.to(c, { scale: 0.2, opacity: 0, duration: 0.015 }, at);
      });
      tl
        .to(sparkles, { scale: 1, opacity: 1, rotation: 45, duration: 0.03, stagger: 0.008, ease: 'back.out(3)' }, 0.58)
        .to(sparkles, { scale: 0, opacity: 0, duration: 0.03, stagger: 0.008 }, 0.62)
        // 4. Drop back: home again, clean
        .to(car, { motionPath: { path: legB, autoRotate: true }, ...drive }, 0.64)
        .fromTo(trailB, { drawSVG: '0%' }, { drawSVG: '100%', ...drive }, 0.64)
        .set({}, {}, 1);

      ScrollTrigger.create({
        trigger: track,
        start: () => `top ${stickTop}px`,
        end: () => `bottom ${stickTop + stage.offsetHeight}px`,
        scrub: 0.4,
        animation: tl,
        invalidateOnRefresh: true,
      });
      ScrollTrigger.addEventListener('refreshInit', measure);

      return () => {
        ScrollTrigger.removeEventListener('refreshInit', measure);
        delete root.dataset.live;
        steps.forEach((li) => { delete li.dataset.state; li.removeAttribute('aria-current'); });
        stage.style.top = '';
      };
    },
  );
}

const root = document.querySelector<HTMLElement>('[data-pickup]');
if (root) {
  // The route plugins (MotionPath, DrawSVG) load when the section is about a screen away,
  // then the scrub is built; until then the server-rendered end state shows.
  const near = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    near.disconnect();
    loadRoutePlugins().then(() => initPickup(root));
  }, { rootMargin: '100% 0px' });
  near.observe(root);
  // The "Now in Jabalpur" dot pulses a few times when the section comes into view, not before.
  const seen = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    seen.disconnect();
    root.dataset.seen = '';
  }, { threshold: 0.25 });
  seen.observe(root);
}
