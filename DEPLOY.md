# Deploying the Ashu Motors redesign

This file is for whoever deploys the redesigned site, human or Claude. It has everything needed to put the new site live on Render **with manual deploys**, check it, and roll back if anything goes wrong.

**Claude:** read this whole file before doing anything. Then work through "Step by step" in order. Steps marked **(dashboard)** happen in the Render dashboard, which only Shivang can click. Tell him exactly what to click and wait for him to confirm.

---

## In one minute

- The site used to be one hand-written `index.html` that Render served straight from the repo root, with no build step.
- The redesign is an **Astro** project. Render now has to **build** it (`npm ci && npm run build`) and serve the **`dist/`** folder.
- The redesign is on branch **`redesign/astro-3d`**. It sits directly on top of the last live commit `9d9a630`, so merging it into `main` is a fast-forward with no conflicts. Re-check this if `main` gets new commits (see step 3).
- **The one way to break the live site:** deploying the new code with the **old** Render settings. Render would serve the repo root, which no longer has an `index.html`, and the site would return 404. So **change the Render settings first**, then merge, then deploy.

## Render settings

| Setting (Render → the static site → Settings) | Before (old site) | After (new site) |
|---|---|---|
| Branch | `main` | `main` (unchanged) |
| Root Directory | empty | empty (unchanged) |
| Build Command | empty, or something trivial | `npm ci && npm run build` |
| Publish Directory | `.` or `./` (repo root) | `dist` |
| Auto-Deploy | Off / No (manual deploys) | leave as it is |
| Environment → `NODE_VERSION` | not set | `22` |

**Before changing anything, write down or screenshot the current values.** You need them to roll back.

- **Node version.** Astro needs Node **22.12 or newer**. The repo has `.node-version` (`22`) and `"engines": { "node": ">=22.12" }`. Setting `NODE_VERSION=22` in Render's Environment tab makes it explicit. If Render rejects `22`, use a full version such as `22.12.0` or any newer 22.x.
- **Already tested.** A fresh clone with `npm ci && npm run build` builds cleanly. So does the same with `NODE_ENV=production`, so it doesn't matter whether that variable is set.
- **No redirects or rewrites needed.** It is a single page plus static files.

## Step by step

### 0. Preconditions
- You have push access to `ShrivastavaBharti-ai-dev/ashu-motors-website`.
- Node 22.12+ locally (`node -v`).
- Shivang is available to click in the Render dashboard.

### 1. Check the branch locally (Claude can do this)
```bash
git fetch origin
git switch redesign/astro-3d          # or: git switch -c redesign/astro-3d origin/redesign/astro-3d
npm ci
npm run check    # expect: 0 errors, 0 warnings, 0 hints
npm test         # expect: all tests pass (41 at time of writing)
npm run build    # expect: "Complete!" and a dist/ folder with index.html
npm run preview  # serves dist/ at http://localhost:4321/
```
Open http://localhost:4321/ and scroll the whole page once. The 3D car should load after the first scroll, or about 3 seconds after load on a desktop.

### 2. Optional but recommended: a throwaway preview site first
To see the new site on a phone before touching the live one:
- **(dashboard)** New → Static Site → this repo.
- Use branch `redesign/astro-3d`, the build command and publish directory from the table above, and `NODE_VERSION=22`.
- Open the `*.onrender.com` URL it gives on a phone. Delete the preview site afterwards.

### 3. Change the live site's settings (dashboard), before merging
**(dashboard)** On the existing static site that serves `ashu-motors.onrender.com`:
1. Settings → **Build Command** = `npm ci && npm run build`
2. Settings → **Publish Directory** = `dist`
3. Environment → add **`NODE_VERSION`** = `22`
4. Confirm **Auto-Deploy** is Off / No. If it is On, merging in step 4 deploys by itself. That is fine, because the settings are already correct, but the person doing step 5 should know.

Why this order is safe:
- With manual deploys, changing settings does not redeploy anything; the old site keeps running.
- If someone deploys the old `main` with the new settings, the build fails because there is no `package.json`. Render then keeps the last good deploy live.

### 4. Merge the branch into `main` (Claude can do this)
```bash
git fetch origin
git switch main
git pull --ff-only origin main
git log --oneline main..origin/redesign/astro-3d | tail -1    # should list the redesign commits
git merge --ff-only origin/redesign/astro-3d
git push origin main
```
If `--ff-only` fails, someone committed to `main` after `9d9a630`. In that case:
- Run `git merge origin/redesign/astro-3d` (a normal merge) and resolve the conflicts.
- The old `index.html` now lives at `docs/legacy-index.html`. Any new fact on `main` (phone, hours, prices, text) must be moved into **`src/data/business.ts`**, not into an HTML file.
- Run step 1's checks again before pushing.

### 5. Deploy (dashboard)
**(dashboard)** Manual Deploy → **Deploy latest commit**. The build takes about a minute.

The build log should show:
- `npm ci`
- `astro build` … `Complete!`
- the publish of `dist`

If it fails, see Troubleshooting. The old site stays live while a build fails.

### 6. Check the live site (Claude can do this)
```bash
BASE=https://ashu-motors.onrender.com
for p in / /llms.txt /logo.png /hero.jpg /og.jpg /icon-192.png /icon-512.png /favicon-48.png \
         /manifest.webmanifest /robots.txt /sitemap.xml /models/car.glb; do
  printf "%-22s " "$p"; curl -s -o /dev/null -w "%{http_code} %{content_type} %{size_download}B\n" "$BASE$p"
done
# every line must be 200

curl -s "$BASE/" | grep -c 'Car wash &amp; servicing in Madan Mahal, Jabalpur'      # expect 1 or more
curl -s "$BASE/llms.txt" | diff - docs/legacy-llms.txt && echo "llms.txt identical"   # expect identical
curl -sI -H 'Accept-Encoding: br, gzip' "$BASE/models/car.glb" | grep -iE 'content-(encoding|type)'
```
- The last line shows whether Render compresses the 2.7 MB car model. If there is no `content-encoding`, it still works; it just downloads a bit slower on phones. Note it; nothing to fix in code.
- **Speed:** run PageSpeed Insights (https://pagespeed.web.dev/) on the live URL for **Mobile**. Locally the scores were Performance 98, Accessibility 100, Best Practices 100, SEO 100, with the largest first-screen element appearing at about 2.4 s. The budget is Performance ≥ 85 and that load time ≤ 2.5 s. The margin is small, and the live numbers depend on Render's servers.
- **On a real phone (Shivang):**
  - Call opens the dialler with 92329 23964.
  - WhatsApp opens a chat with a pre-filled message.
  - Directions opens Google Maps.
  - The theme toggle (headlight icon) switches light and dark.
  - Scrolling the top section runs the wash cycle on the car (Dust → Snow foam → Rinse → Shine).
  - The "Book in a minute" form builds a sensible WhatsApp message.
- **Optional, for Google:**
  - Rich Results Test (https://search.google.com/test/rich-results) on the live URL should find LocalBusiness/AutoWash and FAQPage.
  - In Search Console, resubmit `sitemap.xml`.

### 7. Rollback (only if the new site is broken)
- **Fastest, if Render offers it:** in the site's Events/Deploys list, roll back to the last deploy from before step 5.
- **Always works:**
  1. Restore the old Build Command and Publish Directory you wrote down. **(dashboard)**
  2. Point Render at the last old commit. Claude can create the branch: `git push origin 9d9a630:refs/heads/legacy-static-site`. Then set Render's Branch to `legacy-static-site` **(dashboard)**.
  3. Manual Deploy → Deploy latest commit **(dashboard)**.

  Later, fix the problem, set the settings and branch back to the "After" values, and deploy `main` again.

## Never do these
- Never deploy the merged `main` with the old settings (Publish Directory `.` and no build). The site would 404.
- Never commit `dist/` or `node_modules/`; both are in `.gitignore`. Render builds `dist/` itself.
- Never put an `index.html` back at the repo root. The page is `src/pages/index.astro`.
- Never use `npm install` as the build command. `npm ci` uses the committed `package-lock.json`, so every build is identical.
- Never remove the footer credit for the 3D car. Its CC BY 4.0 licence requires it.
- Never invent prices, reviews, photos or claims (see the next section).

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Build log: Node version not supported, or syntax errors from `astro` | Node older than 22.12 | Set `NODE_VERSION=22` (or `22.12.0`+) and Clear build cache & deploy |
| Build log: `npm ci` lockfile error | `package.json` changed without updating `package-lock.json` | Locally run `npm install`, commit `package-lock.json`, deploy again |
| Live site returns 404 | Publish Directory is not `dist` | Set it to `dist` and deploy again |
| Live site still shows the old page | Old commit deployed, or cache | Manual Deploy → Deploy latest commit; if still old, Clear build cache & deploy |
| 3D car never appears, only a still picture | By design on low-end devices, data-saver, reduced motion, or `?lite=1` | Check `/models/car.glb` returns 200 and the browser console; the still poster is the fallback |
| Fonts look different | `dist/_astro/fonts/*.woff2` not served | Check those URLs return 200 |

## Project map (for future changes)

**Stack:** Astro 7 (static output) + React islands, GSAP, Lenis smooth scroll, and three.js for the 3D hero.
- `npm run dev`: dev server.
- `npm run check`: type check.
- `npm test`: vitest.
- `npm run build`: build.
- `npm run preview`: preview the build.

| What | Where |
|---|---|
| **Every business fact**: name, phone, address, hours, services, prices, reviews, FAQs, SEO text | `src/data/business.ts`. It is the single source for the visible page, the Google JSON-LD and `/llms.txt`. Change facts here only. |
| Page section order | `src/pages/index.astro` |
| Head tags, JSON-LD, theme script | `src/layouts/Base.astro` |
| Design rules (colours, type, motion, don'ts) | `docs/design-system.md`. Read it before changing anything visual. |
| Colours and spacing | `src/styles/tokens.css`. Two themes: dark "Night bay" and light "Showroom". |
| 3D hero | `src/components/hero/` (scene in `scene/`); notes in `docs/3d-asset-notes.md` |
| 3D car model | `public/models/car.glb`, rebuilt with `scripts/compress-car.mjs` |
| Hero still images (posters) and the share image `/og.jpg` | `scripts/render-poster.mjs` |
| Fonts (cut down to what the site uses) | `src/assets/fonts/`, rebuilt with `scripts/subset-fonts.py`. Read its header before using a new font weight or width. |
| `/llms.txt` (for AI assistants) | `src/pages/llms.txt.ts`. Currently byte-identical to the old site's file (`docs/legacy-llms.txt`). |
| Old site, kept for reference | `docs/legacy-index.html`, `docs/legacy-llms.txt` |
| Screenshot helper | `scripts/shot.mjs`; usage is in its header comment (uses an installed Chrome) |

## Content still needed from Shivang (not blocking the deploy)
1. **Prices.**
   - In `src/data/business.ts`, each service has `priceFrom: { hatchback: null, sedan: null, suv: null }` (bike wash has `{ bike: null }`).
   - Replace `null` with the starting price in rupees, for example `hatchback: 300`. `null` shows "Ask on WhatsApp".
   - Never guess a price.
2. **A real photo of the shop.** `public/hero.jpg` is a stock Unsplash photo of a different car wash, but it is still the business `image` Google gets (in `src/data/business.ts`). Replace the file with a real photo of the Ashu Motors bay, keeping the same filename (landscape JPEG about 1600 px wide, under 400 KB).
3. **After-hours WhatsApp.** Is WhatsApp answered at night? If yes, the top strip could point night visitors to WhatsApp instead of a call.
4. **Fleet plans.** What do the monthly plans for business vehicles include?
5. **The concept car.** Shivang's OK on using the 3D concept car as the hero (credit: "Car Concept" by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, CC BY 4.0, modified).

After any content change, run `npm run check && npm test && npm run build`, look at `npm run preview`, commit, push, then do a Manual Deploy (step 5) and the checks in step 6.
