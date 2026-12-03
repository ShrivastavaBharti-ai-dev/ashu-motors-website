# Ashu Motors design system (MASTER)

Every builder reads this first. If something here conflicts with your instinct, this wins.
Questions or changes to a FROZEN file: write them in `tasks/integration-requests.md`; don't edit the file.

## 1. What we're building, and why
**The business.** Ashu Motors Washing and Servicing Centre is a family car wash and servicing garage on Gupteshwar Road, Madan Mahal, Jabalpur. Shivang now runs it.

**What the site must do:**
- **Busy locals on Android over 4G:** get them to Call, WhatsApp, get Directions or book doorstep pickup within seconds.
- **Car enthusiasts:** delight them enough to remember and share it.

**Concept: "Wash cycle."** The one bold thing is the hero: a scroll-scrubbed 3D car that goes Dust → Snow foam → Rinse → Shine. Everything else is quiet, disciplined and fast. Spend boldness only there.

## 2. Hard rules (do not break)
1. **All content is in the static HTML.**
   - Islands must render their real content on the server: `client:visible` or `client:idle`, never `client:only` for content.
   - Check with `grep` on `dist/index.html`.
2. **Facts come only from `src/data/business.ts`.**
   - Never hard-code a phone number, address, hours, price, review or FAQ in a component.
   - Never invent prices, reviews, photos, awards or claims. An unknown price shows "Ask on WhatsApp".
3. **English only.**
4. **Button colours:**
   - WhatsApp is always green, `.btn--wa` (`#25D366`, dark text).
   - Directions is always Maps blue, `.btn--maps` (`#1967D2`, white text).
   - Call is `.btn--call` (logo red `#C8102E`, white text).
5. **Doorstep pickup stays prominent**: the top strip, the "Now in Jabalpur" pill and the full-width "Call for pickup" button.
6. **Readable in both themes:**
   - Body text ≥17px (`--step-0`), smallest text 14px (`--step--1`).
   - AA contrast: test both `[data-theme=dark]` and `[data-theme=light]`.
7. **Tokens only.** Use semantic CSS variables from `src/styles/tokens.css` (`--bg --surface --line --text --muted --accent-text --focus` …); no raw hex in components.
8. **Motion:**
   - Import gsap only from `src/lib/gsap.ts`. Never `import 'gsap'` directly. Never create another Lenis.
   - Never use `pin: true`; use CSS `position: sticky` inside a tall track, with ScrollTrigger only to scrub (see the hero).
   - Respect `reducedMotion()`: show final states, no loops.
   - Above the fold: no React, no `motion` package.
9. **Touch targets** ≥44×44px. Visible `:focus-visible` (global style). Keyboard works everywhere.
10. **Performance:**
    - Islands use `client:visible`. Lazy-load anything heavy.
    - One WebGL canvas on the page: the hero.
    - Images go through `astro:assets` (AVIF/WebP).

## 3. Tokens (see `src/styles/tokens.css`)
**Themes:** set `data-theme` to `dark` ("Night bay": graphite `#15171C`) or `light` ("Showroom": foam `#F4F6F8`).
- The initial theme is set by the inline script in `Base.astro`.
- `ThemeToggle` switches it and emits `ashu:theme`.

**Type:**
- `.display`: Hubot Sans italic, `font-stretch:125%`, weight 800. Use it for h1/h2 and big numerals only.
- Body: Mona Sans, `font-stretch:100%`, weight ~420.
- Scale: `--step--1 … --step-5`.
- `.chrome`: metallic gradient lettering, for display type only.
  - When text is transformed or animated per word, give each word span its own `.chrome`. Never put a transformed child inside a `.chrome` parent.

**Space and shape:**
- Spacing: `--sp-1 … --sp-10`. Section padding: `.section` (`--section-y`). Container: `.wrap` (max 1240px).
- Radius is hierarchical: `--r-pill` (buttons), `--r-panel` (22px panels), `--r-tile` (14px), `--r-chip` (10px). Don't use one radius for everything.

**Shared classes in `global.css`:** `.btn .btn--call|--wa|--maps|--ghost .btn--lg .btn--block`, `.pill`, `.pulse-dot`, `.section-head`, `.lead`, `.sr-only`.

**Motion tokens:** `--ease-out` (expo-ish), `--dur-1/2/3`. GSAP's default ease is `expo.out`.

## 4. Avoid generated-page tells
- **Labels:** no ALL-CAPS tracked eyebrow above every heading; no little "label" lines above content.
- **Headlines:** never colour or italicise one word for accent. The whole display heading is `.chrome`, or none of it is.
- **Text patterns:**
  - no "→" appended to buttons or links;
  - no `A · B · C` meta strings;
  - no "WORD — fragment" labels;
  - no monospace data labels.
- **Cards:** no identical-card kit (same radius, same grey shadow, gradient washes). Vary treatment by meaning.
- **Numbers:** numbered markers only for real sequences (wash stages, pickup steps).
- **Motion:** no fade-and-slide-up on every section. Motion answers the user's action, or it is one of the two scroll scrubs (hero, pickup route).
- **Copy:**
  - plain, active and specific, in sentence case;
  - CTAs say what happens ("Call 92329 23964", "Book on WhatsApp", "Get directions", "Call for pickup");
  - no hype words ("unleash", "elevate", "seamless", "revolutionary").

## 5. Car vernacular (where the personality comes from)
- Speedometer loader.
- Instrument-cluster gauges for the stats.
- Headlight-switch theme toggle.
- Clearcoat glare on the service cards (React Bits GlareHover).
- Road route with a car for pickup.
- Water splash on send (React Bits ClickSpark).

Keep each restrained.

## 6. Shared events (on `window`; types are declared in `src/components/hero/hero-state.ts`)

| Event | Detail | Emitted by | Used by |
|---|---|---|---|
| `ashu:motion-ready` | – | `lib/motion.ts` | anyone |
| `ashu:theme` | `{theme:'light'\|'dark'}` | ThemeToggle | 3D scene, anything theme-aware |
| `ashu:stage` | `{stage:0..3}` | hero-state.ts | stage UI |
| `ashu:paint` | `{hex,id}` | stage UI (swatches) | 3D scene |
| `ashu:3d-progress` | `{progress:0..1}` | 3D loader | Speedo |
| `ashu:3d-ready` | – | 3D loader | Speedo, swatches (unhide), hero (`.hero.is-3d`) |
| `ashu:3d-failed` | `{reason}` | 3D loader | Speedo (hide), posters follow the stages |
| `ashu:vehicle` | `{id}` | PriceMenu (vehicle selector) | BookingBuilder (same vehicle) |

**`window.__ashuHero`** (`heroState`) holds `p`, `stage`, `foam`, `sweep`, `shine`, `paint`, `theme`.
- The scene reads it every frame and may lerp toward it for extra smoothness.
- Phases of p: Dust 0–0.2 · Foam 0.2–0.45 · Rinse 0.45–0.7 · Shine 0.7–1.
- Reduced motion: p = 1.

`window.__ashuLenis` is the Lenis instance, or null under reduced motion. `lenis.velocity` is useful for the marquee.

## 7. File ownership
**FROZEN (lead only):**
- `astro.config.mjs`, `package.json`, `.node-version`, `tsconfig.json`
- `src/pages/index.astro`, `src/layouts/Base.astro`
- `src/styles/{tokens,global}.css`
- `src/data/business.ts`
- `src/lib/{gsap,motion,hours,whatsapp}.ts`
- `src/components/{Header,Dock,ThemeToggle,Footer,Icon}.astro`
- `src/components/hero/{WashCycle.astro,hero-state.ts}`

**Agent-owned:**

| Agent | Owns |
|---|---|
| A1 assets | `public/models/car.glb`, `scripts/compress-car.mjs`, `docs/3d-asset-notes.md` |
| A2 3D | `src/components/hero/{hero.client.ts,scene/*}`, `scripts/render-poster.mjs`, `src/assets/poster-*.avif`, `public/og.jpg` |
| A3 loader/stage/theme | `src/components/Speedo.astro`, `src/components/hero/{stage-ui.client.ts,stage-ui.css}`, `src/components/theme-transition.client.ts` (new, optional) |
| A4 | `src/components/{Marquee,Stats,Services}.astro`, `src/components/PriceMenu.tsx` |
| A5 | `src/components/{Pickup,Booking}.astro`, `src/components/BookingBuilder.tsx`, `src/lib/slots.ts`, `src/lib/*.test.ts` (tests for hours, whatsapp, slots) |
| A6 | `src/components/{Reviews,Faq,MapFacade}.astro`, `src/pages/llms.txt.ts`, `public/manifest.webmanifest`, `public/icon-512.png` |

**Shared, read-only for all agents:**
- `src/components/Visit.astro`: the reference quality bar. A6 may refine it, keeping its structure.
- React Bits sources in `src/components/reactbits/` (GlareHover, ShinyText, ClickSpark). Import them; don't edit them.

## 8. How to run and verify
```
npm run dev        # http://localhost:4321
npm run build      # must pass
npx astro check    # 0 errors, 0 warnings
npm test           # vitest
```
The pages to verify are 375px wide and 1440px wide, in both themes, plus reduced motion (Chrome DevTools rendering emulation).
Before you say you're done:
1. Build passes and `astro check` shows 0 errors.
2. `grep` `dist/index.html` for your section's real text.
3. Take a screenshot at both widths in both themes and fix what looks off.

## 9. Section order (`index.astro`)
| Order | Component | Anchor |
|---|---|---|
| 1 | Header (strip, header) | — |
| 2 | WashCycle | `#top` |
| 3 | Marquee | — |
| 4 | Stats | `#about` |
| 5 | Services | `#services` |
| 6 | Pickup | `#pickup` |
| 7 | Booking | `#book` |
| 8 | Reviews | `#reviews` |
| 9 | Visit | `#visit` |
| 10 | Faq | `#faq` |
| 11 | Footer | — |
| 12 | Dock | — |

Backgrounds: sections sit on `--bg`. Use `--bg-2` or `--surface` bands sparingly, for rhythm, not for every section.

## 10. Tooling, ports and hooks
- **Screenshots:** `node scripts/shot.mjs --url http://127.0.0.1:<port>/ --out <file>.png --w 1440 --h 900 --theme dark|light`.
  - Phone: `--mobile 1 --w 390 --h 844`.
  - Also: `--selector '#pickup'`, `--scroll 0,900,1800`, `--interact 1` (wakes the lazy 3D), `--reduced 1`, `--full 1`.
  - It prints console errors; then open the PNG and look at it. WebGL works headless (SwiftShader, CPU), so fps there is not representative; judge performance by draw calls and triangle counts.
- **Dev ports, one per agent:** A2 4402, A3 4403, A4 4404, A5 4405, A6 4406. The lead's preview is 4321. Run `npx astro dev --port <port> --host 127.0.0.1` in the background, and stop it when you finish.
- **Worktrees:** a fresh worktree has no `node_modules`; run `npm ci --no-audit --no-fund` first.
- **Theme swap hook:** if `window.__ashuThemeSwap(apply, originEl)` is defined, ThemeToggle calls it instead of switching instantly.
  - A3 can wrap `apply()` in `document.startViewTransition` for a headlight-beam reveal from the toggle.
  - It must call `apply()` exactly once. Under reduced motion, or when `startViewTransition` is unavailable, call `apply()` directly.
- **Hero on phones:** the hero CTAs are hidden at 760px and below, because the dock carries Call, WhatsApp and Directions right below.
- **`--strip-h`** reserves the pickup strip's height at scroll 0.
- **React islands:** never put `display: contents` on the root element an island renders. Astro's `client:visible` watches that element, and an element without a box never hydrates.
- **Numerals:** Hubot Sans draws a barred zero ("5.0" can read as "5.θ" under the chrome gradient). For big numbers, lower the chrome horizon (`background-size: 100% 150%`) or set them in Mona Sans heavy and wide.
