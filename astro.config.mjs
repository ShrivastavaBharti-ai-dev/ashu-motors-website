// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import react from '@astrojs/react';

/** @param {string} pkg @param {string} file */
const fs = (pkg, file) => `@fontsource-variable/${pkg}/files/${file}`;

export default defineConfig({
  site: 'https://ashu-motors.onrender.com',
  output: 'static',
  integrations: [react()],
  build: { inlineStylesheets: 'auto' },
  // The lazy three.js scene chunk (~180 KB gzip) is fetched only after first interaction.
  vite: { build: { target: 'es2022', chunkSizeWarningLimit: 800 } },
  fonts: [
    {
      // Display: Hubot Sans, italic, width axis 75–125%. Echoes the chrome italic logo lettering.
      provider: fontProviders.local(),
      name: 'Hubot Sans',
      cssVariable: '--font-display',
      fallbacks: ['sans-serif'],
      options: {
        variants: [
          { src: [fs('hubot-sans', 'hubot-sans-latin-standard-italic.woff2')], weight: '200 900', style: 'italic', stretch: '75% 125%', unicodeRange: ['U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'] },
          { src: [fs('hubot-sans', 'hubot-sans-latin-ext-standard-italic.woff2')], weight: '200 900', style: 'italic', stretch: '75% 125%', unicodeRange: ['U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'] },
        ],
      },
    },
    {
      // Body: Mona Sans, upright, width axis 75–125%.
      provider: fontProviders.local(),
      name: 'Mona Sans',
      cssVariable: '--font-body',
      fallbacks: ['sans-serif'],
      options: {
        variants: [
          { src: [fs('mona-sans', 'mona-sans-latin-standard-normal.woff2')], weight: '200 900', style: 'normal', stretch: '75% 125%', unicodeRange: ['U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'] },
          { src: [fs('mona-sans', 'mona-sans-latin-ext-standard-normal.woff2')], weight: '200 900', style: 'normal', stretch: '75% 125%', unicodeRange: ['U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'] },
        ],
      },
    },
  ],
});
