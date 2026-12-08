# Video explainer pages

Self-contained HTML/CSS/JS pages that the video recorder drives through `page.evaluate`. No network requests, no external fonts (system Iowan Old Style / SF Pro / SF Mono). Everything runs from `file://` in headless Chromium. Motion is CSS transitions and Web Animations, nothing random.

| File | Viewport | Purpose |
|---|---|---|
| `stage.html` | 1920×1080 @2x | Full-frame explainer scenes: title, flow diagram, chapter, end, blank, split backdrop |
| `amber.html` | 800×960 @2x | "Amber console": a warm-dark stand-in Amber client that shows the real MCP calls |
| `overlay.html` | 1920×1080 @1 | Transparent overlays for PNG export (`screenshot(omit_background=True)`) |
| `shared/tokens.css`, `shared/brand.js` | | Tern tokens (from `apps/mission_control/src/design.css`), the Tern mark (from `TernMark.tsx`), the Amber orb |

Amber has no logo here: it is the text wordmark "Amber" with a neutral amber orb, captioned "Kaya's procurement agent".

## stage.html — `window.stage`

- `show(scene, data) → Promise` crossfades to a scene and resolves once its entrance has settled (≤1.2 s).
  - `'title'` `{kicker, title, subtitle}`. A two-sentence title becomes a dark/light diptych: Amber's sentence on the warm side, Tern's on the cool side. Any other title renders as one centred headline.
  - `'flow'` `{}`. The "How an order travels" diagram, starting at step 0.
  - `'chapter'` `{index, title, subtitle, tone?}`. The optional `tone:'amber'` gives a dark warm variant; the default is the Tern canvas.
  - `'end'` `{title, lines:[…], url}`
  - `'blank'` plain Tern canvas, `'split'` the warm→cool backdrop that sits behind split-screen windows.
- `flowStep(n) → Promise` for n = 0..6. Steps are cumulative and the newest one is emphasised. Going backwards also works.
  0 all nodes dim · 1 Amber + order bubble · 2 packet on the wire + MCP/header annotations · 3 amberd + its three chips · 4 the nine MCP servers fan out (specialists, then connectors) with looping pulses · 5 Tern + its chips · 6 the return path to Amber, labelled "status · evidence · PO draft".

## amber.html — `window.amber`

Every method returns a Promise that resolves when its animation is done.

- `reset()`
- `order(text)` types at about 40 chars/s, presses "Send to Tern", then collapses the composer into an "Order sent" card in the log.
- `request({id, tool, args, headers})` adds an outbound `→ tools/call` card with a "sending…" indicator.
- `response({id, ok, ms, result, summary})` completes the card with `← 200 OK · N ms` (or a red `← Error`), the result JSON and an optional prose summary.
- `note(text, {kind})` where kind is `'info' | 'time' | 'success' | 'warn'`. A `time` note renders as a centred divider.
- `status({job_id, status, label})` sets the header pill. Colours: RUNNING amber, WAITING_HUMAN sage, SUCCEEDED green, CANCELLED red.
- `focus(id)` scrolls the card into view and glows it.

JSON display rules:
- Strings are cut to 60 chars with "…".
- Objects nested deeper than 2 levels show as `{…}`, arrays as `[…]`.
- Arrays show their first 6 items, then "… N more".
- `Authorization` always shows as `Bearer ••••••`. Other header values are cut to 22 chars.

## overlay.html — `window.overlay`

- `ready` is a Promise that resolves once fonts and layout are ready.
- `render(spec) → Promise` clears the page and draws exactly one overlay on a transparent body:
  - `{kind:'caption', text, sub?}` a lower-third glass pill (serif, 40px).
  - `{kind:'kicker', text}` top-left, with a live dot.
  - `{kind:'label', text, x, y, tone:'amber'|'tern'}`. Text before " · " is set as the bold uppercase lead.
  - `{kind:'callout', text, rect:{x,y,w,h}, side}` an amber ring, a connector line and a label. It also lightly dims the rest of the frame (18%) as a spotlight. The label is clamped inside the frame.
  - `{kind:'badge', text}` top-right, with a fast-forward glyph.

## Preview

Open any page directly in Chrome. Add `?demo=1` to autoplay every state in a loop, for example `stage.html?demo=1`, `amber.html?demo=1` or `overlay.html?demo=1` (the overlay demo shows on a checkerboard).

## Verify

```sh
uv run --no-project --with "playwright==1.57.0" python -I video/pages/_check.py
```

The script drives every API state and fails on:
- console or page errors
- network requests other than `file://` or `data:`
- flow boxes overlapping or leaving the frame, or clipped chip text
- title text crossing the seam
- the bearer token leaking
- overlay backgrounds that are not transparent

Screenshots are written to `var/video/pages-check/`. Overlays are composited onto a half-dark, half-light background, and the raw alpha PNGs are saved as `*-alpha.png`.
