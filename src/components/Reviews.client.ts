/** Reviews section behaviour (markup and styles: Reviews.astro). Runs from sections.client.ts. */
import { gsap, reducedMotion } from '../lib/gsap';

const rail = document.querySelector<HTMLElement>('[data-rv]');
if (rail && !reducedMotion()) startRail(rail);

function startRail(rail: HTMLElement) {
  const viewport = rail.querySelector<HTMLElement>('[data-rv-viewport]');
  const track = rail.querySelector<HTMLElement>('[data-rv-track]');
  if (!viewport || !track) return;

  const originals = Array.from(track.children) as HTMLElement[];
  const setX = gsap.quickSetter(track, 'x', 'px') as (v: number) => void;

  let clones: HTMLElement[] = [];
  let loopW = 0;     // width of one full set of reviews (the loop period)
  let x = 0;         // track offset, kept within (-2 loopW, -loopW]; -loopW lines the originals up with the page
  let fling = 0;     // release velocity after a drag, px/s
  let nudge = 0;     // pending keyboard movement, px
  let dragging = false, ticking = false;

  const wrap = (v: number) => (loopW ? (((v % loopW) - loopW) % loopW) - loopW : v);

  // Loop copies, hidden from assistive tech and unfocusable: one set before the originals
  // (so the gutter on the left is never empty) and enough after them to fill any screen.
  function build() {
    clones.forEach((c) => c.remove());
    clones = [];
    const copySet = () => originals.map((el) => {
      const c = el.cloneNode(true) as HTMLElement;
      c.setAttribute('aria-hidden', 'true');
      c.inert = true;
      clones.push(c);
      return c;
    });
    track!.prepend(...copySet());
    track!.append(...copySet());
    const prev = loopW;
    const edge = clones[0].offsetLeft; // where a review lines up with the page
    loopW = originals[0].offsetLeft - edge;
    const after = Math.max(1, Math.ceil((viewport!.clientWidth - edge) / Math.max(loopW, 1)));
    for (let i = 1; i < after; i++) track!.append(...copySet());
    x = prev ? wrap((x / prev) * loopW) : -loopW;
    setX(x);
  }

  function tick(_time: number, deltaMs: number) {
    const dt = Math.min(deltaMs, 64) / 1000;
    if (!fling && !nudge && !dragging) return; // parked: nothing to draw
    if (!dragging) {
      if (fling) {
        x += fling * dt;
        fling *= Math.exp(-dt * 4);
        if (Math.abs(fling) < 4) fling = 0;
      }
      if (nudge) {
        const step = Math.abs(nudge) < 0.5 ? nudge : nudge * (1 - Math.exp(-dt * 9));
        x += step;
        nudge -= step;
      }
    }
    x = wrap(x);
    setX(x);
  }
  const run = (on: boolean) => {
    if (on === ticking) return;
    ticking = on;
    if (on) gsap.ticker.add(tick); else gsap.ticker.remove(tick);
  };

  // Live mode first (overflow hidden, no snap), so adding copies can't re-snap the row.
  rail.dataset.live = '';
  viewport.scrollLeft = 0;
  build();

  // If the browser ever scrolls the row itself (find in page), fold that into the drift offset.
  viewport.addEventListener('scroll', () => {
    const s = viewport.scrollLeft;
    if (!s) return;
    viewport.scrollLeft = 0;
    x = wrap(x - s);
    setX(x);
  });

  // Only spend frames while the rail is on screen.
  new IntersectionObserver(([e]) => run(e.isIntersecting), { rootMargin: '120px 0px' }).observe(viewport);

  let lastW = viewport.clientWidth;
  new ResizeObserver(() => {
    if (viewport.clientWidth === lastW) return;
    lastW = viewport.clientWidth;
    build();
  }).observe(viewport);

  // Arrow keys step to the next or previous review and line it up with the page edge.
  viewport.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const stops = originals.map((el) => el.offsetLeft - originals[0].offsetLeft); // 0 … < loopW
    const at = ((-(x + nudge) % loopW) + loopW) % loopW; // where the rail is heading
    const target = e.key === 'ArrowRight'
      ? stops.find((s) => s > at + 1) ?? loopW
      : [...stops].reverse().find((s) => s < at - 1) ?? stops[stops.length - 1] - loopW;
    nudge += at - target;
  });

  // Drag with mouse, pen or a horizontal swipe (vertical swipes still scroll the page).
  let startX = 0, startPos = 0, lastX = 0, lastT = 0, v = 0;
  viewport.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragging = true;
    fling = 0; nudge = 0; v = 0;
    startX = lastX = e.clientX; startPos = x; lastT = e.timeStamp;
    viewport.setPointerCapture(e.pointerId);
    viewport.classList.add('is-dragging');
  });
  viewport.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    x = startPos + (e.clientX - startX);
    const dt = Math.max(e.timeStamp - lastT, 1) / 1000;
    v = v * 0.6 + ((e.clientX - lastX) / dt) * 0.4;
    lastX = e.clientX; lastT = e.timeStamp;
  });
  const release = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    // A cancelled pointer means the browser took over (vertical page scroll): no fling.
    fling = e.type === 'pointerup' && e.timeStamp - lastT < 80 ? Math.max(-1800, Math.min(1800, v)) : 0;
    viewport.classList.remove('is-dragging');
    if (viewport.hasPointerCapture(e.pointerId)) viewport.releasePointerCapture(e.pointerId);
  };
  viewport.addEventListener('pointerup', release);
  viewport.addEventListener('pointercancel', release);
}
