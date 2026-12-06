# Art direction: "Obsidian, Vermilion & Travertine" — Nordic Grid & Ink-Trap Edition (v3)

**Tern** is the durable MCP harness of AI agents that **Amber** calls when procurement takes weeks (**Team Terner.** — Manya Kaistha, P J Vishal). The story, verified facts (`FACTS.md`), and 10-slide arc are unchanged; the deck is built HTML-first (`web/index.html`) and exported directly to 16:9 vector `pitch.pdf` via headless Chrome.

## Why v2 ("Dusk lookout") still read as AI-made (5-bullet diagnosis)

1. **Complementary orange-and-teal shader mud.** Blending green-teal (`#0A2C2F`) straight into warm amber (`#FF9A2E`) crossed olive mud across Slides 1–5, 9, and 10, while Slide 8's orb became a smooth featureless potato.
2. **AI-template typography (`Instrument Serif`).** Single-weight narrow condensed serif paired with generic sans paragraphs lacked structural precision and tabular authority.
3. **One repeated template ("headline over smoked rounded glass box").** Slides 2, 3, 4, 9, and 10 recycled the same opaque dark rounded slab stuffed with prose walls.
4. **Oily rainbow chrome & mismatched screenshot borders.** `liquid-logo` threw garish RGB oil fringes; Slides 6–8 dropped tiny light-mode screenshots onto a dark void with non-concentric borders.
5. **Sticker-style cartoon characters clashing with enterprise UI.** Thick dark outlines, jellybean bodies, dot eyes, and leftover teal fills clashed with Tern's $1.45M procurement interface.

## The direction: Scandinavian Architectural Monograph on Grained Silk & Travertine

A sculptural, heavily grained editorial system deliberately avoiding both orange-and-green and AI purple-and-blue palettes:

- **Volcanic Obsidian & Crimson-Vermilion Silk** (Slides 1–5, 8–10): 3D `@shadergradient/react` `waterPlane` silk folds (`#0E0B0D` obsidian troughs, `#A63228`–`#C42A2B` crimson-vermilion waves, `#7A5B4B` smoked bronze ridges) rendered with GPU `grain: "on"` (`grainBlending: 0.48–0.52`) plus an offline fine-art 35mm SVG `feTurbulence` film grain layer.
- **Textured Warm Travertine** (Slides 6–7): Sculpted daylight stone-paper `waterPlane` (`#F2EDE6` → `#D8CCC0`) with tactile risograph grain framing Tern's real light-mode product UI inside exact concentric rounded borders (`r_inner = 16px` inside `r_outer = 28px` daylight glass).

### Background-Harmonized Ink Palette

| Polarity | Token | Hex | Role |
|---|---|---|---|
| Dark | `ABYSS` / `CRIMSON` / `BRONZE` | `#0B090A` / `#C42A2B` / `#7A5B4B` | Sculpted `waterPlane` silk waves + heavy grain |
| Dark | `PAPER` / `MUTED` | `#F7F3EC` / `#E2D9CD` | Chalk Bone display & Warm Alabaster monospace prose (WCAG AA/AAA) |
| Dark | `SAND` / `GILT` / `SIGNAL` | `#EBDCB8` / `#F4CE8A` / `#FFD2C4` | Champagne kickers & tags · Pale gilt highlights · Luminous alert numerals |
| Light | `TRAVERTINE` / `STONE` | `#F2EDE6` / `#D8CCC0` | Grained warm travertine `waterPlane` (Slides 6–7) |
| Light | `INK` / `INK_MUTED` / `CRIMSON` | `#161211` / `#3A322E` / `#9E1D1A` | Deep Espresso display & mono prose · Vermilion stop telemetry |

### Typography & Strict 12-Column Scandinavian Grid (`1600 × 900`, `72px` margins, `24px` gutters)

- **Ink-Trap Display & KPI Numerals:** **Bricolage Grotesque** (`BricolageGrotesque-Variable.ttf`, SIL OFL, `font-variation-settings: "opsz" 96, "wdth" 96`, weights `600–800`) — unmistakable sculpted ink traps across headlines and tabular numerals, zero standard sans-serif feel.
- **Monospace Body, Subheads & Telemetry:** **IBM Plex Mono** (`IBMPlexMono-Regular/Medium/SemiBold.ttf`, SIL OFL, enforced `>= 19px` / `>= 14.25pt` everywhere, `-0.018em` tracking, `1.44–1.50` line-height) for all body copy, MCP tools, eval tags, and top architectural index rails.
- **Scandinavian 12-Column Grid Discipline:** Every slide locks onto the same 12-column rail (`x = 72..1528`, `1456px` content frame), consistent single-line `NN / 10` top running index, flush-left baselines, `1px` architectural hairlines, and aligned glass/metal edges (Col 1–6 / Col 7–12 halves; Col 1–4 / 5–8 / 9–12 thirds).

### GPU Shader Libraries (Real WebGL live at 60 fps in `web/index.html`, baked at 3200×1800 for `pitch.pdf` & fallbacks)

- **`@shadergradient/react`** (`lightType: "3d"`, `grain: "on"`, offline-safe): `horizon` (Slides 1, 10), `abyss` (Slides 2, 4, 5, 9), `handoff` (Slide 3), `porcelain` (Slides 6–7), and `acoustic` (Slide 8 centered crimson harmonic sphere inside a 29-bar SVG speech waveform reticle).
- **`paper-design/liquid-logo`** (Brand mark ONLY, strictly **2 slides** ≤ 3): Brushed liquid titanium (`refraction: 0.0004`, `#F7F2EA` / `#2C282B`), unified `tern` wings on Slide 1 (Col 8–12) and Slide 10 (Col 11–12).
- **`dashersw/liquid-glass-js`** (Information-bearing payloads ONLY, **4 slides**): Slide 3 (Amber MCP goal card aligned flush to Col 6), Slide 6 (full 12-col Mission Control hero frame, concentric `r=28/16`), Slide 7 (full 12-col Activity frame `r=28/16` + Col 7–12 deep obsidian Stop receipt `r=24`), and Slide 8 (Col 1–6 live composer capsule dock `r=40/25`, exact native `760×60` aspect ratio).

### Hand-Drawn Scandinavian Architectural SVG Cast

All 11 cast illustrations (`amber-juggle`, `amber-talk`, `crew-scout`, `crew-tally`, `crew-checkers`, `crew-forecast`, `owl-ledger`, `pm-approve`, `pm-stop`, `prop-stop-button`, `tern-fly`) are handcrafted architectural vector SVGs (`art/characters/*.svg`, `viewBox="0 0 400 400"`) inspired by Charley Harper, Nordic Bauhaus geometry, and Braun/Teenage Engineering industrial instruments — harmonized strictly to Bone Ivory, Warm Sandstone, Obsidian Charcoal, Champagne Brass, and Vermilion Signal (zero jellybeans, zero cartoon faces, zero leftover teal).
