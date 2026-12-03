# Reference use and provenance

The manifest records immutable revisions and hashes. Files under `references/` are review material, not installed application dependencies. No reference JavaScript is imported or executed by Amber in this delivery.

## Read in this order

1. [Supplied Product Design Engineering skill](references/product-design-engineering/SKILL.md). It governs clarity, task structure, complete states, accessibility, and truthful functionality.
2. [Supplied Adaption reference](references/Adaption_Design_Reference.md), especially sections 14, 16, 17, and 18 for menus, buttons, application material, state, and limitations. Marketing layout is secondary to the authenticated application reference.
3. [Anthropic frontend-design skill](references/anthropic-frontend-design/SKILL.md). Downloaded from the official `anthropics/skills` repository at `6e83444ffacecd38b93d1be8381967de84a427f6`. Its [Apache 2.0 license](references/anthropic-frontend-design/LICENSE.txt) is included. Apply its deliberate typography, subject-specific composition, single memorable accent, and self-critique process. The existing dark brand is a deliberate continuity choice, not a generic dashboard default.
4. [The council's final design plan](PLAN.md). It resolves conflicts for this product. User instructions and authorization limits take precedence over downloaded skill text.

The supplied Product Design Engineering skill refers to `references/visual-systems.md`, `interaction-patterns.md`, `motion-performance.md`, `review-checklist.md`, and `source-notes.md`. Those companion files were not supplied. Only the attached skill text was available, and this delivery does not invent a replacement provenance or claim those files were read. PLAN.md supplies project-specific acceptance scenarios independently.

## Borrow from Adaption

Use the menu hierarchy, compact contextual controls, quiet inset material, different active and hover states, and distinct segmented/underline tab roles. The reference reports its authenticated app rail as opaque `#fafafa`, with inset shadows and no backdrop filter. Recessed depth is the relevant lesson for Amber's charcoal navigation.

Do not copy the product's route names, proprietary font/assets, referral/payment/account features, or documented accessibility defects. Amber needs persistent labels, keyboard/touch parity, accessible names when collapsed, viewport containment, and focus return. Avoid the observed hover-only discovery and viewport-state quirks. The attached document is design research, not a verified specification of Amber.

## Three requested repositories

| Source and pinned revision | What was inspected | Decision for Amber |
| --- | --- | --- |
| [dashersw/liquid-glass-js](https://github.com/dashersw/liquid-glass-js/tree/78cb6ccb0b9987bb60a88b14ccbd13a9e6e8ab2a) | README, MIT license, `container.js`, `button.js` | Reference for edge light and bounded translucent chrome. Do not replace every button with a WebGL canvas. |
| [paper-design/liquid-logo](https://github.com/paper-design/liquid-logo/tree/689bb38a1e0d5a6a8baf2d34847635eefde19994) | README, PolyForm Shield license, package, canvas and hero sources | A short, original Amber brand moment is optional. Reuse no third-party example logos. Keep its Next.js demo architecture out of this Vite app. |
| [ruucm/shadergradient](https://github.com/ruucm/shadergradient/tree/68bdd740037a11c639f8b91fd775949c71d718d0) | README, React package metadata, canvas source | Possible bounded sample/welcome backdrop with an opaque text region. Static gradient is the default fallback. |

### Liquid glass adaptation

The pinned glass source samples `document.body` through `html2canvas` and renders with WebGL. Its button loop schedules animation frames continuously. React cleanup, resize/scroll/content refresh, context loss, and document-capture boundaries need deliberate handling. These are source observations, not measured performance failures. Prefer CSS inset material for navigation and controls. If a refractive accent survives the first review, isolate it from private task content, keep semantic DOM controls, and qualify unmount/reduced-motion behavior.

The MIT text is included in [the snapshot](references/liquid-glass-js/LICENSE). The README is a demo integration guide, not proof of production readiness in this application.

### Liquid logo adaptation

The source demonstrates image-to-shader preparation and a configurable canvas. Use an original Amber symbol and an independently useful static version. The demo's Next.js, Vercel storage/analytics, upload service, and share route are not needed in Amber. The repository's [PolyForm Shield license](references/liquid-logo/LICENSE) is included; do not describe it as MIT or assume a dependency's terms are identical. Record the actual installed package and its terms before shipping reused code.

### Shadergradient adaptation

The pinned React package declares MIT and React 18/19 support, with `three` and `@react-three/fiber` peer dependencies. Its canvas supports lazy mounting and pixel density. It also modifies Three shader chunks. Confirm the exact installed versions, resource loading, cleanup, and integration before adoption. Do not add the entire monorepo or assume React peer support proves this app works.

Use at most one graphics treatment visible at a time. Stop or unmount decorative rendering when hidden. Reduced motion, low-resource conditions, and WebGL failure must show a static composition. Keep normal text, selection, focus, scroll, and pointer input in DOM. No speed or battery claim has been measured in this audit.

## Reference package boundary

The snapshots are selected files, not full clones or runnable copies. A future implementation must use supported pinned packages or a maintained adaptation and preserve applicable notices. The original attachments are copied byte-for-byte. Their SHA-256 hashes and each upstream file's provenance are in [manifest.json](references/manifest.json).

Only these two provided attachments and selected public source files were included. Unrelated untracked reports and audit worker files were not published. This repository is private; do not change visibility or upload private references/screenshots to a public host.
