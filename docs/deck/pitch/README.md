# Tern pitch deck (Kaya AI Grand Challenge, Track 01 — v3 "Mineral & Abyss")

Ten slides (Track 01 limit: 8–10; no appendix). Built **HTML-first** (`web/index.html`) with live WebGL shaders and exported directly to 16:9 vector **`pitch.pdf`** via headless Chrome — no PPTX required.

The art direction is **"Mineral & Abyss"** ([ART_DIRECTION.md](ART_DIRECTION.md)): dual tonal polarity pairing deep Abyssal Slate water (Slides 1–5, 8–10) with warm Mineral Porcelain sampled directly from Tern's real UI (Slides 6–7), paired with **Clash Display**, **Switzer**, and **JetBrains Mono** (vendored locally in `assets/fonts/`), brushed liquid-titanium branding (`paper-design/liquid-logo`), optical WebGL glass (`dashersw/liquid-glass-js`), anti-mud `@shadergradient/react` planes/spheres, and a hand-drawn architectural editorial SVG cast (`art/characters/`). Zero AI image generation, zero stock art, zero external network requests.

| Output | What |
|---|---|
| `web/index.html` | Interactive live WebGL deck (open directly from disk — no server, no CDN). Arrow keys / click to navigate, `N` toggles sourced speaker notes. Automatically uses GPU-baked stills on `prefers-reduced-motion` or when WebGL is unavailable. |
| `pitch.pdf` | 16:9 (`1600×900`) vector PDF exported directly from `web/index.html?print=1` via Chrome, with embedded fonts, crisp SVG characters, high-DPI real screenshots, and 3200×1800 GPU-baked WebGL shader/glass/metal layers. |
| `renders/slide-NN.png` | 1600×900 page renders rasterized directly from `pitch.pdf` via `pdftoppm`, used for visual QA. |
| `review/before-after-*.png` | Side-by-side before/after contact sheets comparing v2 (`ea169da`) vs v3 across all 10 slides. |
| `review/web/slide-NN.png` | Live 60 fps browser verification captures (`check-web.mjs`). |
| `ART_DIRECTION.md` | One-page studio diagnosis, "Mineral & Abyss" direction, palette, type system, and library usage. |
| `FACTS.md` | Claim-by-claim fact check with `path:line` sources (ground truth). |

## Build & Verify

Requirements: Node 20+, Google Chrome (via Playwright `channel: "chrome"`), Python 3 with Pillow, and Poppler (`pdftoppm`).

```bash
cd docs/deck/pitch
npm ci
npm run build        # crops → web bundle → pitch.pdf + renders → facts check
```

| Command | What it does |
|---|---|
| `npm run crops` | `build/crop-screens.py` cuts tight, projector-readable crops from `assets/screens/` using `build/crops.json`. |
| `npm run shaders` | **GPU step (committed outputs).** `build/bake-shaders.mjs` renders `@shadergradient/react`, `liquid-glass-js`, and `liquid-logo` on the real GPU at 3200×1800 into `art/gradients/*.png` and `art/bg/slide-NN.jpg`. |
| `npm run web` | `build/bundle-web.mjs` bundles `web/src/` + vendored shader libraries into offline `web/deck.js`. |
| `npm run pdf` | `build/export-pdf.mjs` exports `web/index.html?print=1` to `pitch.pdf`, rasterizes `renders/slide-NN.png`, and checks >= 14pt typography, zero overflow, zero broken images, and zero console/network errors. |
| `npm run check` | Runs `check-facts.mjs` (every rendered number verified against `FACTS.md` + `build/notes.mjs`), `check-contrast.mjs` (WCAG AA against real baked pixels), and `check-web.mjs` (live 60 fps walk, `prefers-reduced-motion`, no-WebGL fallback, and Retina 2× alignment). |
| `npm run compare` | `python3 build/before-after.py ea169da` writes the 10-slide v2-vs-v3 contact sheets to `review/`. |

## Fonts & Vendored Libraries

- **Vendored local variable fonts (`assets/fonts/`):** `ClashDisplay-Variable.ttf`, `Switzer-Variable.ttf` (ITF Fontshare Free Font License), `JetBrainsMono-Variable.ttf` (SIL OFL 1.1). Embedded automatically into `pitch.pdf` by Chrome.
- **`@shadergradient/react`** (MIT), **`web/vendor/liquid-glass-js/`** (MIT, dark-tint luminance guard added at line 261), **`web/vendor/liquid-logo/`** (PolyForm Shield 1.0.0 — keep LICENSE alongside).

## Placeholders & Honest Scope

- Slide 10 names Team Terner and carries the independent/synthetic-data disclaimer (all vendors, people, prices and quotes are fictional).
- Voice figures on Slide 8 quote the committed local Mac E2E measurements (`248–310 ms` TTFB over 5 requests, `37 ms` tap-to-stop; see `FACTS.md` rows 20–21).
- Accuracy figures come from one synthetic fixture and its oracle; live cost per run remains `INCONCLUSIVE`; the planning ESTIMATE is about $1.09 per flagship run (slide 9, FACTS.md row 13d).
