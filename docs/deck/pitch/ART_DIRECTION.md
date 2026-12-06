# Art direction: "Obsidian, Vermilion & Travertine" (v3)

**Tern** is the durable MCP harness of AI agents that **Amber** calls when procurement takes weeks. The story, verified facts (`FACTS.md`), and 10-slide arc are unchanged; the deck is built HTML-first (`web/index.html`) and exported directly to 16:9 vector `pitch.pdf` via headless Chrome.

## Why v2 ("Dusk lookout") still read as AI-made (5-bullet diagnosis)

1. **Complementary orange-and-teal shader mud.** Blending green-teal (`#0A2C2F`) straight into warm amber (`#FF9A2E`) crossed `(132, 99, 46)` olive mud across Slides 1–5, 9, and 10, while Slide 8's orb became a smooth featureless potato.
2. **AI-template typography (`Instrument Serif`).** Single-weight narrow condensed serif at tight leading (`0.95`) paired with tracked mono-caps kickers and grey sans paragraphs signaled generated landing-page templates and lacked tabular authority for investor numbers.
3. **One repeated template ("headline over smoked rounded glass box").** Slides 2, 3, 4, 9, and 10 recycled the same opaque dark rounded slab (`tintOpacity: 0.62`, `warp: false`) stuffed with prose walls.
4. **Oily rainbow chrome & mismatched screenshot borders.** `liquid-logo` at `refraction: 0.015` threw garish RGB oil fringes; Slides 6–8 dropped tiny or fragmented light-mode screenshots onto a flat dark void with non-concentric borders.
5. **Sticker-style characters clashing with enterprise UI.** Thick 6 px dark outlines, pink blush ovals, sweat drops, gritted teeth, and empty speech bubbles clashed with Tern's $1.45M procurement interface.

## The direction: "Obsidian, Vermilion & Travertine"

A sculptural, heavily textured architectural monograph aesthetic — deliberately avoiding both orange-and-green and AI purple-and-blue palettes. Two tactile tonal polarities carry the deck:

- **Volcanic Obsidian & Crimson-Vermilion Silk** (Slides 1–5, 8–10): Dramatic 3D `@shadergradient/react` `waterPlane` silk folds (`#0E0B0D` obsidian troughs, `#A63228`–`#C42A2B` crimson-vermilion waves, `#7A5B4B` smoked bronze ridges) rendered with built-in GPU `grain: "on"` (`grainBlending: 0.48–0.52`) plus an offline fine-art 35mm SVG `feTurbulence` film grain layer.
- **Textured Warm Travertine** (Slides 6–7): Sculpted daylight stone-paper `waterPlane` (`#F2EDE6` → `#D8CCC0`) with rich tactile risograph/cotton-rag grain, giving Tern's real light-mode product UI a gallery-plate ground with exact concentric rounded screenshot frames (`r_inner = 18px` inside `r_outer = 30px` daylight glass).

### Palette

| Polarity | Token | Hex | Role |
|---|---|---|---|
| Dark | `ABYSS` / `CRIMSON` / `BRONZE` | `#0B090A` / `#C42A2B` / `#7A5B4B` | Sculpted `waterPlane` silk waves + heavy grain |
| Dark | `PAPER` / `MUTED` | `#F4EFE8` / `#D2CBC2` | Primary headlines & body (WCAG AA/AAA) |
| Dark | `TITANIUM` / `AMBER` / `CORAL` | `#D8E2E9` / `#F5B041` / `#FF8876` | MCP code & kickers · Amber & money · Critical/stop |
| Light | `TRAVERTINE` / `STONE` | `#F2EDE6` / `#D8CCC0` | Grained warm travertine `waterPlane` (Slides 6–7) |
| Light | `INK` / `INK_MUTED` | `#151211` / `#3F3935` | Headlines & body on travertine (AA+/AAA) |
| Light | `PINE_BRAND` / `CRIMSON` | `#1E3235` / `#9E211A` | Tern labels & Stop telemetry on light |

### Type & Grid (1600 × 900 stage, 12-column Swiss grid, 96 px margins, locked `y=52` top rhythm)

- **Display & KPI Numerals:** **Clash Display** (`ClashDisplay-Variable.ttf`, weight 500–600, relaxed `-0.014em` tracking + `0.14em` word-spacing, `tabular-nums`, Switzer oval `0` for standalone zeros).
- **Body & Subheads:** **Switzer** (`Switzer-Variable.ttf`, weights 400–600, `1.38–1.46` line-height, enforced `>= 19px` / `>= 14.25pt` everywhere).
- **Telemetry & Code:** **JetBrains Mono** (`JetBrainsMono-Variable.ttf`, weight 500) for MCP tool names, eval tags (`eval T-05`), `STALE_NONCE`, and quiet section indices.
- **10 Distinct Layouts:** Cover sculpture (1), tension split (2), protocol bridge (3), bracketed horizontal DAG spine (4), 4 vertical pillars (5), single Retina hero UI spread (6), Activity banner + obsidian Stop receipt (7), centered acoustic waveform stage (8), tiered semantic eval ledger (9), and proportional `40/30/20/10` closing scorecard (10).

### GPU Shader Libraries (Real WebGL, live at 60 fps in `web/index.html`, baked at 3200×1800 for `pitch.pdf` & reduced-motion/no-WebGL stills)

- **`@shadergradient/react`** (`lightType: "3d"`, `grain: "on"`, offline-safe): `horizon` (Slides 1, 10), `abyss` (Slides 2, 4, 5, 9), `handoff` (Slide 3), `porcelain` (Slides 6–7), and `acoustic` (Slide 8 centered crimson-vermilion harmonic sphere inside a 29-bar SVG speech waveform reticle).
- **`paper-design/liquid-logo`** (Brand mark ONLY, strictly **2 slides** ≤ 3): Re-tuned to brushed liquid titanium (`refraction: 0.0004`, `#F7F2EA` / `#2C282B`, zero chromatic staining), unified `tern` wings on Slide 1 (`590×590`) and Slide 10 (`152×152`).
- **`dashersw/liquid-glass-js`** (Information-bearing payloads ONLY, **4 slides**): Dark-tint luminance guard added at `glass-shaders.js:261` so obsidian glass stays true obsidian. Used exclusively on Slide 3 (Amber MCP goal card), Slide 6 (Mission Control hero frame, concentric `r=30/18`), Slide 7 (Activity frame `r=30/18` + obsidian Stop receipt `r=26`), and Slide 8 (live composer capsule dock `r=39/24`).

### Hand-Drawn Editorial SVG Cast

All 11 cast members (`amber-juggle`, `amber-talk`, `crew-scout`, `crew-tally`, `crew-checkers`, `crew-forecast`, `owl-ledger`, `pm-approve`, `pm-stop`, `prop-stop-button`, `tern-fly`) are hand-authored lineless architectural editorial SVGs (`art/characters/*.svg`, `viewBox="0 0 400 400"`): planar 2-tone shading, directional rim highlights, crisp 2.5 px internal technical details, zero cartoon outlines, zero blush cheeks, zero gag props.
