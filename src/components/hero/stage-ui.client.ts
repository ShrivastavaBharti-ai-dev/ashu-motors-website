/**
 * OWNER: A3. Stage indicator + paint swatches + desktop CTA magnet.
 * Listens to 'ashu:stage', 'ashu:3d-ready'; emits 'ashu:paint'. Styles go in ./stage-ui.css.
 * Also installs the headlight-beam theme swap (../theme-transition.client.ts).
 */
import { gsap, reducedMotion } from '../../lib/gsap';
import { STAGE_BOUNDS } from './hero-state';
import '../theme-transition.client';

/* ---------- Stage indicator ----------
   The current stage gets .is-on + aria-current="step"; earlier ones .is-done.
   The rail fill between steps is pure CSS: it reads --hero-p (written on the track by hero-state.ts)
   against each step's own bounds --a/--b, so nothing runs per frame here. */
function initStages(): void {
  const list = document.querySelector<HTMLOListElement>('[data-stages]');
  if (!list) return;
  const items = [...list.querySelectorAll<HTMLLIElement>(':scope > li')];
  items.forEach((li, i) => {
    li.style.setProperty('--a', String(STAGE_BOUNDS[i] ?? 0));
    li.style.setProperty('--b', String(STAGE_BOUNDS[i + 1] ?? 1));
  });

  const setStage = (stage: number) => {
    items.forEach((li, i) => {
      li.classList.toggle('is-on', i === stage);
      li.classList.toggle('is-done', i < stage);
      if (i === stage) li.setAttribute('aria-current', 'step');
      else li.removeAttribute('aria-current');
    });
  };
  setStage(window.__ashuHero?.stage ?? 0);
  list.classList.add('is-live');
  window.addEventListener('ashu:stage', (e) => setStage(Number(e.detail?.stage) || 0));
}

/* ---------- Paint swatches ----------
   WAI-ARIA radio group: one tab stop (roving tabindex), arrows move and select, wraps around.
   Click, Enter and Space select (native button activation). Hidden until the 3D car is ready. */
function initPaints(): void {
  const group = document.querySelector<HTMLElement>('[data-paints]');
  if (!group) return;
  const radios = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
  const n = radios.length;
  if (!n) return;

  // Visible name of the chosen paint (the radios keep their own sr-only labels).
  const name = document.createElement('span');
  name.className = 'paint-name';
  name.setAttribute('aria-hidden', 'true');
  group.prepend(name);

  const labelOf = (b: HTMLButtonElement) => b.textContent?.trim() ?? '';
  let current = Math.max(0, radios.findIndex((r) => r.getAttribute('aria-checked') === 'true'));

  const sync = () => {
    radios.forEach((r, i) => {
      r.setAttribute('aria-checked', String(i === current));
      r.tabIndex = i === current ? 0 : -1;
    });
    name.textContent = labelOf(radios[current]);
  };

  const select = (i: number, focus: boolean) => {
    const next = ((i % n) + n) % n;
    const changed = next !== current;
    current = next;
    sync();
    if (focus) radios[current].focus();
    if (!changed) return;
    const b = radios[current];
    window.dispatchEvent(new CustomEvent('ashu:paint', { detail: { hex: b.dataset.paint ?? '', id: b.dataset.paintId ?? '' } }));
  };

  sync();
  radios.forEach((r, i) => r.addEventListener('click', () => select(i, false)));
  group.addEventListener('keydown', (e) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    let to: number | null = null;
    if (e.key in keys) to = current + keys[e.key];
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = n - 1;
    if (to === null) return;
    e.preventDefault();
    select(to, true);
  });

  const reveal = (tries = 0) => {
    if (!group.hidden) return;
    // Let the speedometer finish its exit first (< 600 ms): the swatches grow the side panel upwards.
    const speedo = document.querySelector<HTMLElement>('[data-speedo]');
    if (speedo && !speedo.hidden && tries < 10) { window.setTimeout(() => reveal(tries + 1), 100); return; }
    // The side panel grows upwards when the swatches appear: glide the stage list there (FLIP) instead of jumping.
    const stages = document.querySelector<HTMLElement>('[data-stages]');
    const before = stages?.getBoundingClientRect().top ?? 0;
    group.hidden = false;
    if (reducedMotion()) return;
    const shift = before - (stages?.getBoundingClientRect().top ?? 0);
    if (stages && Math.abs(shift) > 1) gsap.from(stages, { y: shift, duration: 0.7, clearProps: 'transform' });
    gsap.fromTo(group, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.6, clearProps: 'opacity,transform' });
    gsap.fromTo(radios, { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.7, stagger: 0.05, delay: 0.1, ease: 'back.out(2)', clearProps: 'opacity,transform' });
  };
  if (document.querySelector('[data-hero]')?.classList.contains('is-3d')) reveal();
  else window.addEventListener('ashu:3d-ready', () => reveal(), { once: true });
}

/* ---------- Magnet on the hero CTAs ----------
   Desktop mouse only, never under reduced motion. Uses the CSS `translate` property so the
   button's own :active press (transform: scale) keeps working. */
function initMagnet(): void {
  if (reducedMotion() || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const PULL = 0.22;
  document.querySelectorAll<HTMLElement>('[data-magnet]').forEach((el) => {
    const pos = { x: 0, y: 0 };
    const render = () => { el.style.translate = `${pos.x.toFixed(2)}px ${pos.y.toFixed(2)}px`; };
    const opts = { duration: 0.9, ease: 'elastic.out(1, 0.4)', onUpdate: render };
    const xTo = gsap.quickTo(pos, 'x', opts);
    const yTo = gsap.quickTo(pos, 'y', opts);
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left - pos.x + r.width / 2)) * PULL);
      yTo((e.clientY - (r.top - pos.y + r.height / 2)) * PULL);
    });
    el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
  });
}

initStages();
initPaints();
initMagnet();
