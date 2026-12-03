/**
 * The ONLY place GSAP plugins are imported and registered.
 * Every script and island imports gsap from here so the build has one shared
 * gsap chunk and one ScrollTrigger instance.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);
gsap.defaults({ ease: 'expo.out', duration: 0.8 });

export const reducedMotion = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * MotionPath + DrawSVG, used only by the pickup route far below the fold. They load on demand
 * (their own small chunk) so they stay out of the JavaScript every visitor downloads up front.
 */
let routePlugins: Promise<void> | null = null;
export const loadRoutePlugins = (): Promise<void> =>
  (routePlugins ??= Promise.all([import('gsap/MotionPathPlugin'), import('gsap/DrawSVGPlugin')]).then(
    ([{ MotionPathPlugin }, { DrawSVGPlugin }]) => { gsap.registerPlugin(MotionPathPlugin, DrawSVGPlugin); },
  ));

export { gsap, ScrollTrigger };
