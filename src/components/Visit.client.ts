/** Visit section behaviour (markup and styles: Visit.astro). Runs from sections.client.ts. */
import { openStatus } from '../lib/hours';
const s = openStatus();
document.querySelector(`.hours tr[data-d="${s.day}"]`)?.classList.add('today');
const status = document.querySelector<HTMLElement>('[data-visit-status]');
const label = document.querySelector<HTMLElement>('[data-visit-status-label]');
if (status) status.dataset.state = s.open ? 'open' : 'closed';
if (label) label.textContent = s.label;
