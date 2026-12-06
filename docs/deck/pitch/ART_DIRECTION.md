# Art direction: "The crew behind Amber"

The deck is a field manual drawn like a friendly comic. **Amber** (an AI agent, amber-coloured) delegates long,
messy procurement work. **Tern**, our harness, is a crew of small teal specialists who do the work over MCP, watched
by a ledger-keeping owl who never sends anything twice, and checked by a human project manager who holds the stamp and
the red stop button. Colour carries the story: **amber = the caller**, **teal = our harness**, **coral = stop/critical**,
**mint = done once, safely**.

Everything is hand-authored SVG (paths and shapes written in code). No image generation, no stock, no clip art,
no emoji, no icon fonts, no `<text>` inside character files (labels are added on the slide).

## Canvas and coordinates

- Slides: 16:9, 13.333 × 7.5 in. Scene SVGs use `viewBox="0 0 1600 900"` (120 units = 1 inch).
- Character SVGs: `viewBox="0 0 400 400"` unless noted. Character stands on a ground line at **y = 372**, centred on
  x = 200, with a soft contact shadow ellipse (`#10282B`, opacity .14) under the feet. Leave ≥ 12 units padding.
  Transparent background (no background rect).
- Rendered to PNG at 3× by `build/render-svg.mjs` (headless Chrome, transparent).

## Palette (use only these)

| Token | Hex | Use |
|---|---|---|
| INK | `#10282B` | all outlines, eyes, text on light |
| NIGHT | `#0E2629` | dark slide background |
| TEAL | `#15545A` | Tern brand, crew shadow tone |
| TEAL_MID | `#2A8C88` | crew body fill |
| SEAFOAM | `#A6DDD0` | crew highlight, glows on dark |
| SAGE | `#EDF3EF` | light slide background |
| PAPER | `#FBFCFA` | cards, paper props, eye glints |
| AMBER | `#F4A533` | Amber's body, hard hats |
| AMBER_DEEP | `#C9761A` | Amber shadow tone |
| AMBER_GLOW | `#FFD889` | Amber highlight / antenna glow |
| CORAL | `#E5534B` | stop button, critical, "X" |
| CORAL_DEEP | `#A8322C` | coral shadow |
| MINT | `#3FBF8A` | success, "sent once", check marks |
| VIOLET | `#7C5CFF` | voice glow only |
| CYAN | `#2FD0F5` | voice glow only |
| BLUSH | `#F59A8B` | cheeks (opacity .55) |

## Line and shading ("sticker" style)

- Outline: INK, `stroke-width` 6 on the main silhouette, 4 on interior details, 3 on tiny details.
  `stroke-linejoin="round"`, `stroke-linecap="round"` everywhere.
- Flat fills. Each body gets **one** highlight shape (lighter tint, upper-left, no outline) and **one** shade shape
  (darker tint, lower-right, no outline), clipped to the body with a `<clipPath>`.
- Light comes from the upper left. No gradients on characters, except the voice orb and Amber's antenna glow.
- Faces: two INK oval eyes (about 14 × 18) with a PAPER glint circle (r 3.5) at upper right; a simple INK smile stroke;
  BLUSH cheeks. Expressions: happy (default), focused (one eyebrow), worried (brows up, wobbly mouth).
- Silhouettes are chunky and rounded: big head-body, short limbs (rounded rects / capsule paths), mitten hands.
- Every character must read clearly at 140 px tall. Test it.

## Cast

| File prefix | Character | Silhouette and props |
|---|---|---|
| `amber-*` | **Amber**, the delegating agent | rounded gem/drop body in AMBER, small antenna with a glowing AMBER_GLOW bulb, a headset mic, mitten arms |
| `crew-scout` | **Scout**, document parser | round TEAL_MID body, white hard hat, giant magnifying glass held up |
| `crew-tally` | **Tally**, bid leveler | squarish TEAL_MID body, white hard hat, holds a balance scale |
| `crew-checkers` | **Checkers**, spec compliance | tall capsule body, white hard hat, clipboard with MINT ticks and one CORAL cross |
| `crew-forecast` | **Forecast**, schedule risk | short wide body, white hard hat, holds a sign with a bell/fan curve, a die at its feet |
| `owl-ledger` | **Ledger**, the ledger-keeper owl | TEAL owl with round spectacles, a big PAPER ledger book, a rubber stamp |
| `pm-*` | **The PM**, a human approver | simple flat human, AMBER hard hat, MINT/teal vest, holds a big stamp or slams the stop button |
| `prop-*` | props | the red stop button on a hazard base, envelopes, PDF pages, the voice orb |
| `tern-*` | **Tern**, the lookout bird (dashboard mascot) | white seabird with swept wings (echo the app mark: two swept wing pairs), black cap, AMBER beak |

## Typography (on slides, not in art)

Rockwell Bold (slab headlines, construction-signage voice) · Arial (body) · Courier New Bold (ledger lines, stamps, code).

## Composition rules

- One idea per slide, one focal character or diagram. Text ≥ 16 pt body, ≥ 36 pt titles.
- Stamps are the motif: rounded rectangles, double INK outline, rotated −6° to 6°, Courier New Bold caps
  ("SENT ONCE", "CITED", "APPROVED", "STOPPED BY YOU").
- Connectors are hand-drawn: slightly curved INK paths, stroke 5, round caps, small filled arrowheads; dashed for
  "would happen" or "stopped".
- No accent bars, no title underlines, no stock-photo look, no beige.
