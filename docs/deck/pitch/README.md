# Tern pitch deck (Kaya AI Grand Challenge, Track 01)

Ten slides, the track's limit (8 to 10; no appendix). The art direction is "Dusk lookout"
([ART_DIRECTION.md](ART_DIRECTION.md)): deep sea-teal water, one low amber light, smoked liquid glass, a chrome Tern
tile, and Instrument Serif with IBM Plex. Every background is a real WebGL shader frame. The characters are the
hand-authored SVG cast in `art/characters/`; there is no image generation and no stock art.

| Output | What |
|---|---|
| `pitch.pptx` | editable deck: every word is native text over each slide's baked shader background; real screenshots as images; speaker notes with sources on every slide |
| `pitch.pdf` | LibreOffice export of `pitch.pptx` |
| `renders/slide-NN.png` | 1600 × 900 page renders of the PDF, used for visual QA |
| `web/index.html` | the same deck in the browser with live shaders (open the file directly; no server, no CDN) |
| `review/` | `before-after-*.png` (the old deck at `c14e151` beside this one) and `web/slide-NN.png` (live web screenshots) |
| `FACTS.md` | claim-by-claim fact check with `path:line` sources |

## Build

Requirements: Node 20 or newer, Google Chrome (Playwright drives it through `channel: "chrome"`), Python 3 with
Pillow, LibreOffice (`soffice`), and Poppler (`pdftoppm`).

```bash
cd docs/deck/pitch
npm ci
npm run build        # art → web → deck → render → check
```

| Step | Script |
|---|---|
| `npm run screens` | `build/capture-screens.mjs` captures Mission Control at 1600 × 1000 from a running demo, then `build/crop-screens.py` makes deck crops. To start the demo, run `uv run --all-packages python scripts/demo.py --fresh --dir <tmp> --token pitchdeck --amberd-port 18700 --demo-port 18710 --ui-port 15173` from the repo root |
| `npm run shaders` | **GPU step, not part of `build`; its outputs are committed.** `build/bake-shaders.mjs` opens the web deck in headless Chrome on the real GPU and saves `art/gradients/<family>.png` (raw ShaderGradient frames) and `art/bg/slide-NN.jpg` (gradient + liquid glass + liquid metal + characters + hairlines, no text), all 3200 × 1800. It logs the WebGL renderer and rejects blank frames. Re-run it after changing a gradient, glass, metal, a character or any geometry in `build/deck-spec.mjs`. `--only=3,4` re-bakes some slides |
| `npm run art` | `build/render-art.mjs` restyles `art/characters/*.svg` (no sticker outline, finer detail lines) and rasterizes them to `art/png/char-*.png` at 3× |
| `npm run web` | `build/bundle-web.mjs` bundles `web/src/` (React, `@shadergradient/react`, the vendored glass and metal shaders) into `web/deck.js` |
| `npm run deck` | `build/build-deck.mjs` writes `pitch.pptx` from `build/deck-spec.mjs`, the single spec for slides, text, colours, fonts, gradients, glass and metal (speaker notes are in `build/notes.mjs`) |
| `npm run render` | `build/render-deck.sh` hands the deck fonts in `assets/fonts` to an isolated LibreOffice profile, exports the PDF and renders PNGs |
| `npm run check` | `build/check-layout.mjs` (in a browser render: real glyph ink, no overflow, collision, crowding, text within 28 px of the edge, or text under 14 pt), `build/check-contrast.py` (WCAG AA for every run against the baked pixels under it), `build/check-facts.mjs` (every number on a slide appears in FACTS.md or the sourced notes) |

Two more checks write review artifacts: `node build/check-web.mjs` walks every web slide live with the keyboard,
screenshots it to `review/web/`, checks the reduced-motion and no-WebGL fallbacks, and fails on any console error
or warning. `python3 build/before-after.py` writes the before/after sheets.

## Web deck

Open `web/index.html` in Chrome. Use the arrow keys, Space or PageUp/PageDown, or click the left or right third of
the slide. `#N` opens slide N.
- **Live (default):** ShaderGradient renders the background, breathing slowly around the baked pose (uTime
  ±0.5 over 16 s), so the light never drifts under text. The liquid-glass panels refract that live canvas every
  frame, and the Tern tile is liquid metal.
- **Stills:** `?still=1` shows the baked `art/bg` JPGs. The deck also switches to stills automatically when the
  system asks for reduced motion, when WebGL is unavailable, or if a live layer fails.

The page needs this folder's layout (`../art`, `../assets`) next to `web/`.

## Fonts and vendored code

- Fonts (`assets/fonts`, SIL OFL 1.1, licence files alongside): Instrument Serif, IBM Plex Sans (static instances),
  IBM Plex Mono. To edit the pptx with the intended look, install them. Without them, PowerPoint substitutes.
- `@shadergradient/react` (MIT) comes from npm.
- `web/vendor/liquid-glass-js/` (MIT, dashersw/liquid-glass-js at `78cb6ccb`) holds the glass shaders, with
  tint uniforms added.
- `web/vendor/liquid-logo/` (PolyForm Shield 1.0.0, paper-design/liquid-logo at `689bb38a`) holds the metal
  fragment shader, with colour uniforms added, and the upstream logo parser that `web/src/metal.js` ports. The
  licence allows this non-competing use; keep the LICENSE file with it.

## Screenshots and crops

Every screenshot on a slide is a real 1600 × 1000 capture, zoomed to one region so it reads at slide size. The crop
boxes (CSS px of the capture, plus an optional `pad` matte) live in one file, `build/crops.json`.
`build/crop-screens.py` cuts them, and `shot()` in `build/deck-spec.mjs` sizes each slot from the same boxes, so a
crop is never stretched.

| Slide | Crop | Source capture |
|---|---|---|
| 6 | `decide` (hero), `watch`, `cited`, `ledger` | `assets/screens/job-*.png`, captured from the demo by `npm run screens` |
| 7 | `activity` (hero strip) | `assets/screens/activity/02-waiting-on-you.png`, the redesigned Activity page from `feat/kaya-live` |
| 8 | `voice-speaking` | `assets/screens/integrated/voice-speaking.png`, the composer while Tern speaks, from `feat/kaya-live` |

Slide 7's chat bubble is typeset, not a screenshot: it carries Tern's kill message from `feat/kaya-live` with the
reason recorded in `assets/screens/activity/05-stopped-by-you.png`. To change a crop, edit `build/crops.json`, then
run `python3 build/crop-screens.py && npm run shaders && npm run build`.

## Placeholders and limits

- Team names: `{{TBD: team names and affiliations}}` on slide 10.
- Voice (slide 8), the Activity page and Stop (slides 5 and 7) shipped on `feat/kaya-live`, not on this branch. The
  voice figures are local measurements (first audio about 0.25 s; a second live run 248–332 ms to first byte; stop in
  about 40 ms, 36–56 ms). They were not re-measured for this deck; FACTS.md rows 20 and 21 give what the committed
  E2E report supports and what was only relayed.
- Accuracy numbers come from one synthetic fixture and its oracle. No variant-suite numbers exist. Live cost per
  run is INCONCLUSIVE.
