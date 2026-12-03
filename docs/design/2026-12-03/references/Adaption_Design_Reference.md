# Adaption — Website and Application Design Reference

**Source:** https://adaptionlabs.ai/  
**Inspected:** 30 November 2026  
**Stage:** Public homepage and authenticated application. The application study prioritizes menus, their appearance, and interaction behavior; see Sections 14–18. Data-dependent result screens remain uninspected where this account has no datasets.  
**Purpose:** A practical reference for a designer, developer, or AI building an original website with a similar visual language and level of care.

## 1. How to use this document

Read the design principles first, then the page walkthrough, component specifications, interaction inventory, and implementation blueprint. The visual effect comes from the relationships between typography, empty space, material, and movement. Reusing a pastel gradient alone will not reproduce it.

Evidence labels used throughout:

- **Measured:** Read from the rendered page's DOM, computed styles, attributes, or geometry.
- **Observed:** Seen in screenshots or confirmed by an interaction in the connected browser.
- **Interpretation:** A reasoned explanation of why a design choice works; not a statement from the site's designers.
- **Recommendation:** A proposed implementation approach for a new site; not a claim about Adaption's source code.
- **Destination verified:** A link's actual destination and target were inspected. This does not mean its entire downstream workflow was executed.

Desktop reference measurements were taken with a **1307 × 933 CSS-pixel viewport**, device pixel ratio 2, and a **1292 px page content width** after the vertical scrollbar. Mobile was checked at **390 × 844 CSS pixels**, with a **375 px page content width** after the scrollbar. Later browser sizing differed; use the initial dimensions for the coordinate map below. All coordinates are document coordinates, not fixed viewport positions. Content, counters, media availability, and site versions may change.

The work included visual inspection, scrolling through the entire homepage, desktop category clicks and hover, mobile menu opening and category navigation, computed-style measurements, link inspection, and reading the demo/newsletter destinations. It did not submit forms, create an account, authenticate, contact anyone, or execute product jobs. Screenshots were used for inspection; this file is a textual specification rather than an image archive.

## 2. The design in one description

The homepage is an airy, technical editorial presentation with soft, reflective materials. A pale canvas carries oversized, extremely light sans-serif headings. Compact floating navigation and pill buttons provide controls. Pearlescent 3D forms supply visual richness. The middle uses a faint engineering grid, sticky section labels, precise outlined panels, animated figures, and modular product demonstrations. The closing area shifts into a dark atmospheric footer.

It is not visually identical to a typical dense application dashboard. The marketing page makes a complex platform feel approachable through progressive disclosure: first a proposition, then three product areas, then specific capabilities and evidence, then ownership benefits and a lower-commitment subscription path.

### 2.1 Why the composition feels polished

| Principle | What the page does | Why it helps | How to transfer it |
| --- | --- | --- | --- |
| Restrained hierarchy | Headlines use scale and thin weight; few elements are bold | Creates a calm, confident reading order | Choose a small number of type roles and keep their use consistent |
| Strong negative space | Large gaps surround the hero, section titles, and footer message | Gives each idea room and separates stages of the story | Set section spacing deliberately before adding decoration |
| Richness concentrated in media | Iridescent objects sit inside very simple containers | The interface stays legible while the imagery supplies character | Spend visual complexity on one meaningful focal asset per module |
| Material consistency | Glass navigation, gradient outlines, chrome-like imagery, pastel highlights | Different components feel related without sharing identical shapes | Define a material palette as carefully as a color palette |
| Repeated geometry | Pills for actions; 12 px corners for content panels | Readers learn which shapes act and which shapes contain information | Keep control and content shapes consistent across sections |
| Alignment | Equal card widths, aligned bottoms, repeated inner padding | Produces order even when descriptions vary in length | Align action rows and illustration bounds, not just card outlines |
| Quiet surfaces | Most panels are the same near-white as the canvas with thin blue borders | Avoids heavy dashboard-like boxes while maintaining grouping | Use hairlines and space before resorting to strong shadows |
| Controlled contrast | Dark filled primary CTA; outlined alternatives; blue navigation state | Main actions and selected states remain distinguishable | Assign contrast according to action priority |
| Motion with a role | Product loops suggest adaptation; counters reveal evidence; language strip suggests reach | Movement reinforces the product story | Use motion to explain a concept or draw attention to a fact |
| Distinct ending | The footer becomes dark and atmospheric | Provides closure and makes the last actions visible | Treat the footer as a composed final section |

These are interpretations of the observed design, not verified claims about conversion performance.

## 3. Page structure and conversion logic

### 3.1 Reading sequence

1. **Orient:** The floating navigation offers company, research, product, and resource routes.
2. **Understand:** The hero identifies the platform and presents two next steps.
3. **Choose an area:** Three cards introduce Data, Intelligence, and Interfaces.
4. **See capability and evidence:** AutoScientist gets a concrete explanation, illustration, and performance figures.
5. **See data workflows:** Improve, Invent, Connect, language coverage, and data metrics make the data offering tangible.
6. **Resolve ownership concerns:** Three benefit images and a short paragraph connect the platform to business control.
7. **Leave with a brand idea:** A short statement and animated media bridge into the footer.
8. **Stay connected:** Newsletter, social profiles, and legal navigation finish the experience.

### 3.2 What gets a visitor to a task

| Visitor intent | Page entry | Immediate destination | Role in the journey |
| --- | --- | --- | --- |
| Start using the platform | Login; Start adapting; card Get Started | `/app/auth` | Moves from browsing into authentication |
| Evaluate enterprise fit | Get a demo | `/book-a-call` | Collects information for a sales conversation |
| Understand data capabilities | Adaptive Data Learn More; Adapt your data | `/adaptive-data` | Gives a product-specific explanation |
| Understand training automation | Intelligence Learn More; Try AutoScientist | `/auto-scientist` | Explains the training offering before product use |
| Generate a new dataset | Invent a dataset | `/invent-a-dataset` | Enters a dedicated product route |
| Explore interface research | Interfaces Learn More | `/blog/visualize` | Explains a concrete interface concept |
| Follow future releases | Join our newsletter | `/learn-more` | Provides a subscription/interest form |

The homepage is an explanation and routing layer. The visible integration icons are capability illustrations; they are not direct upload controls on this page. The visible language pills are decorative moving labels, not settings. Actual data import, generation, training, model export, billing, and job management cannot be inferred from this homepage and require the authenticated study.

## 4. Step-by-step layout walkthrough

### 4.1 Desktop coordinate map

Measured at the initial desktop viewport. Values are rounded; height depends on viewport and wrapping.

| Region | Document Y | Height | Main composition |
| --- | ---: | ---: | --- |
| Hero | 0 | 1038 px | Centered heading, paragraph, two CTAs, full-region background media |
| Three product areas | 1038 | 1014 px | Centered H2 followed by three equal cards |
| Intelligence and Data detail | 2052 | 2576 px | Grid background, sticky left labels, right panel grid |
| Ownership | 4628 | 675 px | Centered title, three image tiles, explanatory paragraph |
| Closing statement | 5303 | 368 px | Centered statement plus animated text media |
| Footer | 5671 | 885 px | Atmospheric transition, subscription/social row, closing identity, legal links |
| Total page | 0 | approximately 6556 px | Full scroll length |

### 4.2 Floating navigation

**Observed:** A compact group floats near the top center instead of occupying a full-width solid bar. It contains a separate brand capsule, a shared central menu capsule, and a separate Login capsule. Desktop controls appear around 24 px from the top. The main menu measured about 528 × 42 px; the overall group is wider because logo and Login are outside it.

**Measured construction details:**

- The outer positioning context is sticky at `top: 0`, with a very high stacking layer (`z-110` in the DOM class).
- Its controls are positioned inside an absolute flex row with a 12 px desktop gap.
- Controls use near-white translucent backgrounds, `backdrop-blur-lg` (declared 16 px blur), reduced backdrop contrast, and partial backdrop grayscale.
- Individual nav labels use uppercase type, 12 px on desktop and 10 px at the small-screen base, light weight, very tight line-height, and small chevrons on category controls.
- Menu items have 16 px radii; the outer brand/Login treatment uses a 120 px radius.
- Active Home uses a pale blue fill and active blue type.
- Inactive controls have hover styles that darken the translucent fill and turn text/icons light.
- The header has a 300 ms ease-out movement transition. After a downward scroll, an observed transform moved it above the viewport, with a 500 ms delay class. Do not implement it as an always-visible opaque bar. The precise full direction-change algorithm was not inspected.

**Dropdowns:** Hovering Resources opened a rounded, translucent pale panel with a strong light rim. It appeared below the navigation and layered over the page rather than pushing content down. Items stack vertically with generous hit areas. The selected Blog item had a pale blue background. Research and Enterprise also exposed submenu entries after interaction.

**Important behavioral detail:** A desktop click on Research navigated to `/research`; Enterprise navigated to `/enterprise`; Resources navigated to `/blog`. A category can therefore act as both an overview route and a submenu trigger. Hover revealed the submenu without requiring a second overview navigation. Expanded state was exposed in the accessibility snapshot.

### 4.3 Hero

**Observed visual:** A centered two-line proposition occupies the upper third. Supporting copy sits below it in a narrower column. Two pills sit side by side: a dark primary action and a thin outlined secondary action. A large iridescent curved form rises into the lower part of the region. The background and foreground both use near-white so the media edges dissolve into the page.

**Measured desktop values:**

- Hero height at this viewport: 1038 px.
- Responsive desktop height class: `clamp(1038px, calc(75vw - 42px), 1398px)`.
- Desktop top padding: 181 px; horizontal padding: 16 px.
- H1 bounds: x 316, y 181, width 660, height 112 px.
- H1: 56 px size, 56 px line-height, weight 200, letter-spacing −1.12 px (`−0.02em`), `#373737`.
- Supporting paragraph: width 612 px, 20 px size, 24 px line-height, weight 300, `#373737`.
- CTA text: 20 px / 24 px, weight 300. Padding 6 px vertically and 24 px horizontally; 0.5 px border; 120 px radius.
- Hero media is absolutely positioned over the full region, uses `object-fit: cover`, and aligns to the bottom.

**Media:** Both a background image and a muted looping video are present. The image is a reliable poster/fallback. In the DOM the video had autoplay, loop, and muted enabled; playback was paused while offscreen during later inspection. The page does not expose a playback control for this decorative media.

**Why it works:** The huge object supplies depth without competing with the text. The narrow text measure makes the proposition easy to scan. A single dark button establishes action priority. A future implementation should protect the text zone when cropping media at different aspect ratios.

### 4.4 The three product cards

The next section introduces the platform's three areas against a pale blue atmospheric wash.

**Measured section:** Top padding 144 px, bottom padding 72 px, heading-to-card-group gap 48 px. The desktop section H2 is 56/56 px, weight 200, centered in a 733 px box.

**Measured card row:**

- Three equal widths of 362 px, positioned at x 87, 465, and 843.
- 16 px gaps.
- Equal card height of approximately 638 px at this viewport.
- Background `#fafafa`, 12 px corners, 0.5 px `#b9cef8` border.
- 24 px internal padding; 12 px flex gap at the wide breakpoint.
- Each illustration is a video with a poster, a 318:350 aspect ratio, and a wide-screen max width of 297 px.
- Desktop titles use 40/40 px, weight 300, and −0.02em tracking. The repeated “Adaptive” prefix is followed by the differentiating area name on another line.

| Card | Illustration | Text role | Actions |
| --- | --- | --- | --- |
| Data | Dark, sculptural cube | Establish data as the foundation and explain improvement/coverage | Get Started; Learn More |
| Intelligence | Reflective organic form over a square grid | Explain continuous learning and specialization | Get Started; Learn More |
| Interfaces | Repeated reflective rounded structures | Introduce experimentation in human–AI interaction | Get Started; Learn More |

**Observed:** Illustration bounds and title baselines align. Descriptions differ in length, but the actions align at the bottoms of the cards. This prevents short copy from making a card look unfinished. Action pills are outlined, and Get Started includes a small colored dot. That dot is decoration, not a separate control.

**Recommended layout technique:** Use a flex column, an illustration area with controlled aspect ratio, a shared title block, body copy, and `margin-top: auto` on the action row. Equalize desktop card heights without forcing the same height on every mobile card.

### 4.5 Adaptive Intelligence: sticky label and evidence panels

The background becomes a faint repeating grid. At wide desktop sizes, a left column carries the section title while the right column contains the content. The section title's parent was measured as `position: sticky; top: 0`; its desktop class includes 48 px vertical padding.

At the initial desktop viewport, the left title began near x 48 with a width around 308 px. Right-panel content starts farther right; text inside the large panel began at x 405. Treat this as a two-column editorial composition, not a centered full-width card list.

**Panel vocabulary:** 12 px corner radius, 1 px `#b9cef8` border, near-white fill, usually 48 px desktop inner padding or 36 px mobile inner padding. Later wide-desktop measurements found a right grid of two 436 px columns with a 16 px gap, spanning 888 px total.

**AutoScientist feature panel:**

- Spans both right-hand columns.
- Measured height 430 px at desktop.
- Two-part interior: explanation/action on the left, animated illustration on the right.
- Desktop interior gap 48 px, padding 48 px.
- Product name uses `ppMondwest`, 40/40 px, normal weight, −0.02em tracking. This distinct display face gives the product a specific personality within the broader sans-serif system.
- The looping illustration consists of floating technical symbols and stacked forms in muted purple/blue materials.
- Try AutoScientist leads to the dedicated public product route, not directly to a training job.

**Two metric panels:** Equal side-by-side panels, each measured 436 × 272 px at wide desktop. Large centered figures sit above short centered captions. Their coloring is subdued blue/purple rather than a bright dashboard accent.

**Industry panel:** Spans both columns, with a centered small heading, a rectangular unit label, and four evenly distributed figures. Category names sit under their figures with small image slots. Four small category images appeared broken in the observed browser; the text and numbers remained readable. Do not reproduce the broken assets in a new design.

**Settled figures observed after scroll-triggered animation:**

| Caption/category | Settled displayed value |
| --- | ---: |
| Relative improvement in model performance | 78% |
| Improvement over human-configured training | 35% |
| Medical relative improvement | 84% |
| Enterprise relative improvement | 89% |
| Technology relative improvement | 112% |
| Finance relative improvement | 130% |

These are the site's displayed marketing figures, not independently validated results. Earlier screenshots caught values such as 63%, 28%, and 73% while the animation was progressing. Initial page snapshots showed 0%. Use the settled values if describing the inspected page; use your own supported figures in a new product.

### 4.6 Adaptive Data: a task-oriented panel grid

The next left-hand sticky title introduces a second grid on the same background.

**Row 1 — Improve and Invent:** Two tall panels with a small heading, a brief paragraph, a route-specific pill, and an animated lower illustration. Desktop content headings use 27 px size, 32.4 px line-height, weight 300, −0.02em tracking. The panel videos use a 436:346 aspect ratio. Improve shows a structured dark block/grid motif; Invent shows separate colored blocks. Their visual distinction supports the difference between repairing an existing dataset and creating new data.

**Row 2 — Connect and language coverage:**

- Connect contains explanatory text and a row of recognizable integration illustrations: Hugging Face, Kaggle, Google Sheets, and a direct-upload symbol.
- The integration list was represented as images, not anchor or upload elements. The text also mentions API support. The homepage does not perform any import or export operation.
- The adjacent card centers the large figure 242 above a regional-language caption.
- Below that figure, language-and-flag pills move horizontally through an overflow-hidden strip. Partial pills fade near the sides.
- DOM classes identify `embla__slide` elements within a horizontal flex container. This is evidence of an Embla-style carousel structure; the exact library configuration and speed were not inspected.
- A sampled language pill explicitly had `pointer-events: none`. Although exposed as buttons in the accessibility tree, these pills are presentation, not a locale picker.

**Row 3 — Data evidence:** A full-span panel places two large figures side by side, with captions below. It measured 256 px high at wide desktop.

| Caption | Observed value and behavior |
| --- | --- |
| Average improvement in data quality | Counted from an initial 0% to 82% |
| Data artifacts processed | Initial snapshot showed 8,000,000; viewport animation passed through intermediate figures and settled at 72,007,944 during this inspection |

The artifacts number remained unchanged in later observations once settled. Do not describe it as a verified live backend counter. The animation and the number's provenance are separate questions.

### 4.7 Ownership section

This section leaves the grid background and returns to open near-white space.

- Centered 56/56 px, weight-200 heading.
- Desktop region used 72 px vertical padding and 72 px major internal gap.
- A centered horizontal row of three portrait-like image tiles.
- Each tile combines a short benefit label, gradient background, and a technical 3D object.
- The palette broadens here: chartreuse/olive for cost control, warm amber/orange for IP protection, and blue for speed/innovation.
- Beneath the row is a centered explanatory paragraph with a constrained reading width.

The benefits are “Control Costs,” “Protect Your IP,” and “Innovate Faster.” They are rendered in images and are not interactive homepage cards. In a new design, put essential benefit text in HTML as well, rather than relying solely on image lettering.

**Interpretation:** This section translates technical capability into business consequences. Its warmer, more varied tiles add a change of rhythm after the repetitive blue-outlined grids.

### 4.8 Closing statement and animated media

A centered 56/56 px heading is followed by a slim animated text media area. Desktop section spacing measured 72 px above and 144 px below, with 24 px internal gap. The visible text begins “The future belongs to”; the continuation is video-based rather than a static heading in the DOM.

There are separate desktop and mobile video elements: desktop aspect ratio 540:72 with max width 540 px; mobile aspect ratio 368:48 with max width 368 px. The loaded desktop asset is `future-text-animation_rr2akl`. A captured frame was nearly blank, so the full sequence's wording was not transcribed or inferred. A future reproduction should supply an intentional static fallback and keep the meaning available as text.

### 4.9 Footer

The footer is an atmospheric final composition, not a generic dense sitemap.

**Observed hierarchy:**

1. A broad transition from near-white through blurred pale blue, mint, warm dark tones, and violet into a deep dark base.
2. One centered row containing a large outlined newsletter pill and four separate outlined social icon pills.
3. A generous gap before a short centered brand statement.
4. Another large gap before a prominent logo/wordmark.
5. Copyright and a compact line of three legal links.

**Measured:** Total height about 885 px at the initial desktop viewport. Footer buttons are 56 px high; newsletter text is 27/32.4 px, weight 300, with −0.02em tracking. Newsletter horizontal padding is 40 px. Social controls have 24 px horizontal padding. Borders and most light text use `#d9d9d9`. Legal copy uses 16/19.2 px, weight 300.

The rendered footer background is a full image with a near-white fading overlay at the top. Declared CSS also includes footer gradients, but those declarations alone do not prove which gradient is active under every condition. For fidelity to the inspected view, think of the footer as a composed background asset plus an edge blend, not a simple two-color CSS gradient.

## 5. Measured visual system

### 5.1 Color tokens and provenance

The following values were read from declared CSS custom properties on the actual page. They are not sampled guesses or frequency-ranked estimates. Some declared tokens belong to the wider site and may not be used by this homepage.

| Role/token | Value | Homepage use or relevance |
| --- | --- | --- |
| `--background`, `--color-white` | `#fafafa` | Main canvas and many panels |
| `--foreground`, `--primary`, `--color-black` | `#1a1718` | Main ink and dark surfaces |
| `--color-dark-gray` | `#373737` | Hero/headline ink and primary hero CTA |
| `--color-medium-gray` | `#7a7a7a` | Secondary text and language-pill outlines |
| `--color-light-gray` | `#c4c4c4` | Supporting neutral |
| `--color-highlight-gray` | `#d9d9d9` | Footer text/borders |
| `--border` | `#e8e8e8` | General subtle borders |
| `--accent` | `#f5f5f5` | Quiet secondary surface |
| `--card`, `--popover` | `#ffffff` | Declared general component surfaces; measured homepage panels mostly resolve to `#fafafa` |
| `--color-active-blue` | `#46a5d8` | Selected navigation text |
| `--color-blue-light` | `#c8e9fa` | Selected navigation fill, used with transparency |
| `--color-light-blue` | `#b4e1fa` | Frontier section atmosphere |
| `--color-indigo-light` | `#b9cef8` | Content-panel borders |
| `--color-indigo-medium` | `#342e56` | Wider-site tonal family |
| `--color-medium-indigo` | `#453f6b` | Wider-site tonal family |
| `--gradient-blue` | `#4986b4` | Gradient anchor |
| `--gradient-lavender` | `#a9bad1` | Gradient anchor |
| `--gradient-rose` | `#daa7d2` | Gradient anchor |
| `--color-pink-light` | `#fbdcf5` | Login's fine glow |
| `--color-seafoam-light` | `#b6f1e9` | Wider material palette |
| `--color-chartreuse-light` | `#ffffbe` | Wider material palette |
| `--color-orange-light` | `#f9ae7c` | Wider material palette |

Selected declared gradients, normalized only to remove serialization comments:

```css
--gradient-accent-border: linear-gradient(
  83deg, #e7f7ff 0%, #7eaccd 28%, #4986b4 42.1%,
  #a9bad1 79.3%, #daa7d2 100%
);
--gradient-accent-border-reversed: linear-gradient(
  83deg, #daa7d2 0%, #a9bad1 20.7%, #4986b4 57.9%, #e7f7ff 100%
);
--gradient-accent-text: linear-gradient(
  82deg, #1a1718 3.4%, #4986b4 42.8%, #daa7d2 82.4%
);
--gradient-accent-text-reversed: linear-gradient(
  82deg, #daa7d2 3.2%, #4986b4 42.8%, #1a1718 82.2%
);
--gradient-homepage-frontier:
  linear-gradient(180deg, #fafafa 0%, transparent 19.712%,
    transparent 95%, #fafafa 100%),
  linear-gradient(180deg, #fafafa 0%, #b4e1fa 9.1346%, #fafafa 100%);
--gradient-footer: linear-gradient(
  0deg, #1a1718 59.1%, #5385a8 69.208%, #94b0c4 79.55%,
  #daa2cf 90.563%, #fafafa 99.937%
);
```

### 5.2 Typography

| Role | Desktop | Mobile/base | Evidence |
| --- | --- | --- | --- |
| Primary family | `stkBureauSans`, `"stkBureauSans Fallback"` | Same | Computed styles |
| Product display family | `ppMondwest`, `ppMondwestFallback`, sans-serif | Same family declared | Computed styles |
| H1 / major H2 | 56/56 px, weight 200, −0.02em | 40/40 px, weight 200, −0.02em | Computed styles and responsive DOM classes |
| Product-card title | 40/40 px, weight 300 | 24/24 px, weight 300 | Computed desktop style and responsive class |
| AutoScientist name | 40/40 px, normal, display face | 40/40 px class | Computed style/class |
| Data subheading | 27/32.4 px, weight 300, −0.02em | 18/21.6 px class | Computed style/class |
| Hero paragraph | 20/24 px, weight 300 | 14/16.8 px | Computed desktop style and responsive class |
| Standard CTA | 20/24 px, weight 300 | 14/16.8 px | Computed style/class |
| Navigation | 12 px uppercase, light | 10 px uppercase, light | DOM classes |
| Footer major controls | 27/32.4 px, weight 300 | 18/21.6 px class | Computed style/class |
| Footer legal | 16/19.2 px, weight 300 | Not separately measured | Computed style |

Large numeric figures visually occupy approximately the 72–80 px range on desktop; their exact font size was not separately measured. Choose and validate that role against the rest of the scale rather than treating this approximation as an extracted token.

The custom fonts' licensing was not inspected. For production, obtain appropriate licenses or substitute legally available fonts with comparable metrics; then retune line breaks and widths. Do not assume a similarly named system font will produce the same composition.

### 5.3 Spacing, radii, borders, and depth

| Property | Observed/measured values | Use |
| --- | --- | --- |
| Base spacing token | 4 px (`--spacing: .25rem`) | Utility spacing foundation |
| Common small gaps | 12, 16, 24 px | Nav, card grid, internal rhythm |
| Common large spacing | 36, 48, 72, 144 px | Panel padding and section separation |
| Mobile page inset | Commonly 16 px; some sections use larger nested insets | Keep text and media off viewport edges |
| Content-panel radius | 12 px | Cards and bento panels |
| Pill radius | 120 px | Action and identity capsules |
| Menu-item radius | 16 px | Navigation states |
| Panel border | 0.5 or 1 px | Thin indigo outlines |
| CTA border | 0.5 or 1 px | Hairline pill outlines |
| Backdrop blur | 16 px declared | Navigation glass |
| Standard transition | 150 ms, `cubic-bezier(.4,0,.2,1)` | Button color/background response |
| Login/header transition | 300 ms ease-out | Subtle material/state change |

Most content panels do not depend on a large shadow. Depth is supplied by the media, the glass header, gradient rims, and the contrast between grid and flat surfaces.

### 5.4 Login capsule: the fine-detail treatment

This small control receives more care than an ordinary outlined button:

- A parent capsule has a pale pink shadow of approximately `0 0 2px 0 #fbdcf5`.
- Its hover class increases that to approximately `0 0 3px 1px #fbdcf5`.
- Two overlaid label spans carry complementary gradient text treatments.
- On hover, opacity crossfades between the two labels over 300 ms ease-out.
- Two overlaid gradient rings similarly crossfade between forward and reversed accent gradients.
- The rings have 1 px padding and inherit the pill radius; they do not receive pointer events.

The repeated “Login” in extracted text reflects these visual layers. It is not two separate login actions. In an original implementation, mark the decorative duplicate as `aria-hidden` so the accessible name remains singular.

## 6. Complete homepage control inventory

“Inspected” means the DOM link/target was verified. “Tested” means an action and visible result were observed. Downstream features are not implied by a link label.

### 6.1 Shared navigation

| Control | Result/destination | Behavior and evidence |
| --- | --- | --- |
| Brand capsule | `/` | Home navigation tested; compact icon and wordmark treatments were seen in different states |
| Home | `/` | Tested; active page receives pale blue state |
| Research | `/research` plus submenu | Desktop click tested; overview navigation and expanded menu observed |
| Research → Overview | `/research` | Destination inspected |
| Research → Research Grants | `/grants` | Destination inspected |
| Enterprise | `/enterprise` plus submenu | Desktop click tested; mobile click also navigated and collapsed the menu |
| Enterprise → Enterprise | `/enterprise` | Destination inspected |
| Enterprise → Adaptive Data | `/adaptive-data` | Destination inspected |
| Enterprise → AutoScientist | `/auto-scientist` | Destination inspected |
| Enterprise → Invent a Dataset | `/invent-a-dataset` | Destination inspected |
| Resources | `/blog` plus submenu | Click navigation tested; hover menu tested |
| Resources → Blog | `/blog` | Inspected; selected pale-blue state observed |
| Resources → Docs | `https://docs.adaptionlabs.ai/` | Destination inspected; documentation site not audited |
| Resources → Startup Grants | `/adaption-for-startups` | Destination inspected |
| Resources → Public Sector Grants | `/public-sector-grant` | Destination inspected |
| Resources → AutoScientist Leaderboard | `/auto-scientist-leaderboard` | Destination inspected |
| Careers | `/careers` | Destination inspected |
| Login | `/app/auth` | Click tested; sign-in screen observed; same-tab link |
| Mobile hamburger | Opens compact navigation panel | Tested; label changes from Open navigation menu to Close navigation menu; expanded state observed |
| Mobile close icon | Close navigation menu | Visible state/label inspected; close via category navigation observed; separate close-icon click not tested |

### 6.2 Homepage content

| Control | Destination/role | Target and verification |
| --- | --- | --- |
| Start adapting | `/app/auth` | Same-tab link inspected; equivalent Login destination opened |
| Get a demo | `/book-a-call` | New-tab target inspected; destination form read |
| Data → Get Started | `/app/auth` | New-tab target inspected |
| Data → Learn More | `/adaptive-data` | Same-tab destination inspected |
| Intelligence → Get Started | `/app/auth` | New-tab target inspected |
| Intelligence → Learn More | `/auto-scientist` | Same-tab destination inspected |
| Interfaces → Get Started | `/app/auth` | New-tab target inspected |
| Interfaces → Learn More | `/blog/visualize` | Same-tab destination inspected |
| Try AutoScientist | `/auto-scientist` | Same-tab destination inspected |
| Adapt your data | `/adaptive-data` | Same-tab destination inspected |
| Invent a dataset | `/invent-a-dataset` | Same-tab destination inspected |
| Language pills | Decorative horizontal sequence | Movement observed; sampled pill has pointer events disabled; no locale-change workflow |
| Integration icons | Capability illustrations | Images in a list; no direct import action exposed |
| Ownership tiles | Benefit illustrations | Images; no links/buttons exposed |
| Percent unit label | Explanatory label | Not a filter or tab |
| Dot within product CTA | Decorative accent | Not an independent action |

### 6.3 Footer

| Control | Destination | Target |
| --- | --- | --- |
| Join our newsletter | `/learn-more` | New tab; destination form read |
| X | `https://x.com/adaption_ai` | New tab; link inspected |
| LinkedIn | `https://www.linkedin.com/company/adaption-labs` | New tab; link inspected |
| Discord | `https://discord.gg/sHhG8kwVav` | New tab; link inspected |
| YouTube | `https://www.youtube.com/@Adaption-AI` | New tab; link inspected |
| Terms of Service | `/terms-of-service` | Same tab; link inspected |
| Privacy Policy | `/privacy-policy` | Same tab; link inspected |
| Cookie Policy | `/cookie-policy` | Same tab; link inspected |

External social destinations and legal pages were not fully audited; their links are documented so a replication has no unidentified homepage control.

## 7. Responsive behavior

### 7.1 Verified mobile composition

At a 390 × 844 viewport:

- Main page content was 375 px wide after the scrollbar; no horizontal document overflow was detected.
- The hero was 782 px tall with 72 px top padding.
- H1 measured 343 px wide and used 40/40 px, weight 200. It wrapped into four lines in the inspected view.
- Supporting copy used the smaller base typography and a compact centered block.
- Hero actions remained side by side at 14 px text size and approximately 32 px height.
- The hero media crop brought the reflective curved form much closer to the text than on desktop, while retaining a clear text area.
- The three product cards stacked vertically. Each measured 303 px wide; the first two were about 479 px tall and the third about 446 px tall. Mobile cards were not forced into equal heights.
- The large detail panels stacked into one column. Connect and language coverage became separate full-width panels.
- Sticky editorial labels no longer consumed a dedicated left desktop column.
- The global navigation became two small edge capsules: brand on the left and menu toggle on the right.
- Opening the mobile menu displayed a compact rounded translucent panel between them. Items wrapped into multiple centered rows rather than filling the entire screen.
- The toggle became a visible X. Login appeared inside the expanded navigation rather than as the separate desktop capsule.
- Clicking Enterprise navigated to its overview and closed the mobile menu.

The homepage measured approximately **8314 px** tall on mobile. Section heights were approximately 782 px hero, 1740 px product introduction, 4213 px detailed capabilities, 459 px ownership, and 236 px closing statement; the footer follows. These lengths are descriptive, not fixed-height instructions for a new implementation.

### 7.2 Breakpoints and confidence

| Breakpoint/behavior | Evidence |
| --- | --- |
| `xs: 440px` | Declared root custom property |
| `md: 834px` | Declared root custom property |
| `lg` typography/hero changes | Responsive DOM classes observed; exact numeric threshold not separately boundary-tested |
| `xl` sticky split layout and wider card rules | Responsive DOM classes and desktop sticky behavior observed; exact numeric threshold not separately boundary-tested |

Do not assume every breakpoint matches a framework default. For a new site, choose thresholds based on content fit. Test the transitions at 440 and 834 px as well as the chosen wide-layout threshold; this inspection verified representative desktop/mobile views, not every intermediate width.

## 8. Motion and state model

| Element | Confirmed behavior | Suggested original implementation |
| --- | --- | --- |
| Hero media | Muted looping video with image fallback | Absolutely positioned video/poster; reserve layout dimensions |
| Product-card art | Three muted looping videos with posters | Load near the viewport; pause when offscreen |
| AutoScientist art | Looping technical-symbol sequence, playing when inspected in view | Keep content/action stable while only art moves |
| Improve/Invent art | Animated block motifs | Use video or optimized procedural animation without affecting layout |
| Metric figures | Start at initial values and count up as sections enter view | IntersectionObserver plus a one-time eased interpolation |
| Language strip | Horizontal moving pills, clipped sides | A looping carousel/marquee with consistent slide widths and edge fade |
| Login | Gradient label/ring crossfade; fine glow change | Opacity crossfade over 300 ms, without shifting dimensions |
| Generic pills | 150 ms transitions; subtle dark/light tint on hover | Transition background, color, and border without changing size |
| Header | Can translate out of view on downward scroll | Direction-aware visibility, preserving keyboard access |
| Closing text | Separate mobile and desktop video assets | Text equivalent and poster; do not let a blank frame carry the message |

The page's media elements carried autoplay, loop, and muted attributes. Observed playback states varied with visibility. The exact animation durations for counters, carousel speed, video encodings beyond inspected URLs, reduced-motion behavior, and complete keyboard behavior were not exhaustively tested.

### 8.1 States worth specifying in a reproduction

1. Navigation: idle, hovered, selected, submenu expanded, submenu dismissed, mobile open, mobile closed, hidden on scroll, visible again.
2. Button: idle, hover, keyboard focus, pressed, disabled where relevant.
3. Media: poster, loading, playing, paused offscreen, failure, reduced motion.
4. Metric: stable reserved layout, count-up, settled value; never communicate a false metric merely because an observer has not fired.
5. Link transition: same-tab route versus explicitly indicated new-tab route.
6. Form entry: untouched, focused, populated, validation error, submitting, success, failure.

These state lists are recommendations for a complete build. Only states explicitly described as observed above were tested on the source site.

## 9. Conversion destinations and sign-in boundary

### 9.1 Demo destination

`/book-a-call` embeds a HubSpot form. The inspected form requests first name, last name, company email, company name, country/region, and a support-purpose choice; phone and job title also appear. It includes an optional marketing communication checkbox, reCAPTCHA notice, and Submit button.

The homepage's “Get a demo” action therefore opens a lead-information form rather than an immediately observed calendar picker. No form was filled or submitted, so validation, confirmation, and scheduling after submission remain untested.

### 9.2 Newsletter destination

`/learn-more` embeds a separate HubSpot form. It asks for first and last name, email, job title, company name, country/region, and optional phone information. Visitors can select interests in the three platform pillars. A marketing communication checkbox and Submit button appear.

This is a relatively substantial interest form, not a one-field email popover. A future design can keep the homepage's elegant newsletter entry while consciously choosing a lighter or richer follow-up based on its own goals.

### 9.3 Sign-in entry

`/app/auth` uses a related but distinct composition: a dark-to-blue-to-lilac/pink vertical atmospheric background and a centered pale rectangular form panel. At the inspected desktop size, the panel visually occupied roughly 460 px of width, with rounded corners, a logo, large welcoming title, stacked fields, a dark full-width Continue button, an OR divider, Google sign-in, and a sign-up prompt. A Home link sits outside the panel at upper left.

| Control | Visible role | Verification |
| --- | --- | --- |
| Home / logo | Return to `https://adaptionlabs.ai` | Link destinations inspected |
| Email | Account identifier entry | Field observed; not filled |
| Password | Password entry | Field observed; not filled |
| Show password | Password visibility control | Label/control observed; toggle not tested |
| Forgot password? | `/app/auth/reset-password` | Destination inspected; reset not executed |
| Continue | Submit email/password sign-in | Observed; not submitted |
| Continue with Google | Google sign-in via Adaption's authentication endpoint | Link observed; flow left to the user |
| Sign up | Switch/enter account-creation path | Button observed; not activated |

The sign-in page is the handoff boundary. No authenticated screens, workspace structure, permission model, or product-state behavior are claimed in this edition.

## 10. Asset and rendering strategy

### 10.1 What was actually present

- Hero still image: Cloudinary asset `Adaption_Homepage-V4_Banner_xegwxn`, 1920 × 1440 natural image size in the observed load.
- Hero video: `Adaption_Homepage-V4_Banner_nm5bpe`.
- Product-card poster/video pairs: `product-hero-data_*`, `product-hero-intelligence_*`, and `product-hero-interfaces_*`.
- AutoScientist sequence poster/video: `Adaption_Homepage-V4_AutoScientist-Rotating-Sequence_*`.
- Repeating grid SVG: `pillars-background.1gfkj7nl08q55.svg`.
- Integration SVGs: Hugging Face, Kaggle, Google Sheets, and upload-symbol assets.
- Ownership tile images: `control_costs_ntetv9`, `protect_ip_f3sqay`, `innovate_faster_uvhntp`.
- Closing video: `future-text-animation_rr2akl`, with separate responsive variants.
- Footer image: `footer-background_qhy07o`, 1920 × 1200 natural size in the observed load.

These identifiers are reference evidence, not a reusable asset pack. The website's brand name, logo, copy, imagery, and media belong to their owners. Build an original visual family and use your own licensed materials for a new site.

### 10.2 Rendering clues and limits

Observed `/_next/` asset paths, optimized image URLs, utility-style classes, `lozad` classes, Cloudinary transformations, and Embla-style slide names are consistent with a modern component-based frontend, optimized media delivery, lazy loading, and carousel composition. They do not establish the complete framework version, build pipeline, code ownership, server architecture, or internal product logic. Treat those implementation details as clues, not a recovered source repository.

### 10.3 How to make original artwork feel related

**Recommendation:** Design a coherent family of sculptural objects: one simple base geometry per product area, soft studio lighting, low-saturation reflective surfaces, and a limited set of lavender/blue/rose highlights. Render objects on the same near-white as the page so they blend. Reserve visual noise for controlled reflections or faint technical grids. Give each object its own silhouette while maintaining common lighting and material roughness.

For video loops, keep the object within stable bounds and avoid sudden cuts. Export a poster that looks intentional even when playback fails. Compress aggressively enough for mobile use, but inspect fine borders and gradients for banding.

## 11. Implementation blueprint for a similar original design

The following is proposed architecture, not copied site source.

### 11.1 Component tree

```text
MarketingPage
  FloatingNavigation
    BrandCapsule
    DesktopNavigation
      CategoryMenu
    LoginCapsule
    MobileNavigationPanel
  HeroSection
    DecorativeMedia
    HeadingAndCopy
    ActionRow
  ProductAreasSection
    ProductAreaCard × 3
  CapabilitiesSection
    StickySectionGroup: Intelligence
      FeatureMediaPanel
      MetricPanel × 2
      IndustryMetricsPanel
    StickySectionGroup: Data
      TaskMediaPanel × 2
      IntegrationsPanel
      LanguageCoveragePanel
      DataMetricsPanel
  OwnershipSection
    BenefitTile × 3
  ClosingStatement
  AtmosphericFooter
```

### 11.2 Reusable token subset

This is an intentionally reduced starting point derived from measured values. It is not an exhaustive original stylesheet.

```css
:root {
  --canvas: #fafafa;
  --ink: #1a1718;
  --ink-soft: #373737;
  --muted: #7a7a7a;
  --panel-border: #b9cef8;
  --active: #46a5d8;
  --active-wash: #c8e9fa;
  --footer-ink: #d9d9d9;
  --panel-radius: 12px;
  --pill-radius: 120px;
  --grid-gap: 16px;
  --panel-padding: 48px;
  --section-space: 72px;
  --response-duration: 150ms;
  --response-ease: cubic-bezier(.4, 0, .2, 1);
}

.content-panel {
  border: 1px solid var(--panel-border);
  border-radius: var(--panel-radius);
  background: var(--canvas);
  padding: var(--panel-padding);
}

.action-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: .5px solid var(--ink-soft);
  border-radius: var(--pill-radius);
  padding: 6px 24px;
  font-size: 20px;
  font-weight: 300;
  line-height: 1.2;
  transition: background-color var(--response-duration) var(--response-ease),
              color var(--response-duration) var(--response-ease);
}

.action-pill:focus-visible {
  outline: 2px solid var(--active);
  outline-offset: 4px;
}

@media (max-width: 833px) {
  :root { --panel-padding: 36px; }
  .action-pill { font-size: 14px; padding-inline: 18px; }
}
```

Visible keyboard focus in this example is an intentional improvement. Several inspected control classes remove outlines; the source site's full focus behavior was not verified.

### 11.3 Layout rules to implement before decoration

1. Establish a near-white canvas and exact type roles. Verify text wrapping with real content.
2. Build the floating header as three coordinated capsules, including selected, hover, dropdown, and mobile states.
3. Compose the hero's text zone independently from the absolute media layer. Use a responsive height and deliberate image focal point.
4. Build equal desktop product columns with aligned media, titles, and bottom actions. Let mobile heights follow content.
5. Build one reusable bordered panel primitive. Make grids from this primitive rather than styling every card independently.
6. Introduce the sticky editorial left column only when there is enough width for readable right-hand panels.
7. Reserve space for metric figures so count-up does not move captions or card bounds.
8. Add the grid background subtly enough that text remains dominant.
9. Add motion only after the static page is convincing. Supply posters and reduced-motion alternatives.
10. Finish with the ownership color change and a footer that has enough height for its own hierarchy.

### 11.4 Suggested data structures

Store navigation, product areas, metrics, and integrations as data rather than duplicating markup. A navigation entry should distinguish `overviewHref` from `children`; a product card should distinguish its start destination and learn-more destination. Metric data should separate `numericValue`, suffix, label, and supporting source. Media data should contain poster, desktop source, mobile source where needed, aspect ratio, and alternative description policy.

For the language strip, use presentational elements or a noninteractive list in an original implementation. Exposing hundreds of decorative buttons creates unnecessary keyboard/accessibility complexity. Keep meaningful language support information available as a short text statement or a separate accessible detail page.

### 11.5 Interaction specifications for the new build

- Category hover opens a submenu; Escape closes it; focus can enter and leave it predictably. If category click navigates, make that behavior understandable and retain access to child links on touch.
- Mobile toggle uses a real button, `aria-expanded`, and `aria-controls`. Keep the panel within viewport bounds. Close on a selected route and offer an explicit close control.
- Navigational CTAs are anchors; state-changing controls are buttons.
- Use consistent same-tab/new-tab rules. Indicate external behavior where useful.
- Avoid using fake interactive styling for noninteractive images and labels.
- Counters should announce useful settled content, not stream hundreds of updates to assistive technology.
- Pause decorative loops when offscreen and respect `prefers-reduced-motion`.
- Keep fallback content meaningful when a video has not loaded or cannot play.
- Do not let a scroll-hiding header strand keyboard focus outside the viewport.

## 12. Quality checks and observed limitations

### 12.1 Preserve the useful qualities

- Calm, clear type hierarchy and limited line lengths.
- Consistent 12 px content-panel corners and pill-shaped actions.
- Thin indigo borders instead of heavy card shadows.
- Generous but deliberate section spacing.
- Shared lighting/material across illustrations.
- Stable action alignment in card rows.
- A distinction between product explanation and product execution.
- A mobile composition that genuinely rearranges rather than merely shrinking.

### 12.2 Issues and uncertainties to address in a new design

| Observation/limit | Consequence | Recommended treatment |
| --- | --- | --- |
| Four industry images appeared broken | Small gaps in an otherwise polished evidence panel | Validate assets and provide a clean fallback |
| Closing video could be nearly blank in a captured frame | A sentence may appear incomplete | Provide a static text equivalent and poster |
| Many decorative language pills are exposed as buttons | Accessible semantics imply actions that do not exist | Use presentational/list semantics |
| Counter initial values differ from final values | A static extraction can report false zeros or an initial artifacts count | Keep settled facts in accessible/static content |
| Thin type and low-contrast details | Can reduce legibility at small sizes | Test contrast, zoom, and text rendering on real devices |
| Some classes remove focus outlines | Could make keyboard position unclear | Add visible focus states and test end to end |
| Navigation combines overview clicks and dropdowns | Touch and keyboard behavior needs careful definition | Make routes and expansion mechanisms predictable |
| Demo/newsletter forms are substantial | Adds effort after a low-commitment-looking CTA | Match the form's length to the promise and user intent |
| Images contain benefit wording | Text may depend on image delivery | Retain real text equivalents |
| Exact counter timing, menu-dismiss rules, and intermediate breakpoints not exhaustively tested | Cannot claim a full implementation-level behavioral clone | Verify these during a build or a follow-up audit |

### 12.3 Acceptance checklist for an original implementation

- [ ] Hero hierarchy and crop work at narrow, medium, and wide widths.
- [ ] Every navigation label has a defined route, state, and mobile behavior.
- [ ] All CTAs lead to the intended flow, with consistent target behavior.
- [ ] Product-card actions align on desktop; content remains comfortable on mobile.
- [ ] Sticky titles stop at their section boundary and never cover content.
- [ ] Panels maintain spacing when copy length changes.
- [ ] Counters have stable dimensions, correct settled values, and meaningful static fallbacks.
- [ ] Videos have posters, reserved dimensions, and offscreen/reduced-motion handling.
- [ ] Decorative pills and images are not misrepresented as functional controls.
- [ ] Integration and category assets load reliably.
- [ ] Focus, Escape, Tab order, touch targets, and zoom are tested.
- [ ] Newsletter/demo forms preserve the visual system and explain the next step.
- [ ] Footer remains readable over its background at all sizes.
- [ ] Original branding, original copy, and licensed artwork are used.

## 13. Authenticated study: continuation and evidence boundary

The user signed in and authorized exploration. The authenticated study below extends this same reference. The public marketing system does not map directly to the product UI: shared colors and materials continue, while navigation, form controls, panel radii, and interaction patterns change.

Inspect the actual landing/workspace structure and discover its real pages from the visible navigation. For each page, record its purpose, layout, component inventory, action hierarchy, input types, table/list behavior, empty/loading/error/success states, modal/drawer interactions, route transitions, and relationship to the user's task.

Where the application exposes them, examine dataset connection and upload, dataset inspection and improvement, generation setup, training configuration, run status, results, export, documentation/help, and account/settings. These are investigation topics, not confirmed features or routes. Record any permissions, credits, costs, or job-submission consequences before executing actions. Use existing content and reversible navigation first; do not launch paid jobs or alter important account data just to inspect the UI.

The public-page study is complete within the evidence boundaries above. The authenticated study has now inspected the accessible primary pages, their navigation, forms, empty states, and the inference-stack wizard through its final pre-activation step. It did not execute imports, generation, training, chat requests, payments, invitations, account deletion, credential creation, or deployment. Continuing past model selection unexpectedly created a saved, unactivated stack draft; that side effect is documented below.

## 14. Application menus — detailed design specification

This chapter is the priority reference for reproducing the **look, placement, and behavior of the menus** in an original application. Measurements are from the actual rendered interface; implementation recipes are recommendations. Personal profile values, referral tokens, account balances, and location details are intentionally unnecessary to this design specification and are not reproduced here.

### 14.1 The app's menu families

The application does not apply one generic dropdown everywhere. It uses a small set of related control families with different levels of visual weight.

| Family | Example | Geometry/material | Interaction model | Best use in an original app |
| --- | --- | --- | --- | --- |
| Expanding navigation rail | Desktop global sidebar | Recessed near-white capsules, 24 px outer corners | Hover expands width; nested sections reveal more rows | Persistent global destinations |
| Mobile floating menu | Top-left navigation; top-right account | Same recessed capsule material, 210 px wide | Tap opens anchored menu; Escape dismisses | Touch alternative to the hover rail |
| Segmented control | Build/Visualize; History tabs | Thin outer capsule, rounded selected segment | Click changes the panel and selected state | A few peer views within one page |
| Underline tab row | Settings; Link/File import | Wide horizontal row and baseline with active underline | Click swaps a larger content region | Broad page sections and forms |
| Searchable combobox | Dashboard Status/Type | Gray outlined rectangular trigger and 4 px popup | Open, type/navigate, select or dismiss | Searchable/filterable discrete choices |
| Compact choice popover | Invent dataset type/modality | Pill trigger, 242 px popup, 4 px popup corners | Current value stays visible; option gets checkmark | Small configuration choices near a composer |
| Cascading menu | History Category/Date Added | Small elevated menu with icons and side arrows | Root menu opens a secondary list to a free side | Grouped filters with many choices |
| Composer-attached picker | Select dataset in Visualize | Broad panel attached below a rounded composer | Opens dataset list/empty state and import escape route | Select the resource a task will operate on |
| Context popover | Chat Connectors | 352 px outlined panel with management action and switch | Trigger opens local settings; management opens modal | A few tools/settings attached to one task |
| Full modal | Referral, invite, connector management | Dimmed/blurred backdrop; pale 8 px panel | Click opens focused dialog; Cancel/Close exits | Information entry or a larger management task |
| Selectable cards | Import provider; model; self-improvement | Large bordered rounded cards, icon, explanation, selection mark | Select one option; relevant form/action appears | Choices whose consequences need explanation |
| Wizard progress navigation | Inference-stack setup | Thin line, dots, lowercase stage labels | Indicates progress across sequential forms | Multi-step setup with dependencies |

The material language is continuous, but **hierarchy changes the shape**: global navigation is very rounded and recessed; precise data-entry popovers are squarer; central decisions get larger illustrated cards.

### 14.2 Desktop sidebar: placement and component hierarchy

**Measured layout:**

- Fixed position, `top: 48px`, `left: 48px` at the tested desktop width.
- Root stacking layer 40, below portal menus/dialogs at layer 50.
- Three vertically stacked independent surface groups, separated by 8 px.
- Collapsed width **48 px**; expanded width **210 px**.
- Main navigation group height **263 px** in the measured expanded state.
- Invite group height **48 px** closed and **134 px** when its two subordinate actions are revealed.
- Account group height **48 px** closed; revealing Billing, Settings, Help, and Log Out makes it taller and pushes subsequent visual content down within this floating stack.
- Expansion overlays the content rather than resizing the page's main content grid. Screenshots showed it covering the left edge of page content while expanded.

The first capsule contains the brand link and five destinations: Build, Dashboard, New Chat, History, and Developer Docs. The second capsule contains Invite, with Invite team and Refer a friend underneath. The third contains the avatar/name, with account-related actions underneath.

There is no need for a large sidebar background covering the entire left edge. The three separate shapes are part of the design: they distinguish primary navigation, collaboration, and account utilities through proximity and containment.

### 14.3 Sidebar surfaces: how the recessed appearance is made

The computed sidebar surfaces are **opaque `#fafafa`**, and their measured `backdrop-filter` was `none`. Their dimensional effect is supplied by inset shadows rather than the frosted translucency used in the public homepage header.

Measured surface styling:

```css
/* Normalized description of the measured app sidebar surface. */
.navigation-surface {
  background: #fafafa;
  border-radius: 24px;
  box-shadow:
    inset 5px 5px 5px 0 #eeeeee,
    inset -5px -5px 5px 0 #ffffff;
  overflow: hidden;
  transition: width 200ms cubic-bezier(0, 0, .2, 1);
}
```

The classes also use a **hairline pseudo-element treatment** with a 24 px radius, gray-3 border color (`#7a7a7a`), and opacity 0.2. Therefore a raw computed `border: 0` on the container does not mean there is no visible outline. The outline can live on a pseudo-element.

The measured main group has horizontal padding 6 px and vertical padding 8 px. Invite/account groups also use narrow padding around their rows. The visible rim, opposing soft inset shadows, and near-white fill make each section look like a shallow molded object.

**Interpretation:** The depth is very low contrast. Increasing shadow blur, darkening the border, or making the background gray would make the menu feel much heavier than the inspected design.

### 14.4 Sidebar row anatomy

Each row consists of an icon and a label. When collapsed, the icon remains and the label is hidden; expanded rows align their contents toward the left.

| Property | Measured or inspected value |
| --- | --- |
| Collapsed row size | 36 × 36 px |
| Row corner radius | 18 px |
| Row padding | 8 px |
| Icon/label gap | 8 px |
| Label type | STK Bureau Sans, 14/16.8 px, weight 300 |
| Label overflow | Single line, truncation/ellipsis |
| Active background | Pale blue (`bg-blue-1`, visually aligned with app `#e7f7ff` background-blue family) |
| Active icon/text | Dark blue, with icon paths using blue-6 `#054761` |
| Idle background | Near-white with transparency class |
| Inactive hover | Dark ink at 25% alpha over the light surface; label and icon become white |
| Disabled pattern | Pointer events disabled and reduced opacity in component classes |

Active and hovered are intentionally different. A pale-blue Build row means “you are here.” A gray row with a white icon and label means “the pointer is here.” Do not use the same styling for both states or a user will lose their orientation while moving through the menu.

The account avatar has its own dark circular fill and single-letter identity. The referral action has a small outlined incentive badge aligned at the trailing side. These are secondary identity/status elements, not extra buttons.

### 14.5 Sidebar interaction sequence and verified behavior

**Fresh desktop state test:**

1. Reloaded the home page at desktop size: sidebar `data-expanded` was `false`.
2. Moved the pointer onto the rail: `data-expanded` became `true`.
3. Moved the pointer into the main page: `data-expanded` returned to `false`.

This confirms hover expansion and pointer-leave collapse in a fresh state. Width transitions use 200 ms ease-out.

**Nested sections:** Moving onto Invite revealed Invite team and Refer a friend; the chevron changed from down to up. Moving onto the account section revealed Billing, Settings, Help, and Log Out. Moving between Invite and account collapsed the former section and opened the latter. The sections grow inline within the sidebar stack rather than opening sideways as independent portal panels.

**Route changes:** Clicking a primary destination navigates to the corresponding page and updates its active row. The menu may still appear expanded while the pointer remains over the sidebar. A hidden subordinate row can move as its group opens; it is useful to wait for the reveal before selecting a row in a reproduction or automated interaction.

**Keyboard observation:** From the collapsed state, Tab from the brand link moved focus to Build, but the sidebar stayed collapsed. This test establishes that focus on that link alone did not expand the labels. It does not establish the full keyboard behavior of every sidebar item. Collapsed snapshots exposed several icon links without an accessible name because their label was hidden; an original implementation should provide persistent `aria-label` values.

**Responsive state quirk:** After opening mobile menus and restoring desktop size, the expanded state remained latched during that test even after pointer movement and Escape. Reloading restored the normal hover/collapse sequence. Treat this as an observed state-retention issue during viewport switching, not the normal desktop dismissal specification.

**Recommended replication behavior:** Use a clear state model, independent hover states for the nested groups, and keyboard parity. Keep accessible names present even when labels are visually hidden. Consider expanding on `focus-within` in the original design, but recognize that this is a recommendation, not the behavior confirmed by the source test.

### 14.6 Mobile navigation and user menus

At **390 × 844**, the desktop rail is replaced by a 72 px high top strip with two round, recessed controls: a navigation toggle at the upper left and an avatar/user toggle at the upper right. The main content starts below this header region.

**Navigation toggle:** Opens a 210 px wide rounded surface beneath the left control. The icon changes from hamburger to X. The menu contains a brand link to the dashboard, then Dashboard, New Chat, History, and Developer Docs. In the inspected mobile menu, there was **no Build entry**.

**User toggle:** Opens a separate right-aligned surface. Measured mobile account menu bounds were x 164, y 64, width 210, height 228 px. It contains the avatar/name, Invite your team, Refer a friend, Help, and Log Out. The top-right control becomes an X while the menu is open.

The inner surfaces preserve the desktop 24 px radius, 8 px vertical/6 px horizontal padding, and opposing inset shadows. The portal wrapper itself is transparent, without its own border or shadow; the visible material belongs to the nested surface. This distinction matters when implementing a component wrapper.

Both menus overlay the existing page without a full-screen navigation takeover or a dark modal scrim. Escape dismissal was tested before opening the other menu. Their menus expose expanded state in accessibility snapshots.

**Responsive content finding:** At the tested mobile width, `/app?tab=build` displayed a chat-style home with greeting, orb, prompt suggestions, and composer. Restoring desktop size restored the three-column Build page. This is a substantive responsive composition change, not merely the desktop card grid becoming narrower. The mobile composer was near the bottom, above the viewport edge, with suggestions in a horizontally clipped row above it. No horizontal document overflow was detected on this home view.

### 14.7 Segmented controls: small sets of peer views

Examples include Build/Visualize on desktop home and Conversations/Interfaces/Visualizations in History.

Measured Build/Visualize construction:

- Outer capsule height 40 px, radius 32 px, 4 px inner padding, 2 px gap.
- Near-white fill and fine hairline using gray-2 `#c4c4c4`.
- Individual segments have a 60 px radius and 6 px vertical/12 px horizontal padding.
- Text: STK Bureau Sans, 16/19.2 px, weight 300.
- Active segment fill: `#f3f2f3`; active text uses primary ink.
- Inactive text uses secondary ink, becoming primary ink on hover.
- Actual tab/tablist/tabpanel semantics and selected state were observed.
- Focus-visible classes provide an outline/ring treatment, and disabled classes lower opacity.

**Behavior:** Clicking a segment changes the relevant panel rather than opening an overlay. Home Visualize replaces product cards with a dataset-aware composer. History tabs change the types of records/actions shown. The Visualizations history view did not show the same search/filter controls as the Conversations and Interfaces views in this empty account.

### 14.8 Underline tabs: larger page sections

Settings has Account, API keys, Connectors, Payment details, and Teams. Team Settings has General and Members. Data import has Link and File.

These tabs use a broad horizontal baseline, a darker underline under the active section, generous horizontal distribution, and no enclosing pill. They are visually quieter than buttons, but their selected line makes the content hierarchy explicit. They retain tab/tablist/tabpanel semantics.

**Behavior verified:** Switching settings tabs swapped page content; switching Link/File changed both the heading and input surface. The import File tab changes the screen from source-provider cards to a drag-and-drop upload area. URL tab parameters appeared on some views, which supports route-aware tab state. Exact settings-tab dimensions were not separately measured; do not confuse the 40 px segmented-control measurement with these full-width tabs.

### 14.9 Dashboard filter comboboxes

The Status and Type controls are rectangles with a value/placeholder on the left and a chevron on the right. Opening one anchors a popup below it at approximately the trigger's width. The chevron turns upward in the observed open state.

**Measured popup wrapper:**

```css
.filter-popup {
  background: #fafafa;
  border: 1px solid #7a7a7a;
  border-radius: 4px;
  padding: 16px;
  max-height: 24rem;
  /* Width is derived from the anchor; overflow scrolls internally. */
}
.filter-option {
  border-radius: 8px;
  padding: 8px;
  font: 300 16px/1.2 "STK Bureau Sans", sans-serif;
}
```

Measured popup wrapper shadow: none. Its placement wrapper is separately positioned at layer 50. Option highlight styling uses pale blue. Open/closed classes specify fade, scale from/to 95%, and side-dependent slide; the combobox wrapper includes a **100 ms** animation-duration class.

| Filter | Inspected options |
| --- | --- |
| Status | All; Failed; In progress; Complete |
| Type | All; Original; Combined; Augmented; Invented |

The closed inputs appeared as textboxes in a snapshot; the open Status field exposed `combobox` and an associated `listbox`. This is a searchable/selectable control family, not a plain native select. Escape closed the list. No dataset filtering outcome could be tested against actual rows because the table was empty.

### 14.10 History's cascading filter menu

A circular Filter folders control sits alongside the history tab/search row. Clicking it opens a small floating menu with two rows: **Category** and **Date Added**. Each row has an icon, label, and right-pointing submenu arrow.

Clicking Category opened a second panel. In the tested desktop placement, the secondary panel opened **to the left** of the root panel to fit the available space. The root row was highlighted while the secondary panel was open. The panels overlay the page without moving the history tiles.

| Submenu | Inspected choices |
| --- | --- |
| Category | Arts & Entertainment; Finance & Insurance; Health & Wellbeing; Industry & Infrastructure; Information & Support; Knowledge & Learning; Lifestyle & Culture; Technology |
| Date Added | Today; Last 7 days; Last 30 days; Last 3 months; Last year |

**Measured item styling:** 14/16.8 px, weight 300, 8 px corner radius, 4 px vertical/6 px horizontal padding, 8 px icon/text gap, 300 ms transition class, gray-6 hover/focus fill. The visual popup frame was rounded and softly elevated. The outer role-menu node itself measured no border/shadow, so do not assume the outer role element is the visual frame.

Escape dismissed the cascading menu; in one test it closed the whole menu chain rather than just leaving the root panel open. Reopening the root before interacting with the other submenu was necessary. The test confirmed click-open behavior; it did not exhaustively test every pointer corridor, keyboard arrow, or selection outcome.

**Recommendation:** Use a portal menu implementation with collision detection, roving focus, and a stable pointer path into child panels. Distinguish the submenu arrow from a “navigate away” link.

### 14.11 Invent's compact dataset and modality pickers

The invention composer embeds two pill triggers along its lower-left edge: the dataset type and modality. The current value remains visible when closed. Clicking a trigger adds a pale-blue active/focus appearance, changes the chevron direction, and opens a short list below it.

| Trigger | Inspected choices | State detail |
| --- | --- | --- |
| Dataset type | Instruction dataset; Preference pairs | Selected entry has pale-blue fill and a trailing checkmark |
| Modality | Text; Image with Coming soon badge | Text selected; Image visually presented as unavailable/future |

**Measured modality popup:** Width 242 px, height 104 px, max height 282 px, padding 12 px, 4 px radius, near-white background, hairline outline in `#c4c4c4`, shadow `0 4px 6px rgba(26,23,24,.12)`. Option type is 16/19.2 px at weight 300; options have 8 px corners and roughly 8 px vertical padding. Additional right padding makes room for a checkmark.

The popup exposes a dialog containing a listbox named Suggestions. Escape closes it. Its classes show fade/scale and side-aware slide behavior.

**Semantic caveat:** The Image/Coming soon entry had `aria-disabled="false"` in the inspected DOM, despite `cursor-default` and styling that removes hover/highlight fill. This study did not activate that option. Treat it as a visual future-state cue, not a verified correctly disabled control. A new implementation should use consistent actual disabled semantics when a choice cannot be used.

### 14.12 Composer-attached dataset picker

Visualize's initial composer asks for a dataset. The Select dataset trigger sits at the lower left; Send sits at the lower right and is disabled without the required setup. The dataset picker was already expanded in the inspected empty state.

Rather than a tiny option list, it opens a broad panel beneath the composer, sharing its width and aligned edges. It includes a muted label, an explanatory empty-state sentence, and an Import Dataset action with an upload icon. The composer has a rounded light surface and a subtle downward shadow; the attached panel has a quieter outline and rounded lower shape.

**Verified flow:** Import Dataset opens `/app/new-dataset/adapt?return_to=visualize`. That importer shows a Back link to `/app/chat/visualize`, preserving the task's return context. Without ready datasets, there were no dataset options to inspect. The standalone visualization page includes a Home/New visualization breadcrumb and uses the same empty picker.

### 14.13 Chat Connectors popover and management modal

The chat composer contains an attachment icon, Connectors trigger with chevron, and Send action. Clicking Connectors opens a context popover below the left portion of the composer.

**Measured popover:** 352 px width, 141 px height in the observed state, 16 px padding, 4 px radius, near-white fill, hairline border using secondary stroke, and no computed box shadow. It is a non-fullscreen popover at layer 50, not a page navigation.

It contains a Manage connectors row, divider, and an Adaption connector row with a switch. The switch label describes the action it would perform, such as Enable Adaption for Chat. The switch was not changed during this study.

Clicking Manage connectors opens a larger modal above a dimmed and blurred page. The modal has a title, search field, close X, and a **Not connected accordion**. That heading is not a status dropdown: clicking it collapsed the list and changed its expanded state, leaving the modal open. The observed list contained 20 external services with icons, names, descriptions, and trailing Connect buttons. The same services are presented in the Settings Connectors tab.

Searching GitHub in Settings filtered the list to GitHub. No Connect action was submitted and no external account permissions were changed. A reproduction should keep search, grouping, account connection, and per-chat connector enablement as separate concepts.

### 14.14 Selectable import cards

The Link importer displays a vertical radio-card list: Hugging Face, Kaggle, Google, BigQuery, and Amazon Redshift. Google uses a separate Connect button rather than the same radio mechanism. Cards contain a provider logo, title, brief explanation, and a circular selection indicator at the far right.

**Verified selection behavior:** Selecting Hugging Face reveals a Name or URL field within that card. Kaggle, BigQuery, and Redshift each reveal a URL field. The selected card receives a blue outline and its selection circle becomes a dark filled circle with a light checkmark. The new field receives focus and the page can scroll to keep it visible. Import appears as a prominent bottom-right action.

The form has progressive disclosure: a visitor first chooses a source; only then does the relevant input take space. Changing the source collapses the former input and expands the new one. Source selection persisted across some importer entry routes during this browsing session, so shared form state should be considered explicitly when reproducing the flow.

File mode replaces this menu with a drag-and-drop area and Browse file button, accepting CSV, JSON, JSONL, Parquet, and XLSX as stated in the interface. No actual file chooser upload or import was executed. Google Connect was not activated because it starts an external account flow.

### 14.15 Modal system: layout, focus, and visual separation

Help opens a **Share Feedback** dialog with a large reflective speech-bubble image, title, a short Discord help explanation, and two actions. Cancel is outlined, Join is dark-filled. The background is both dimmed and blurred.

Measured Help dialog: **500 px wide**, about **507 px tall**, centered; **40 px padding** on desktop, **8 px radius**, no ordinary border or shadow. The classes specify fade and 95%-scale open/close transitions. Cancel received focus on opening and showed a visible pale-blue focus ring.

Other dialogs reuse the general approach:

| Dialog | Inputs/content | Dismissal/action distinction |
| --- | --- | --- |
| Refer a friend | Gift art, incentive badge, referral-link field, Copy Link, email field | Close exits; Send invite would send email and was not used |
| Invite member | Envelope art, title/copy, email field, seat context | Cancel exits; Send invite initially disabled |
| Add Hugging Face Key | Credential input | Cancel exits; Save would store the key and was not used |
| Manage connectors | Search, grouped service rows, Connect actions | Close X exits; no connections were authorized |

The focused input varies by dialog: referral focused the friend email, invitation focused Email, key entry focused its key field, and connector management focused search. The background becomes unavailable to normal accessibility interaction while the dialog is open. Cancel/Close dismissal was tested; full focus-loop trapping was not exhaustively tested.

The app declares a focus glow token of `0 0 0 2px #fafafa, 0 0 1px 6px #c8e9fa`. This is an especially useful detail for a similar design: focus can remain visible without adding a visually unrelated bright outline.

### 14.16 Wizard navigation and selection cards

Inference setup uses four stages: **model → datasets → tools → self improvement**. A thin horizontal line connects stage dots; completed/current portions are dark while upcoming stages are muted. Labels are lowercase. A lower-left Back action and lower-right Continue/Skip/Activate carry progression. Stage labels were exposed as headings inside a navigation/tablist structure, rather than conventional selected tabs; direct arbitrary stage jumping was not tested.

The first stage uses two-column model radio cards with provider icon, model name, per-token credit rate, capability badge, and trailing radio indicator. Selecting a model enabled Continue. The model names and rates are current page content, not permanent design tokens.

The last stage uses two much larger illustrated radio cards for Yes and No self-improvement. Each includes an image that visually represents its concept, a prominent short label, and explanatory copy. Activate remains disabled until a choice is made. The study stopped before selecting/activating this final decision.

**Important actual behavior:** The first Continue did more than change the visible step. It created a server-addressed stack draft and moved into draft-specific routes. There was no separate final “save draft” action. No activation or inference request occurred. The draft was left unactivated; no deletion action was performed. A similar app should clearly communicate any automatic draft saving so the user can distinguish navigating a wizard from creating a resource.

### 14.17 Menu animation and dismissal matrix

| Pattern | Opening | Selection/active cue | Dismissal observed | Measured timing |
| --- | --- | --- | --- | --- |
| Desktop rail | Pointer enters | Pale-blue current route; gray/white hover | Pointer leaves in fresh state | Width: 200 ms ease-out |
| Invite/account section | Hover over group | Chevron/visible subordinate rows | Hover moves to another group | Full height animation duration not measured |
| Mobile menus | Toggle click/tap | Toggle becomes X; expanded state | Escape | Fade/scale/side-slide classes; duration not measured |
| Segmented tabs | Click | Gray selected segment | Remain in layout | Color transitions declared |
| Dashboard combobox | Field click | Pale-blue highlighted option | Escape | Wrapper: 100 ms class |
| History cascade | Filter click; submenu click | Highlighted parent; submenu arrow | Escape closed chain in tested case | Item color: 300 ms class |
| Invent popover | Pill click | Blue selected trigger/row; checkmark | Escape | Fade/scale/slide classes |
| Connector popover | Trigger click | Switch state in row | Management opens dialog; close dialog afterward | Fade/scale/slide classes |
| Modal | Action click | Focus ring or focused input | Cancel/Close | Fade/95%-scale classes |

These are not interchangeable behaviors. An original component library should encode each pattern deliberately rather than attach a generic dropdown to every label with a chevron.

## 15. Authenticated page-by-page reference

### 15.1 Coverage map

“Inspected” means the page or state was actually rendered and read. “Blocked by data” means the available account state stops before the deeper screen, not an access-control failure.

| Page/state | Observed route | Coverage/result |
| --- | --- | --- |
| Desktop Build home | `/app`, `/app?tab=build` | Inspected: three product pillars and six task links |
| Home Visualize tab | Home tab state | Inspected: composer, open dataset picker, import escape route |
| Dashboard | `/app/dashboard` | Inspected: table, empty state, Status/Type lists, search, location search |
| Chat start | `/app/chat` | Inspected: greeting, orb, composer, suggestions, Connectors popover |
| Standalone visualization | `/app/chat/visualize` | Inspected: breadcrumb and dataset-dependent composer |
| History | `/app/history` | Inspected all three tabs, search, root filter menu, both submenus |
| New chart dashboard | `/app/charts-dashboard/select-dataset` | Inspected empty dataset-selection state |
| Invent | `/app/invent` | Inspected prompt stage, step indicator, example cards, both choice popovers |
| Improve/import | `/app/new-dataset/adapt` | Inspected Link/File and all radio-provider input states |
| Visualize import variant | Import route with `return_to=visualize` | Inspected task-specific Back link; shared importer |
| Expand portal | `/app/expand-portal` | Inspected import choices plus existing-dataset entry |
| Expand existing selection | `/app/expand-portal/datasets` | Inspected no-ready-dataset state |
| AutoScientist | `/app/autoscientist` | Inspected no-adapted-data state; deeper training UI blocked by data |
| Inference entry | `/app/inference-stacks` | Inspected model selection |
| Stack datasets | Draft-specific `/datasets` | Inspected RAG data selection and Skip |
| Stack tools | Draft-specific `/tools` | Inspected memory/tools/connector configuration |
| Stack self-improvement | Draft-specific `/self-improvement` | Inspected Yes/No and disabled Activate; not activated |
| Account settings | `/app/settings` | Inspected fields, country search, language list, account actions |
| API keys settings | Settings API keys tab | Inspected empty credential sections; Add Key dialog canceled |
| Connector settings | Settings Connectors tab | Inspected grouped list and tested search |
| Payment settings | Settings Payment details tab | Inspected plan/usage/balance/top-up/payment-method layout; no payment action |
| Teams settings | Settings Teams tab | Inspected seats, role, member context, invite dialog |
| Team General | `/app/settings/team` | Inspected logo/name/owner/seats/spending-limit controls |
| Team Members | Team route with `tab=members` | Inspected member/role list and invite entry |
| Plans | `/app/plans` | Inspected plan cards, interval toggle, credit-top-up surface |
| Help | Modal from sidebar | Inspected and canceled |
| Referral | Modal from sidebar | Inspected and closed; no copy/send action |
| Mobile home/navigation/account | Home at 390 × 844 | Inspected both mobile menus and responsive home change |
| Developer Docs | External documentation destination | Links identified; external documentation site not audited as an application screen |

This is broad coverage of the accessible application, not a claim that every possible generated resource, account state, error, or record-detail route has been observed.

### 15.2 Desktop Build home

The home has a centered greeting with the user's name filled in a muted blue/lavender/rose gradient. A Build/Visualize segmented control sits above it and Developer Docs sits at the upper right in a small capsule.

Measured greeting type: STK Bureau Sans, **40/44 px**, weight **300**, **−0.8 px** tracking. This differs from the public homepage's weight-200, 56/56 px hero role. Product-pillar headings measured **20/24 px**, weight 300.

Three large near-white rounded containers form the Data, Intelligence, and Interfaces pillars. Each has a large brand illustration, small heading/description, and task tiles underneath. The card hierarchy maps technical categories to concrete verbs rather than requiring a visitor to understand internal architecture.

Task tiles use **16 px corner radius**, **16 px padding**, a gray-2 hairline, and a hover elevation transition around **200 ms**. The ordinary state had no computed box shadow; hover classes remove the ordinary hairline and add an elevated shadow. Each tile has a small technical icon, task name, description, and optional Beta badge.

Six task routes: Invent, Improve, Expand, AutoScientist training, inference deployment, and Visualize. The whole task tile is a link. This is an action menu presented as a useful page, not just a decorative feature list.

### 15.3 Dashboard

The dashboard has a welcome area and small utility pills in the upper-right area, including location, temperature, and a short changing phrase. A location button opens a search combobox and a Use current location action; the permission action was not used. Temperature has an explicitly named unit-switch button; the setting was not changed.

The main content is a Data & AutoScientist Runs table with Status, Type, and search controls. Its columns identify name, type, description, date, Adaptive Data, AutoScientist, and interface. The empty state stays inside the table region and supplies one strong Start Adapting link back to Build. It explains what is missing and provides a next step, rather than showing blank rows as final content.

No actual data rows were available for record menus, sorting outcomes, row detail, exports, or run-state actions. A nearby icon-only refresh-style control was visible, but its full action was not tested.

### 15.4 Chat and Visualize

Chat uses a centered greeting, small reflective orb, a broad rounded composer, and three suggestion cards. On desktop, suggestions sit below the composer; on tested mobile home, a horizontal suggestion row appeared above the lower composer. Suggestions use short prompts, thin gradient-like outlines, soft elevation, and a small arrow near a corner. Their full-text labels are buttons; none was submitted because a suggestion might immediately initiate a request.

The composer includes prompt input, file attachment, Connectors, and Send. Send is disabled when empty. The visible attachment action was not used to upload a file. No response, generated interface, streaming state, conversation action menu, or export/share state was fabricated.

Visualize reuses the greeting/orb/composer vocabulary but makes the dataset prerequisite explicit. The standalone route has a breadcrumb back to Home. With no ready data, its picker provides an import route. A separate new-dashboard selection screen states that there are no datasets with charts and offers Import data or Invent a dataset, plus a disabled Continue.

### 15.5 History

History combines the greeting/utility area with a centered segmented control. Conversations provides a New conversation tile, Interfaces provides New interface and New dashboard tiles, and Visualizations provides New visualization. Tiles are light rounded rectangles with a title near the top and a plus near the lower-right corner.

For populated views, search/filter affordances suggest a richer record-browsing surface, but this account only showed the creation tiles. No rename/delete/context menu for actual history records was available to inspect. Category and date filtering controls are described in Section 14.10.

### 15.6 Invention

The invention page begins with a two-stage prompt/summary progress line, a centered title and brief explanation, then a large multiline composer. Its lower control row contains type/modality selectors and Send. Three labeled example cards sit underneath. Back sits at the lower-left page area.

The prompt stage is designed to start from intent; its examples reduce blank-page effort. The study inspected the initial selectors but did not submit a prompt, so the generated summary, detailed schema, amount/budget configuration, validation, and generation result were not observed. The summary label is evidence of a planned stage, not proof of its contents.

### 15.7 Improve and Expand

Improve enters the shared source importer. Expand adds a top card offering existing datasets before the same Link/File import mechanism. Its Select Dataset link opens a dedicated selection page; the current state instead showed a centered technical illustration, explanation that there are no ready datasets, and Import data action.

The shared import mechanism keeps provider selection visually consistent across tasks, while return parameters preserve a task-specific destination. The source field changes locally on provider choice, and the Import action is kept separate from choosing the provider. No import was submitted, so schema preview, column mapping, adaptation recipes, dataset quality controls, and processing screens remain unobserved.

### 15.8 AutoScientist

This account reached an illustrated empty state explaining that no data had been adapted yet. The large central technical object, a substantial light-weight headline, short supporting sentence, and dark Adapt my data action make the prerequisite visible.

The observed page does not expose model tuning, budget, evaluation rubric, experiment results, or training job actions without the needed data. This reference therefore does not claim the design of those deeper screens.

### 15.9 Inference-stack wizard

The wizard was explored through its four visible stages:

1. **Model:** Radio-card grid of available models with capability badges and credit rates; Continue disabled until a choice.
2. **Datasets:** RAG context explanation, Upload new dataset link, dataset table/empty state, Back, and Skip. The upload link includes a stack-specific return context.
3. **Tools and memory:** Memory explanation and switch, Code executor switch, connector search, Adaption switch, and external Connect buttons. The memory explanation says saved context is shared across stack users. Defaults were inspected without enabling new memory or connecting external services.
4. **Self improvement:** Two illustrated radio cards and a final Activate action. No final selection or activation was submitted.

The wizard's progression line is an orientation element; its bottom actions express the actual next step. Loading skeleton table rows appeared temporarily before the dataset empty state settled. This is a distinct loading state and should not be mistaken for real empty data records.

The first Continue created one stack draft. It remains unactivated. The study did not infer that a run, deployment, charge, or model request had occurred merely from the draft's creation.

### 15.10 Account and API settings

Account Settings uses full-width underline tabs and a two-column desktop form. Profile controls include avatar upload, name, website, country, languages, social usernames, and bio. Fields have thin rectangular outlines, modest corner radii, and floating-style labels. Save is a dark rectangular action rather than the public site's pill.

Country and language values appear as chips with small removal icons. Country search was tested using Japan without choosing it; the existing profile selection was not changed. Language opened a long options list. These chips are actual selected form values, unlike the decorative language marquee on the public homepage.

The form also exposes a public-leaderboard switch, disabled email/phone display fields with Change/Add actions, and account deletion. These controls were inspected without toggling visibility, changing account credentials, or opening destructive confirmation flows.

API keys has separate sections for the platform key, Hugging Face key, and Kaggle account connection. The inspected account had no keys in these areas. Create key was not activated. Add Key opened a Hugging Face credential dialog, which was canceled. No keys were generated, collected, stored, or disclosed.

### 15.11 Connectors

Settings presents the connector directory in-page; Chat presents it inside a management modal. Both use search and the Not connected expandable group. Service rows combine identity, capability description, and Connect action. The directory includes project/work tools, code/data services, CRM, meeting notes, analytics, and communication apps.

The layout makes the connection operation explicit and separate from enabling a connection for Chat or API use. Actual authorization screens and connected-account actions were not inspected, because they require linking external accounts.

### 15.12 Teams and Team Settings

The Teams tab summarizes team identity, ownership role, member count, seat usage/progress, Settings link, and Invite member. In the single-member state, it adds an invitation explanation. The invite dialog uses illustration, email input, seat context, Cancel, and a disabled-until-ready Send invite.

Team Settings separates General and Members. General lists logo, team name, owner/contact, seats, monthly spending-limit control, and a delete-team support route. Members displays seat progress, invite action, and identity/role rows. This account showed only the owner; member role dropdowns, removal actions, and pending-invite management were not available to inspect.

The study did not send invites, rename a team, alter limits, change ownership, or delete anything. Personal account/team values are not needed for reproducing the visual pattern.

### 15.13 Plans and payments

Plans uses a centered title, Monthly/Annually segmented billing choice with a savings badge, and three tall plan cards. The middle card has a stronger dark outline and a Most Popular badge; the current plan action is disabled. The enterprise card leads to the public demo/contact form. Cards combine technical illustrations, plan label, pricing/terms, feature lists, and a bottom action.

Below the cards are credit balance and top-up sections. Payment Settings includes a current-plan summary, usage period, balance, amount input, a computed credits-received summary, payment action, and payment-method state. These are financial-interface design observations, not recommendations or independently verified offers.

The billing interval control was toggled to Annual and restored to Monthly to inspect its UI. No subscription, Pay, payment-method, checkout, or purchase action was executed. Actual account balances, granted-plan dates, and usage figures have been omitted from this reference.

## 16. Authenticated visual system and differences from marketing

| Aspect | Public homepage | Authenticated application |
| --- | --- | --- |
| Main canvas | `#fafafa` | `#fafafa` |
| Main font | Custom `stkBureauSans` family name | `"STK Bureau Sans", sans-serif` |
| Greeting/main heading | Major public headlines 56/56 px, weight 200 | Home greeting measured 40/44 px, weight 300 |
| Global navigation | Top-center translucent capsules | Left recessed rail on desktop; paired top menus on mobile |
| Navigation material | Backdrop blur and transparent fills | Opaque near-white with opposing inset shadows |
| Content panel corners | Often 12 px | Home action tiles 16 px; broad surfaces/menu capsules 24 px |
| Precision controls | Pill actions dominate | Rectangular fields, 4 px popovers, 8 px option rows |
| Primary color token | Public primary is dark ink | App primary/accent `#46a5d8`, although many action buttons remain dark |
| Generic border token | Public `#e8e8e8` | App `#7a7a7a`; subtle outlines use tertiary `#c4c4c4` and hairlines |
| Primary actions | Frequently pill-shaped | Task/dialog Continue/Save/Pay actions are often rectangular |
| Iconography | Sparse navigation/social icons | Fine line navigation icons plus technical 3D task illustrations |
| Current state | Pale blue public nav selection | Pale blue current rail item, selected menu rows, and focus glow |

Selected app-declared tokens:

```css
:root {
  --background: #fafafa;
  --foreground: #1a1718;
  --background-primary: #fafafa;
  --background-primary-inverse: #373737;
  --background-secondary-inverse: #1a1718;
  --background-blue: #e7f7ff;
  --primary: #46a5d8;
  --accent: #46a5d8;
  --border: #7a7a7a;
  --stroke-primary: #1a1718;
  --stroke-secondary: #7a7a7a;
  --stroke-tertiary: #c4c4c4;
  --typography-secondary: #7a7a7a;
  --color-gray-6: #f3f2f3;
  --color-blue-6: #054761;
  --chat-selection-highlight: #c8e9fa;
  --chat-highlight-glow: #c8e9fa;
  --shadow-focus-glow: 0 0 0 2px #fafafa, 0 0 1px 6px #c8e9fa;
}
```

These are declared values. Reuse semantic roles rather than blindly merging the app and marketing `--primary` or border values: they differ.

The repeated application illustrations, gradient personalization, orb, fine hairlines, light typography, and restrained shadows connect the app to the public site. They do not eliminate the need for functional UI hierarchy. The app is more task-oriented: it uses empty states, radio groups, table filters, field labels, steppers, and action-disabled states to communicate prerequisites.

## 17. Reproduction blueprint: menus as a component system

The following is proposed original implementation architecture, not recovered Adaption source.

### 17.1 Define primitives by behavior

Build a shared **surface** primitive for the recessed menu material, then separate behavior components for navigation rail, anchored popover, combobox, cascading menu, tabs, and modal. A surface should not determine whether something traps focus or dismisses on Escape. Those are behavior responsibilities.

Recommended components:

| Component | Key inputs/state | Important contract |
| --- | --- | --- |
| `NavigationSurface` | radius, inset-shadow, hairline, padding | Visual material only |
| `DesktopRail` | active route, pointer/focus expansion | Width overlay must not cause page reflow |
| `RailGroup` | expanded sub-section, items | Nested rows stay within the same capsule |
| `MobileMenu` | open state, anchor side | Touch operation, focus return, viewport containment |
| `SegmentedTabs` | selected value, panels | Persistent layout with selected segment |
| `UnderlineTabs` | selected route/tab | Wide sections with stable baseline |
| `SearchCombobox` | open, query, selected value | Search, highlighted option, committed value remain distinct |
| `ChoicePopover` | small option set, current value | Checkmark and trigger label agree |
| `CascadeMenu` | active submenu, anchor geometry | Collision-aware placement and pointer/keyboard paths |
| `ResourcePicker` | available resources, loading, empty | Empty state offers a direct way to create/import |
| `TaskDialog` | title, fields, actions, initial focus | Distinguish Cancel from submission; restore focus on close |
| `RadioCardGroup` | choice, explanations, availability | Selection and final submission are separate actions |
| `WizardProgress` | current/completed steps | Reflect real save/side-effect boundaries |

### 17.2 Recommended CSS foundation for original menus

```css
:root {
  --menu-canvas: #fafafa;
  --menu-ink: #1a1718;
  --menu-muted: #7a7a7a;
  --menu-hairline: #c4c4c4;
  --menu-active: #e7f7ff;
  --menu-active-ink: #054761;
  --menu-focus: #c8e9fa;
  --rail-collapsed: 48px;
  --rail-expanded: 210px;
}

.recessed-menu {
  background: var(--menu-canvas);
  border-radius: 24px;
  padding: 8px 6px;
  box-shadow: inset 5px 5px 5px #eee,
              inset -5px -5px 5px #fff;
  /* An inset ring is a simple substitute for the source's hairline primitive. */
  outline: 1px solid rgb(122 122 122 / .2);
  outline-offset: -1px;
}

.menu-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 18px;
  color: var(--menu-ink);
  font: 300 14px/1.2 "STK Bureau Sans", sans-serif;
  transition: color 150ms, background-color 150ms;
}

.menu-row[aria-current="page"] {
  background: var(--menu-active);
  color: var(--menu-active-ink);
}

.menu-row:not([aria-current="page"]):hover {
  background: rgb(26 23 24 / .25);
  color: #fff;
}

.menu-row:focus-visible {
  outline: 2px solid var(--menu-active-ink);
  outline-offset: -2px;
}

.precision-popup {
  padding: 12px;
  border: 1px solid var(--menu-hairline);
  border-radius: 4px;
  background: var(--menu-canvas);
  box-shadow: 0 4px 6px rgb(26 23 24 / .12);
}

.precision-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px;
  border-radius: 8px;
  font: 300 16px/1.2 "STK Bureau Sans", sans-serif;
}

.precision-option[data-highlighted],
.precision-option[aria-selected="true"] {
  background: var(--menu-active);
}

@media (prefers-reduced-motion: reduce) {
  .menu-row, .precision-popup, .recessed-menu {
    transition: none;
    animation: none;
  }
}
```

The outline substitute, focus styling, and reduced-motion rules are deliberate recommendations. They are not extracted production CSS. Obtain suitable font rights or substitute a licensed typeface and tune metrics.

### 17.3 A clear state model

For a reproduction, keep these independent:

- **Navigation active route:** Where the user is, unaffected by hovering elsewhere.
- **Pointer highlight:** Which row the user is pointing at.
- **Keyboard highlight:** Which item will respond to Enter.
- **Committed selection:** The actual filter/form value.
- **Popup open state:** Whether options are visible.
- **Nested group state:** Which Invite/account child rows are revealed.
- **Viewport mode:** Whether the UI uses a rail or mobile menu anchors.
- **Draft resource state:** Whether a wizard has already persisted a resource.

An option's highlighted/selected semantics during search should not imply that typing a query commits a profile change. Likewise, reaching a new wizard step should not conceal a persisted draft. Explicit state boundaries make the interface easier to understand and test.

### 17.4 What produces the beauty without reducing usability

1. Use very low contrast for depth, but strong enough contrast for text and focus.
2. Keep icons and labels on a consistent baseline with repeated 8 px gaps.
3. Use rounded capsule geometry for global movement and more precise geometry for data entry.
4. Let popovers align to their anchors; only widen them when their content needs it.
5. Place the current choice on the trigger so closing a menu does not hide the user's decision.
6. Use a checkmark, color, and selected state together rather than color alone.
7. Show explanatory text on large consequence-bearing choices, not on every trivial option.
8. Make empty states part of the task flow with one clear next step.
9. Keep motion short and local; it should reveal structure without moving the whole page.
10. On mobile, replace hover dependencies with explicit toggles and preserve the useful routes.

## 18. Verified limits, remaining work, and test checklist

### 18.1 Coverage limitations that matter

- This account had no ready datasets or populated data/history records. Dataset details, adaptation results, training controls/results, actual chart/dashboard editing, and resource row menus could not be inspected through ordinary existing content.
- No prompt was sent, so invention summary, generated conversation/interface, streaming, and generation results were not observed.
- No files were uploaded, sources connected, or imports run.
- No external connector was authorized and no key was created.
- No invite, payment, subscription purchase, or destructive account/team action was executed.
- One unactivated inference-stack draft was created by the wizard's first Continue. It was not activated or run, and was not deleted.
- Mobile testing covered representative home/navigation/account behavior at 390 × 844, not every authenticated page or breakpoint.
- Keyboard testing covered an initial rail Tab and multiple Escape dismissals, not a complete accessibility audit.
- Exact durations, focus loops, outside-click dismissal, and selection outcomes are only confirmed where explicitly stated. CSS animation classes demonstrate intended animation families but not a full measured timeline.

### 18.2 Follow-up needed for the remaining product UI

Use an existing ready dataset or a user-authorized small test dataset to inspect later screens. First confirm what importing/generating/adapting will cost and persist. Then record dataset preview/schema, table actions, quality settings, training setup, run progress, results, exports, and populated record menus. A real generated chart or conversation is required before claiming its editing/share/context-menu behavior. Prefer one small representative resource over creating many test jobs.

### 18.3 Menu acceptance checklist

- [ ] Rail expands and collapses without shifting the main content layout.
- [ ] Active route remains visually distinct from hover and focus.
- [ ] Every collapsed icon retains an accessible name.
- [ ] Keyboard users can discover and reach all revealed submenu actions.
- [ ] Invite and account groups reveal predictably without jumping under the pointer.
- [ ] Mobile menus fit within the viewport and return focus to their triggers.
- [ ] Resizing between desktop and mobile resets or reconciles open state cleanly.
- [ ] The mobile route set intentionally preserves or explains any missing desktop task.
- [ ] Combobox query, highlight, and committed value are separate.
- [ ] Selected labels, checkmarks, and trigger values stay synchronized.
- [ ] Coming-soon choices have actual disabled semantics when they cannot be used.
- [ ] Cascading menus flip sides when needed and allow safe pointer travel.
- [ ] Escape behavior is consistent and documented for nested surfaces.
- [ ] Popup wrapper and visible surface styles are not accidentally duplicated.
- [ ] Dialogs have clear titles, initial focus, a reliable exit, and focus restoration.
- [ ] Empty resource pickers explain prerequisites and offer a relevant next action.
- [ ] Wizard navigation makes automatic draft creation clear.
- [ ] No settings persist merely from an inspection-oriented selection unless the UI makes that boundary explicit.
- [ ] Motion, focus glow, and hairline rendering work at different pixel densities and reduced-motion settings.
- [ ] Menus remain usable at 200% zoom, narrow widths, touch input, and with long labels.

This edition is a reference for the observed design and accessible workflows. It provides a detailed reusable menu vocabulary while preserving the distinction between inspected states, visual interpretation, and recommended implementation.
