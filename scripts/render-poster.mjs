#!/usr/bin/env node
/**
 * Renders the hero posters and the sharing image straight from the live 3D scene, so the
 * poster -> canvas hand-off matches pixel for pixel.
 *
 *   1. Start the site:  npx astro dev --port 4402 --host 127.0.0.1   (or `npm run preview`)
 *   2. node scripts/render-poster.mjs --url http://127.0.0.1:4402/ [--theme dark|light]
 *        [--only posters|og] [--out <dir>]   (--out writes everything there instead of the repo)
 *
 * Writes src/assets/poster-p{0,1}-{wide,tall}.avif (transparent, 1920x1080 / 1080x1920, <= 120 KB)
 * and public/og.jpg (1200x630, <= 300 KB): the shiny car on the dark graphite stage with the
 * logo, the headline and the phone number (read from src/data/business.ts).
 *
 * Uses the installed Google Chrome (playwright-core, channel 'chrome') with SwiftShader, so it
 * needs no GPU. Each frame takes a few seconds to render on the CPU.
 */
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i += 2) opt[argv[i].replace(/^--/, '')] = argv[i + 1];
const base = (opt.url ?? 'http://127.0.0.1:4402/').replace(/\/?$/, '/');
const theme = opt.theme === 'light' ? 'light' : 'dark';
const only = opt.only ?? 'all';
const outDir = opt.out ? path.resolve(opt.out) : null;
const assetPath = (name) => (outDir ? path.join(outDir, name) : path.join(ROOT, 'src/assets', name));
const ogPath = outDir ? path.join(outDir, 'og.jpg') : path.join(ROOT, 'public/og.jpg');

const POSTER_MAX = 120 * 1024;
const OG_MAX = 300 * 1024;
const SIZES = { wide: { w: 1920, h: 1080 }, tall: { w: 1080, h: 1920 } };

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const problems = [];

/** Render the scene at p in poster mode and return the canvas as a transparent PNG. */
async function capture(p, orient, th = theme) {
  const { w, h } = SIZES[orient];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, colorScheme: th, reducedMotion: 'no-preference' });
  await ctx.addInitScript((t) => { try { localStorage.setItem('ashu-theme', t); } catch {} }, th);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`${orient} p${p}: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`${orient} p${p}: ${e.message}`));
  const url = `${base}?poster=1&p=${p}&theme=${th}&w=${w}&h=${h}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.documentElement.dataset.ready === '1', null, { timeout: 240_000, polling: 250 });
  const dataUrl = await page.evaluate(() => document.querySelector('[data-hero-canvas]').toDataURL('image/png'));
  await ctx.close();
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

/** AVIF with alpha, stepping quality down until it fits the budget. */
async function toAvif(png, file) {
  for (let q = 52; q >= 30; q -= 4) {
    const buf = await sharp(png).avif({ quality: q, effort: 7, chromaSubsampling: '4:2:0' }).toBuffer();
    if (buf.length <= POSTER_MAX || q <= 30) {
      await writeFile(file, buf);
      return { file, bytes: buf.length, quality: q };
    }
  }
  throw new Error('unreachable');
}

/** Bounding box of the opaque car pixels (ignores the faint floor shadow). */
async function carBox(png) {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, y0 = info.height, x1 = 0, y1 = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * info.channels + 3] > 235) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  return { x0, y0, x1, y1, w: info.width, h: info.height };
}

async function phoneFromBusiness() {
  const src = await readFile(path.join(ROOT, 'src/data/business.ts'), 'utf8');
  const m = src.match(/phoneDisplay:\s*'([^']+)'/);
  if (!m) throw new Error('phoneDisplay not found in src/data/business.ts');
  return m[1];
}

/** Dark-theme tokens straight from tokens.css (the dark block comes first). */
async function darkTokens() {
  const css = await readFile(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');
  const get = (name) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))?.[1].trim();
  return { stage: get('stage-bg'), chrome: get('chrome'), text: get('mist-100'), muted: get('mist-300'), red: get('red-600') };
}

async function renderOg(carPng) {
  // Place the whole transparent frame (so the floor shadow fades out naturally), scaled so the
  // car is CAR_W wide with its right edge at CAR_RIGHT and its tyres at CAR_FLOOR.
  const box = await carBox(carPng);
  const CAR_W = 600, CAR_RIGHT = 1164, CAR_FLOOR = 520;
  const s = CAR_W / (box.x1 - box.x0);
  const frame = { left: CAR_RIGHT - box.x1 * s, top: CAR_FLOOR - box.y1 * s, w: box.w * s, h: box.h * s };

  const font = async (p) => (await readFile(path.join(ROOT, 'node_modules/@fontsource-variable', p))).toString('base64');
  const [hubot, mona, logo, phone, t] = await Promise.all([
    font('hubot-sans/files/hubot-sans-latin-standard-italic.woff2'),
    font('mona-sans/files/mona-sans-latin-standard-normal.woff2'),
    readFile(path.join(ROOT, 'public/logo.png')),
    phoneFromBusiness(),
    darkTokens(),
  ]);
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    @font-face { font-family: Hubot; src: url(data:font/woff2;base64,${hubot}) format('woff2'); font-weight: 200 900; font-style: italic; font-stretch: 75% 125%; }
    @font-face { font-family: Mona; src: url(data:font/woff2;base64,${mona}) format('woff2'); font-weight: 200 900; font-stretch: 75% 125%; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 1200px; height: 630px; }
    body { position: relative; overflow: hidden; background: ${t.stage}; color: ${t.text}; font-family: Mona, sans-serif; }
    .logo { position: absolute; left: 64px; top: 56px; background: #000; border-radius: 14px; padding: 8px 14px; }
    .logo img { display: block; height: 62px; width: auto; }
    h1 { position: absolute; left: 64px; top: 172px; width: 470px;
      font: italic 800 56px/0.98 Hubot, sans-serif; font-stretch: 125%; letter-spacing: -0.012em;
      background-image: ${t.chrome}; -webkit-background-clip: text; background-clip: text; color: transparent; }
    .call { position: absolute; left: 64px; bottom: 60px; display: flex; align-items: center; gap: 14px;
      font: 650 34px/1 Mona, sans-serif; font-stretch: 108%; letter-spacing: 0.01em; }
    .call i { width: 52px; height: 52px; border-radius: 50%; background: ${t.red}; display: grid; place-items: center; }
    .call svg { width: 26px; height: 26px; fill: #fff; }
    .car { position: absolute; left: ${frame.left}px; top: ${frame.top}px; width: ${frame.w}px; height: ${frame.h}px;
      background: url(data:image/png;base64,${carPng.toString('base64')}) 0 0 / 100% 100% no-repeat; }
  </style></head><body>
    <div class="car"></div>
    <div class="logo"><img alt="" src="data:image/png;base64,${logo.toString('base64')}"></div>
    <h1>Car wash &amp; servicing in Madan Mahal, Jabalpur</h1>
    <p class="call"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1l-2.3 2.2Z"/></svg></i>${phone}</p>
  </body></html>`;

  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  // Load both faces explicitly: fonts.ready can resolve before layout has asked for them.
  await page.evaluate(async () => {
    await Promise.all([document.fonts.load('italic 800 56px Hubot'), document.fonts.load('650 34px Mona')]);
    await document.fonts.ready;
  });
  const shot = await page.screenshot({ type: 'png' });
  await ctx.close();
  for (let q = 86; q >= 60; q -= 4) {
    const jpg = await sharp(shot).jpeg({ quality: q, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer();
    if (jpg.length <= OG_MAX || q <= 60) {
      await writeFile(ogPath, jpg);
      return { file: ogPath, bytes: jpg.length, quality: q };
    }
  }
  throw new Error('unreachable');
}

try {
  if (outDir) await mkdir(outDir, { recursive: true });
  const results = [];
  let ogCar = null;
  if (only === 'all' || only === 'posters') {
    for (const p of [0, 1]) for (const orient of ['wide', 'tall']) {
      const t0 = Date.now();
      const png = await capture(p, orient);
      if (outDir) await writeFile(path.join(outDir, `poster-p${p}-${orient}.png`), png);
      if (p === 1 && orient === 'wide' && theme === 'dark') ogCar = png;
      const r = await toAvif(png, assetPath(`poster-p${p}-${orient}.avif`));
      results.push({ ...r, seconds: Math.round((Date.now() - t0) / 100) / 10 });
      console.log(`poster p${p} ${orient}: ${(r.bytes / 1024).toFixed(1)} KB (q${r.quality})`);
    }
  }
  if (only === 'all' || only === 'og') {
    // The sharing image always shows the car lit for the dark graphite stage.
    if (!ogCar) ogCar = await capture(1, 'wide', 'dark');
    const r = await renderOg(ogCar);
    results.push(r);
    console.log(`og.jpg: ${(r.bytes / 1024).toFixed(1)} KB (q${r.quality})`);
  }
  for (const r of results) {
    const max = r.file.endsWith('.jpg') ? OG_MAX : POSTER_MAX;
    if (r.bytes > max) problems.push(`${path.basename(r.file)} is ${r.bytes} bytes, over ${max}`);
  }
  if (problems.length) {
    console.error('Problems:\n' + problems.join('\n'));
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
