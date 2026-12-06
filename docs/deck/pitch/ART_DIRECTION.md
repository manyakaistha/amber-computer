# Art direction: "Mineral & Abyss" (v3)

**Tern** is the durable MCP harness of AI agents that **Amber** calls when procurement takes weeks. The story, verified facts (`FACTS.md`), and 10-slide arc are unchanged; the design system has been rebuilt from the ground up as an HTML-first investor deck (`web/index.html`) exported directly to `pitch.pdf`.

## Why v2 ("Dusk lookout") still read as AI-made (5-bullet diagnosis)

1. **Complementary shader mud on every slide.** Blending green-teal (`#0A2C2F`) straight into warm amber (`#FF9A2E`) crossed `(132, 99, 46)` khaki-olive mud in the middle of Slides 1–5, 9, and 10, while Slide 8's sphere became a featureless yellow-brown blob.
2. **AI-template typography (`Instrument Serif`).** Single-weight narrow condensed serif at tight leading (`0.95`) paired with tracked mono-caps kickers and grey sans paragraphs signaled 2025 AI landing-page templates rather than mission-critical infrastructure, and lacked tabular authority for financial and engineering figures.
3. **One repeated template ("headline over smoked rounded glass box").** Slides 2, 3, 4, 9, and 10 recycled the identical dark rounded slab (`tintOpacity: 0.62`, `warp: false`) stuffed with dense prose paragraphs instead of concise investor hierarchy.
4. **Oily rainbow chrome & pasted white UI rectangles.** `liquid-logo` at `refraction: 0.015` split into garish RGB oil fringes and punched a muddy hole through the tile; Slides 6–8 dropped tiny or fragmented light-mode screenshots (`#F4F7F5`) onto a pitch-dark void.
5. **Sticker-style characters clashing with enterprise UI.** Heavy 6 px dark outlines, pink blush ovals, sweat drops, gritted teeth, and empty speech bubbles clashed with Tern's surgical $1.45M procurement interface.

## The direction: "Mineral & Abyss"

Architectural industrial telemetry meets Swiss editorial clarity. Two deliberate tonal polarities replace the murky middle ground:

- **Abyssal Slate** (Slides 1–5, 8–10): Deep mineral water (`#060D0F` → `#0B1C20` → `#103538`) lit with high-contrast signal ink — **never blending amber and green-teal across a single gradient plane**.
- **Mineral Porcelain** (Slides 6–7): Sampled directly from Tern's real product UI (`#F2F6F4` → `#E4ECE8`), turning Mission Control and Activity into native luminous spreads with zero pasted-rectangle seams.

### Palette

| Polarity | Token | Hex | Role |
|---|---|---|---|
| Dark | `ABYSS` / `SLATE` / `PINE` | `#060D0F` / `#0B1C20` / `#103538` | Stage fill & monochromatic water shaders |
| Dark | `PAPER` / `MUTED` | `#F2EFE9` / `#B8C7C5` | Primary headlines & body (AAA contrast) |
| Dark | `SEA` / `AMBER` / `CORAL` | `#5EEAD4` / `#FFB03A` / `#FF8577` | Tern/MCP signal · Amber/eval figures · Stop/critical |
| Light | `PORCELAIN` / `MIST` | `#F2F6F4` / `#E4ECE8` | Daylight mineral field matching real Tern UI |
| Light | `INK` / `INK_MUTED` | `#0B1F21` / `#455A5C` | Headlines & captions on porcelain (AA+/AAA) |
| Light | `PINE_BRAND` / `UMBER` / `CRIMSON` | `#124547` / `#9A5610` / `#B83B32` | Tern brand · Amber accent · Stop signal on light |

### Type & Grid (1600 × 900 stage, 12-column Swiss grid, 96 px margins)

- **Display & KPI Numerals:** **Clash Display** (`ClashDisplay-Variable.ttf`, weights 500–600, tracking `-0.03em` to `-0.04em`, `tabular-nums`). Cover wordmark `164px`; slide titles `48–56px`; hero KPIs `56–72px`.
- **Body & Subheads:** **Switzer** (`Switzer-Variable.ttf`, weights 400–600, line-height `1.32–1.40`). Minimum `14pt` (`23.3px` at 1600×900? No: `14pt` = `18.67px` CSS / `14pt` in 960pt stage = `23.3px` — enforced `>= 18.7px` CSS / `>= 14pt` everywhere).
- **Telemetry & Code:** **JetBrains Mono** (`JetBrainsMono-Variable.ttf`, weight 500, `tabular-nums`) for MCP tool names, eval tags (`eval T-05`), `STALE_NONCE`, and quiet section indices.
- **Hierarchy & Composition:** Every slide has one dominant focal idea and a distinct layout (cover sculpture, tension split, protocol bridge, horizontal DAG spine, 4 vertical pillars, full-bleed product hero, activity spread + stop receipt, acoustic waveform stage, tiered eval ledger, proportional 40/30/20/10 scorecard). `1px` architectural hairlines replace boxes on 6 slides.

### GPU Shader Libraries (Real WebGL, live in `web/index.html`, GPU-baked at 3200×1800 for `pitch.pdf` & reduced-motion/no-WebGL stills)

- **`@shadergradient/react`** (`lightType: "3d"`, `grain: "off"`, offline-safe): 5 families — `horizon` (Slides 1, 10), `abyss` (Slides 2, 4, 5, 9), `handoff` (Slide 3, routed through obsidian `#07111A` with zero green channel so amber never turns olive), `porcelain` (Slides 6–7 subtle daylight mineral wash), and `acoustic` (Slide 8 compact Amber-to-Obsidian harmonic sphere paired with an SVG concentric acoustic reticle + 29-bar speech waveform).
- **`paper-design/liquid-logo`** (Brand mark ONLY, strictly **2 slides** ≤ 3): Re-tuned to **brushed liquid titanium** (`refraction: 0.0024`, `edge: 0.22`, `patternBlur: 0.014`, `liquid: 0.035`, `patternScale: 1.45`, `#F4F1EA` / `#081A1F`) — eliminating rainbow RGB fringes. Slide 1 renders the pure sculpted `tern` wings (`520×520`); Slide 10 renders the `tile` seal (`152×152`).
- **`dashersw/liquid-glass-js`** (Information-bearing payloads ONLY, **4 slides**): Re-tuned with `tintOpacity: 0.28–0.36`, subtle optical `warp`, `edgeIntensity: 0.03`, `rimIntensity: 0.11`, and diagonal specular bevels. Used exclusively for Slide 3's Amber MCP goal card, Slide 6's single large Mission Control hero frame, Slide 7's Activity frame + dark Stop receipt, and Slide 8's live voice composer dock.

### Hand-Drawn Editorial SVG Cast

Every member of the cast (`amber-juggle`, `amber-talk`, `crew-scout`, `crew-tally`, `crew-checkers`, `crew-forecast`, `owl-ledger`, `pm-approve`, `pm-stop`, `prop-stop-button`, `tern-fly`) is redrawn by hand as **lineless architectural editorial spot illustrations** (`art/characters/*.svg`, `viewBox="0 0 400 400"`): planar 2-tone color blocking in deck tokens, 1.5 px directional rim light, crisp 2.5 px internal technical linework, minimalist capsule eyes, zero cartoon outlines, zero pink blushes, zero gag props. Characters act inside compositions (e.g., crew perched above Step 3 on Slide 4) rather than floating as margin stickers.
