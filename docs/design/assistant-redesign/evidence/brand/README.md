# Brand: Amber → Tern, new app icon

Code under test: `99b1f2d` on `design/assistant-redesign--brand` (base `29f82d3`). This README and the evidence files are added in the following commit.

## Chosen icon: variant B, "Level flight"
![comparison](icon-comparison.png)

Candidates (all squircle tile in the `design.css` teal gradient, `#15545a`/`#0d4247`, sheen + inner highlight + light mark with soft drop shadow): `tern-A.svg` twin swept blades, `tern-B.svg` level flight, `tern-C.svg` parallel arcs. A first round (leaf-like fanned strokes, a "T" crossbar, stroke chevrons) was discarded: they read as a leaf, a katakana ト and a sprout.

Why B: it is the only candidate that reads as a bird at every size. The pointed, tapered wing pair makes a bold V silhouette that survives at 16px (A collapses to two slashes, C to two faint scratches), and the two nested wing pairs read as swept tern wings, not a generic check mark. It is symmetric, so it sits stably in a squircle and in the 24px chat avatar. The tapered blades are filled shapes, so there are no stroke-cap artefacts when scaled.

Shipped (`apps/mission_control/public/`): `favicon.svg`, `favicon-32.png`, `favicon-16.png`, `apple-touch-icon.png` (180px, full-bleed square without the edge stroke, since iOS applies its own mask). No web manifest exists in the app, so no manifest icons were added. Component: `src/brand/TernMark.tsx` (geometry mirrors `scripts/build_brand_icons.py`, which regenerates everything: `... build_brand_icons.py sheet --out DIR` / `assets --variant B`).

In context: `topbar-logo-2x.png` (32px top bar), `chat-avatar-row.png`, `money-review-1440.png` (24px answer avatar), `job-1440.png` (job status emblem, which also had a lettered "a"), `home-1440.png`, `home-390.png`, `job-390.png`.

## Rename
`src/brand.ts` exports `PRODUCT_NAME = "Tern"`; `scripts/brand.py` holds the same for the Playwright checks. Backend: SYSTEM prompt, the provider timeout / context strings, and the 503 message now say Tern. The HTML `<title>` is "Tern" (was "Amber Mission Control"). No script or eval referenced the old title.

Backend finding: the receipt claim guard (`assistant_outcomes._SUBJECT`) and two prompt-normalisation stop lists keyed on the literal name "amber", so "Tern has sent an RFQ…" would have bypassed the guard. Fixed (Tern added alongside Amber) with 6 new cases in `evals/test_assistant_claim_guard.py`; 3 of them fail without the fix.

## Verification (all at `99b1f2d`'s tree; fresh demo for each run)
| Check | Command | Result |
|---|---|---|
| Build | `npm run build --prefix apps/mission_control` | passed (`tsc --noEmit` + vite) |
| Backend | `uv run --all-packages pytest -q evals/test_assistant_providers.py evals/test_assistant_disconnect.py evals/test_e1_enterprise_auth.py evals/test_assistant_agentic.py evals/test_assistant_claim_guard.py` | 104 passed (98 at base + 6 new) |
| UI capture | `scripts/capture_assistant_ui.py --url http://127.0.0.1:5723 --audio var/voice_sample.wav --out var/brand-cap` (live Codex provider) | exit 0, 0 live 503s; `capture-summary.json` |
| Navigation | `scripts/verify_navigation.py --url ... --out ...` | exit 0, no page errors or layout failures; `navigation-verification.json` |
| Brand | `scripts/verify_brand.py` | title, icon links (200), 32px/24px marks, no "Amber" in text/aria on Ask/Inbox/Jobs/Connections |

Note: two earlier capture attempts failed with `503 Assistant provider failed` because the Codex account hit its usage limit (`codex exec` printed "You've hit your usage limit"); the rerun after the reset passed. The run before the AgentStatus edit also passed. `verify_brand.py` and the capture ran against the same UI source (only backend guard changed in between).

## Remaining "Amber" in `apps/mission_control/src`
Only `api.ts:61,69,71`: the `AmberEnvelope` type name in a comment and the `X-Amber-Project` request header (internal API contract).

## Left unchanged on purpose (user-visible but out of the stated scope)
- `server.py:118` and `planner/adaptive.py:141-142`: "Amber cannot plan …" HITL titles/questions, asserted by six evals (e.g. `test_54_planner_budgets.py:279`). Needs a coordinated follow-up.
- `server.py` MCP `INSTRUCTIONS` ("Amber Computer runs …") is the product/MCP server identity, not the assistant UI.
- Unused `.workspace-mark` / `.amber-seal` / `.agent-letter` CSS rules remain in the owned CSS files.
