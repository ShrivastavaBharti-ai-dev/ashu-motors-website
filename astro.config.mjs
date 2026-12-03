// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  site: 'https://ashu-motors.onrender.com',
  output: 'static',
  integrations: [react()],
  build: { inlineStylesheets: 'auto' },
  // The lazy three.js scene chunk (~180 KB gzip) is fetched only after first interaction.
  vite: {
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 800,
      rollupOptions: {
        output: {
          // One shared "core" chunk (gsap + ScrollTrigger, Lenis, the business facts and small helpers)
          // instead of a chain of tiny ones: fewer requests in front of the hero on a phone.
          // (MotionPath and DrawSVG stay out: the pickup route loads them on demand.)
          manualChunks: (id) =>
            /node_modules\/(gsap\/(index|gsap-core|CSSPlugin|ScrollTrigger|Observer)\.js|lenis\/)/.test(id) ||
            /\/src\/(lib|data)\//.test(id)
              ? 'core'
              : undefined,
        },
      },
    },
  },
  // Two self-hosted files (English characters + the rupee sign), limited to the weights and widths the CSS uses.
  // Built from @fontsource-variable by scripts/subset-fonts.py (keep these ranges in step with it).
  fonts: [
    {
      // Display: Hubot Sans italic 800, width 100–125%. Echoes the chrome italic logo lettering.
      provider: fontProviders.local(),
      name: 'Hubot Sans',
      cssVariable: '--font-display',
      fallbacks: ['sans-serif'],
      options: {
        variants: [
          { src: ['./src/assets/fonts/hubot-sans-italic-800.woff2'], weight: '800', style: 'italic', stretch: '100% 125%' },
        ],
      },
    },
    {
      // Body: Mona Sans, upright, weight 400–800, width 90–115%.
      provider: fontProviders.local(),
      name: 'Mona Sans',
      cssVariable: '--font-body',
      fallbacks: ['sans-serif'],
      options: {
        variants: [
          { src: ['./src/assets/fonts/mona-sans-400-800.woff2'], weight: '400 800', style: 'normal', stretch: '90% 115%' },
        ],
      },
    },
  ],
});
