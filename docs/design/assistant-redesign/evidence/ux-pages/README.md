# Page-side usability fixes (`ux-pages`)

Base commit: `25a28c2` (`origin/design/assistant-redesign`), addressing page-side P1/P2 findings from `docs/design/assistant-redesign/probes/usability-tern-25a28c2.md`.

## Changes

- **P1-1 — Sticky confirm sheet header & footer + visible scroll cue** ([Hitl.tsx](../../../../apps/mission_control/src/panels/Hitl.tsx), [pages.css](../../../../apps/mission_control/src/pages.css)):
  - Structured `.approval-confirm` as a flex column (`header` + scrollable `.approval-confirm-body` + sticky `footer`), resetting `scrollTop = 0` on open.
  - Added a visible `"Scroll for note and details ↓"` cue and bottom fade whenever the body overflows and is not at the bottom, plus a subtle top scroll shadow once scrolled.
  - Both `Cancel` and `Confirm approval` remain visible and hittable via `elementFromPoint` without scrolling at `1440×1000`, `820×960`, and `390×844`. Nonce, stale-request, and evidence modal behaviour are unchanged.
- **P1-5 — "Sample" tag, neutral Connections copy, and "Tern service"** ([ui.tsx](../../../../apps/mission_control/src/ui.tsx), [design.css](../../../../apps/mission_control/src/design.css), [ReviewBrief.tsx](../../../../apps/mission_control/src/panels/ReviewBrief.tsx), [Inboxes.tsx](../../../../apps/mission_control/src/panels/Inboxes.tsx), [Economics.tsx](../../../../apps/mission_control/src/panels/Economics.tsx)):
  - Replaced `"Synthetic"` with a shared `<SampleTag />` component (`.sample-tag`) displaying `"Sample"` with `title` and `aria-description` `"Sample supplier from the demo data set"`.
  - Shown once per card (in `decision-offer` / card header) instead of repeating across evidence excerpts and comparison rows.
  - Rephrased `"No services are reporting"` to `"No connected services yet"` and `"Work mail is disconnected."` to `"Work mail is not connected yet."`.
  - Mapped user-visible `"amberd"` strings in Connections Details and Economics chart labels to `"Tern service"` while keeping internal identifiers unchanged.
- **390px bottom clearance** ([shell.css](../../../../apps/mission_control/src/shell/shell.css)):
  - Added bottom scroll padding (`--float-clearance`, including `env(safe-area-inset-bottom)`) to `.workspace-content` so scrolled page content clears the floating `Activity` and `Sandbox demo` pills on every page (verified at `390×844` on Connections: `107.9px` clearance from `Activity` / `Sandbox demo`).
- **P2 polish — Single prominent job status** ([Overview.tsx](../../../../apps/mission_control/src/panels/Overview.tsx), [WorkStory.tsx](../../../../apps/mission_control/src/panels/WorkStory.tsx)):
  - Removed the redundant `"Workflow finished"` / `"Workflow complete."` repetitions on the Job Overview page so `AgentStatus` states the workflow status once prominently. (History subtitle preview in `src/conversation/**` and `apps/amberd/**` is outside this task's file scope.)

## Before / after measurements

| Check | Before (`25a28c2`) | After |
| --- | --- | --- |
| Confirm buttons at `1440×1000` (unscrolled) | `top: 930.6, bottom: 970.6`, `hittable: false` | `top: 869, bottom: 909`, `hittable: true` |
| Confirm buttons at `820×960` (unscrolled) | — | `top: 831.8, bottom: 871.8`, `hittable: true` |
| Confirm buttons at `390×844` (unscrolled) | `top: 1104.0, bottom: 1148.0`, `hittable: false` | `top: 723.9, bottom: 767.9`, `hittable: true` |
| Connections last panel clearance at `390×844` | `32.5px` above pills (`16.5px` above scrollport bottom) | `107.9px` above pills (`91.9px` above scrollport bottom) |

## Evidence files

- `before-confirm-1440.png` / `after-confirm-1440.png`, `after-confirm-820.png`
- `before-confirm-390.png` / `after-confirm-390.png`
- `before-inbox-1440.png` / `after-inbox-1440.png`
- `before-job-finished-1440.png` / `after-job-finished-1440.png`
- `before-connections-390-top.png` / `after-connections-390-top.png`
- `before-connections-390-bottom.png` / `after-connections-390-bottom.png`

## Verification

Each verifier ran on a fresh `scripts/demo.py --manual-rev-b --ui dev` instance:

| Check | Result | Notes |
| --- | --- | --- |
| `npm --prefix apps/mission_control run build` | PASS | `tsc --noEmit && vite build` clean (`361ms`). |
| `scripts/verify_navigation.py` | PASS | 0 page errors, 0 layout failures at `1440`, `1024`, `820`, `390`. |
| `scripts/verify_independent_ui.py` | PASS | Includes updated `"Sample"` + tooltip/description assertions, `elementFromPoint` hit-testing at `1440×1000`, `820×960`, `390×844`, and `390×844` Connections pill clearance; passed on Playwright's bundled `Chromium 143.0.7499.4` after switching [Citations.tsx](../../../../apps/mission_control/src/panels/Citations.tsx) to `pdfjs-dist/legacy/build/pdf.mjs` and `pdf.worker.min.mjs`. |
| `scripts/verify_independent_ui.py --stale-only` | PASS | Confirmed `STALE_NONCE` rejection and read-only superseded history (`before: 1, after: 1`). |
| `scripts/verify_manager_requests.py` | PASS | Intake constraint edit + multi-option selection persisted with `0` external effects and `0` page errors. |
| `scripts/capture_assistant_ui.py --skip-live-chat` | PASS | Live Codex chat returned `503 Assistant provider failed` (provider quota unavailable); `--skip-live-chat` verified home, transition, jobs, job detail, evidence, decisions, inbox, connections, activity, 503 state, and voice pending-send at `1440`, `820`, `390`. |
