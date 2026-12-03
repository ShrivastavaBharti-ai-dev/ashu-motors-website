/** Faq section behaviour (markup and styles: Faq.astro). Runs from sections.client.ts. */
import { gsap, reducedMotion } from '../lib/gsap';

// Reduced motion keeps the native instant toggle.
if (!reducedMotion()) {
  document.querySelectorAll<HTMLDetailsElement>('[data-faq] details').forEach((item) => {
    const summary = item.querySelector('summary');
    const body = item.querySelector<HTMLElement>('.faq-a');
    if (!summary || !body) return;
    let tween: gsap.core.Tween | null = null;

    const settle = () => { gsap.set(body, { clearProps: 'height,overflow,opacity' }); tween = null; };

    summary.addEventListener('click', (e) => {
      e.preventDefault();
      const closing = item.classList.contains('is-closing');
      const from = body.getBoundingClientRect().height;
      tween?.kill();

      if (!item.open || closing) {
        // Open: show it, then ease from the current height (0, or mid-fold) to its full height.
        item.classList.remove('is-closing');
        if (!closing) gsap.set(body, { opacity: 0.2 });
        item.open = true;
        tween = gsap.fromTo(body,
          { height: closing ? from : 0, overflow: 'hidden' },
          { height: body.scrollHeight, opacity: 1, duration: 0.55, ease: 'expo.out', onComplete: settle });
      } else {
        // Close: ease to zero, and only then drop [open] so the content stays readable while it folds.
        item.classList.add('is-closing');
        tween = gsap.fromTo(body,
          { height: from, overflow: 'hidden' },
          { height: 0, opacity: 0.2, duration: 0.4, ease: 'power3.inOut', onComplete: () => {
            item.open = false;
            item.classList.remove('is-closing');
            settle();
          } });
      }
    });
  });
}
