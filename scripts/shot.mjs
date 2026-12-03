#!/usr/bin/env node
/**
 * Screenshot helper for local verification (uses the installed Google Chrome, headless).
 *
 *   node scripts/shot.mjs --url http://localhost:4321/ --out /tmp/x.png \
 *     [--w 1440] [--h 900] [--theme dark|light] [--mobile 0|1] [--reduced 0|1] \
 *     [--scroll 0,900,1800 | --selector '#pickup'] [--wait 1200] [--interact 1] [--full 0|1]
 *
 * --scroll takes a comma list; each value writes <out>-<value>.png (or <out> when one value).
 * --interact moves the pointer and nudges the wheel first (wakes lazy 3D loading).
 * Prints console messages and page errors so you can catch runtime problems.
 */
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const opt = {};
for (let i = 0; i < argv.length; i += 2) opt[argv[i].replace(/^--/, '')] = argv[i + 1];
const url = opt.url ?? 'http://localhost:4321/';
const out = opt.out ?? 'shot.png';
const w = +(opt.w ?? 1440), h = +(opt.h ?? 900);
const theme = opt.theme === 'light' ? 'light' : 'dark';
const mobile = opt.mobile === '1';
const reduced = opt.reduced === '1';
const wait = +(opt.wait ?? 1200);
const full = opt.full === '1';
const scrolls = (opt.scroll ?? '0').split(',').map((s) => s.trim()).filter(Boolean);

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({
  viewport: { width: w, height: h },
  deviceScaleFactor: mobile ? 2 : 1,
  isMobile: mobile,
  hasTouch: mobile,
  reducedMotion: reduced ? 'reduce' : 'no-preference',
  colorScheme: theme,
});
await ctx.addInitScript((t) => { try { localStorage.setItem('ashu-theme', t); } catch {} }, theme);
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));

await page.goto(url, { waitUntil: 'networkidle' });
if (opt.interact === '1') {
  await page.mouse.move(w / 2, h / 2);
  await page.mouse.wheel(0, 1);
  await page.waitForTimeout(300);
}
await page.waitForTimeout(wait);

const files = [];
for (const s of opt.selector ? ['sel'] : scrolls) {
  if (opt.selector) {
    await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const y = el.getBoundingClientRect().top + window.scrollY - 64;
      window.__ashuLenis ? window.__ashuLenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y);
    }, opt.selector);
  } else {
    await page.evaluate((y) => {
      window.__ashuLenis ? window.__ashuLenis.scrollTo(y, { immediate: true, force: true }) : window.scrollTo(0, y);
    }, +s);
  }
  await page.waitForTimeout(Math.max(500, wait / 2));
  const file = opt.selector || scrolls.length === 1 ? out : out.replace(/\.png$/, `-${s}.png`);
  await page.screenshot({ path: file, fullPage: full });
  files.push(file);
}
await browser.close();
console.log(JSON.stringify({ files, logs }, null, 2));
