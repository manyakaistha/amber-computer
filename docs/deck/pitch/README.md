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

## Swappable screenshot slot (slide 7)

The Activity page is being redesigned on `feat/kaya-activity-readable`. Until a screenshot exists, slide 7 shows a
hand-drawn concept (`art/scenes/activity-readable.svg`) with a caption that says it is an illustration. To swap in
the real page:

1. Save a 1600 × 1000 capture as `assets/screens/activity/activity-readable.png`.
2. Run `npm run build`.

The slide then shows the screenshot in a window frame and the caption changes. The slot is defined in
`build/geometry.mjs` (`ACTIVITY_SLOT`, `ACT_SHOT`). The Stop dialog on the same slide is a real capture from
`feat/kaya-live` (`assets/screens/integrated/kill-confirm.png`).

## Placeholders and limits

- Team names: `{{TBD: team names and affiliations}}` on slide 10.
- Slide 7's left panel is an illustration until the screenshot slot is filled.
- Voice (slide 8), the Activity page and Stop (slides 5 and 7) shipped on `feat/kaya-live`, not on this branch. Their
  figures were measured by the feature workers (ElevenLabs time to first audio of about 0.25 s over 5 warm runs;
  barge-in in about 50 ms). They were not re-measured for this deck, and the speaker notes say so.
- Accuracy numbers come from one synthetic fixture and its oracle. No variant-suite numbers exist. Live cost per
  run is INCONCLUSIVE.
