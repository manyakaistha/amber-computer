# Tern pitch deck (Kaya AI Grand Challenge, Track 01)

Ten slides, the track's limit (8 to 10; no appendix). The art direction is "the crew behind Amber"
([ART_DIRECTION.md](ART_DIRECTION.md)). Amber, the AI agent, is drawn in amber. It delegates to Tern, a teal crew of
specialist agents. An owl keeps the ledger, and a human project manager holds the approval stamp and the stop button.
Every character and illustration is hand-authored SVG in `art/`. There is no image generation and no stock art.

| Output | What |
|---|---|
| `pitch.pptx` | editable deck: native text, the scene art as each slide's background, real screenshots as images, speaker notes with sources on every slide |
| `pitch.pdf` | LibreOffice export of `pitch.pptx` |
| `renders/slide-NN.png` | 1600 × 900 page renders of the PDF, used for visual QA |
| `FACTS.md` | claim-by-claim fact check with `path:line` sources |

## Build

Requirements: Node 20 or newer, Google Chrome (Playwright drives it through `channel: "chrome"`), Python 3 with
Pillow, LibreOffice (`soffice`), and Poppler (`pdftoppm`).

```bash
cd docs/deck/pitch
npm install
npm run build        # art (SVG → PNG) → deck (pptxgenjs) → render (soffice → pdf → png)
```

| Step | Script |
|---|---|
| `npm run screens` | `build/capture-screens.mjs` captures Mission Control at 1600 × 1000 from a running demo, then `build/crop-screens.py` makes deck crops. To start the demo, run `uv run --all-packages python scripts/demo.py --fresh --dir <tmp> --token pitchdeck --amberd-port 18700 --demo-port 18710 --ui-port 15173` from the repo root |
| `npm run art` | `build/render-art.mjs` composes `art/scenes/slide-*.svg` from `art/characters/*.svg` and rasterizes them to `art/png/` |
| `npm run deck` | `build/build-deck.mjs` writes `pitch.pptx`; shared geometry is in `build/geometry.mjs`, tokens in `build/layout.mjs` |
| `npm run render` | `build/render-deck.sh` hands the macOS Rockwell, Arial and Courier New fonts to an isolated LibreOffice profile, so the export does not substitute them |

## Screenshots and crops

Every screenshot on a slide is a real 1600 × 1000 capture, zoomed to one region so it reads at slide size. The crop
boxes (CSS px of the capture) live in one file, `build/crops.json`; `build/crop-screens.py` cuts them and
`build/geometry.mjs` sizes each slot from the same boxes, so a crop is never stretched.

| Slide | Crop | Source capture |
|---|---|---|
| 6 | `decide` (hero), `watch`, `cited`, `ledger` | `assets/screens/job-*.png`, captured from the demo by `npm run screens` |
| 7 | `activity` (hero strip) | `assets/screens/activity/02-waiting-on-you.png`, the redesigned Activity page from `feat/kaya-live` |
| 8 | `voice-speaking` | `assets/screens/integrated/voice-speaking.png`, the composer while Tern speaks, from `feat/kaya-live` |

Slide 7's chat bubble is typeset, not a screenshot: it carries Tern's kill message from `feat/kaya-live` with the
reason recorded in `assets/screens/activity/05-stopped-by-you.png`. To change a crop, edit `build/crops.json`, then
run `python3 build/crop-screens.py && npm run build`.

## Placeholders and limits

- Team names: `{{TBD: team names and affiliations}}` on slide 10.
- Voice (slide 8), the Activity page and Stop (slides 5 and 7) shipped on `feat/kaya-live`, not on this branch. The
  voice figures are local measurements (first audio about 0.25 s; a second live run 248–332 ms to first byte; stop in
  about 40 ms, 36–56 ms). They were not re-measured for this deck; FACTS.md rows 20 and 21 give what the committed
  E2E report supports and what was only relayed.
- Accuracy numbers come from one synthetic fixture and its oracle. No variant-suite numbers exist. Live cost per
  run is INCONCLUSIVE.
