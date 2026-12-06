# Art direction: "Dusk lookout"

The story has not changed. **Amber** (an AI agent, amber) delegates long, messy procurement work to **Tern**, a crew
of teal specialist agents working over MCP. A ledger-keeping owl never sends anything twice, and a human project
manager holds the approval stamp and the stop button. Colour still carries the story: **amber is the caller and the
light**, **teal (sea) is Tern**, **coral is stop or critical**.

What changed is the look. The first version was judged "the most AI-looking pitch deck... it looks very, very cheap".
This file records why, and the direction that replaced it.

## Why the first deck read as AI-made and cheap (diagnosis, December 2026)

Measured against the renders at commit `c14e151` (see `review/before-after-*.png`):

1. **One template, ten times.** Every slide had the same skeleton: a centred slab title, a grid of white
   rounded cards, a mascot parked in a corner and a page number. Nothing changed scale or rhythm from slide to slide,
   so the eye had no reason to move. That sameness is the strongest "generated" signal.
2. **Boxes around everything.** Each fact sat in its own outlined card, so a stat, a tool name and a disclaimer all
   carried the same visual weight. With no hierarchy, the deck looked like an admin dashboard.
3. **Default-sounding type.** Rockwell Bold over Arial and Courier New are system fonts, and the slab plus Arial
   pairing is the stock "friendly startup" look. Titles were all centred, all the same size, and set in title
   case with full stops.
4. **Borrowed chrome.** Every screenshot had fake macOS traffic-light dots, along with rotated "NEW" and
   "STOPPED BY YOU" stamps and a dotted grid paper background. These are template ornaments, not ideas.
5. **Flat colour on cream.** The cream (sage) background with saturated amber and teal fills had no light and no
   depth, so the deck looked like printed clip art.
6. **Sticker characters as filler.** Thick 6 px ink outlines and contact shadows made the characters into stickers.
   They were placed wherever space was left over (slide 10 had a row of seven) rather than composed.

## The direction

**Dusk lookout.** Tern is a seabird that keeps watch over long jobs, so the deck is set at dusk on deep water.
The field is near-black sea-teal, lit by one low amber light that comes from the side Amber is on, and there is
always only one light. Text is set like an editorial magazine, with a big condensed serif against a quiet
grotesque, straight onto the dark water. Material is used only where it means something: smoked liquid glass
holds dense information, and a chrome Tern tile is the single brand object.

### Light and colour: ShaderGradient

- Every background is a real `@shadergradient/react` frame (WebGL), never a CSS gradient. The families are in
  `build/deck-spec.mjs` → `GRADIENTS`:
  - `horizon`: cover and close;
  - `deep`: content slides, with a dimmer ember so body text holds AA contrast;
  - `handoff`: slide 3, warm behind Amber on the left and teal toward Tern on the right;
  - `bench`: the screenshot slides, the calmest field, so the light UI reads first;
  - `orb`: voice; the sphere is lit amber and falls into dusk, like a planet's terminator.
- **Never blend amber straight into teal.** They are complements, so a direct blend turns olive, and olive mud was
  the first thing wrong in the early bakes. `color1` is always `DUSK` (`#0A2C2F`), a near-black teal, so the light
  falls off through dusk brown, and the brighter teal (`color3`) sits away from the light.
- Grain is off. Its post-processing pass adds coarse colour noise and shifts the palette red.
- Text tokens (`C` in the spec):

  | Token | Hex | Use |
  |---|---|---|
  | NIGHT | `#06161A` | stage fill |
  | PAPER | `#F5F0E6` | primary text, warm white |
  | MUTED | `#D2DDD9` | secondary text |
  | SEA | `#8FE3D5` | Tern: kickers, captions, tool names |
  | AMBER | `#FFB547` | Amber, key numbers, section heads on glass |
  | AMBER_SOFT | `#FFD597` | small labels on warm glass |
  | CORAL | `#FF9C8F` | stop and critical |

### Type

- **Instrument Serif** for display: titles at 54 to 66 pt, 200 pt on the cover, numerals at 60 pt, and the
  italic for the cover subtitle and Amber's quote.
- **IBM Plex Sans** for body text at 15 to 22 pt. Heads inside groups are set in SemiBold, not bold.
- **IBM Plex Mono Medium** for kickers, captions, tool names and eval sources, at 14 pt with 1 to 2 pt of
  tracking, in capitals for kickers.
- All three are OFL static TTFs in `assets/fonts`. The pptx names them, LibreOffice gets them through an isolated
  profile, and the web deck loads them with `@font-face`. Nothing on a slide is under 14 pt; this is enforced.
- Titles are set flush left and never centred, and slide numbers are gone.

### Material: liquid glass and liquid metal

- **Glass** (dashersw/liquid-glass-js shaders, vendored and reimplemented as `web/src/glass.js`) is used in only
  three ways:
  - smoked slabs behind dense text;
  - a thin frame around each real screenshot;
  - beads for the five steps on slide 4.

  The glass refracts the live gradient canvas underneath it, so it is real refraction, not a blur filter. There
  are never more than two slabs on a slide.
- **Metal** (paper-design/liquid-logo shader, vendored, with the logo-to-bevel preprocessing ported to
  `web/src/metal.js`) is used only on the Tern tile: the app squircle with the wing pairs cut out. It appears on
  the cover (large), as a section mark on slide 3, and on the close.

### Characters

The hand-drawn SVG cast in `art/characters/` is kept and restyled at render time by `build/render-art.mjs`:
- the sticker ink outline is removed;
- interior detail lines stay, at 2.5 px;
- the contact-shadow ellipse is dropped, and the deck casts a real drop shadow.

A character appears only where it acts on that slide: Amber juggling (2), Amber talking (3), the crew (4), one
figure per promise (5), the PM at the stop button (7). Never as filler.

### Composition rules

- One focal idea per slide. Scale does the hierarchy: one huge thing, then everything else small.
- Text sits on dark water or on smoked glass, never on the light. `build/check-contrast.py` measures every text run
  against the baked pixels under it and requires WCAG AA.
- Hairlines (1.5 px, 16 to 22% opacity) replace boxes wherever a group only needs separating.
- No emoji, icon fonts, stock art, AI-generated images, fake window chrome, stamps or dotted backgrounds.
- Screenshots are real captures, cropped to one region, framed in glass, with a mono tag and a quiet caption above.

## Cast (source art in `art/characters/`, `viewBox 0 0 400 400`)

| File prefix | Character | Silhouette and props |
|---|---|---|
| `amber-*` | **Amber**, the delegating agent | rounded amber drop body, antenna with a glowing bulb, headset mic, mitten arms |
| `crew-scout` | **Scout**, document parser | round teal body, white hard hat, giant magnifying glass |
| `crew-tally` | **Tally**, bid leveler | squarish teal body, white hard hat, balance scale |
| `crew-checkers` | **Checkers**, spec compliance | tall capsule body, white hard hat, clipboard with ticks and one cross |
| `crew-forecast` | **Forecast**, schedule risk | short wide body, white hard hat, a sign with a bell curve, a die |
| `owl-ledger` | **Ledger**, the ledger-keeper owl | teal owl, round spectacles, a big ledger book, a rubber stamp |
| `pm-*` | **The PM**, a human approver | flat human, amber hard hat, vest, a stamp or the stop button |
| `prop-*` | props | the red stop button on a hazard base, envelopes, PDF pages |

Source SVGs still follow their original drawing rules: flat fills, one highlight and one shade per body, light from
the upper left, and ink `#10282B` for lines. The restyle depends on that ink value, so keep it when adding a
character.
