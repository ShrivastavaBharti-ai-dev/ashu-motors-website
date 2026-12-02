/**
 * The ONLY place GSAP plugins are imported and registered.
 * Every script and island imports gsap from here so the build has one shared
 * gsap chunk and one ScrollTrigger instance.
 */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';

gsap.registerPlugin(ScrollTrigger, SplitText, MotionPathPlugin, DrawSVGPlugin);
gsap.defaults({ ease: 'expo.out', duration: 0.8 });

export const reducedMotion = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export { gsap, ScrollTrigger, SplitText, MotionPathPlugin, DrawSVGPlugin };
