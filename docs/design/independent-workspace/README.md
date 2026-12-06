# Independent workspace revision

Latest direction: [chat and voice workspace](CHAT-AND-VOICE.md), [T3 Code / LearnHarness reference dossier](CHAT-REFERENCES.md), and [current conversation evidence](conversation-evidence/README.md). Ask Amber is the first landing page; the existing manager review is one click away. Contextual conversation, real provider-backed answers, editable dictation and recessed controls supersede the dashboard-first entry below. The older screenshots remain as comparison checkpoints.

Current direction: the manager decision inbox, documented in [MANAGER-AUDIT.md](MANAGER-AUDIT.md) with [current evidence](navigation-evidence/) and a [Vishal handoff](VISHAL-MANAGER-HANDOFF.md). The latest pass moves navigation into a top menu and replaces the sidebar with a compact floating activity control. The review uses the released width. It also removes tutorial-style instructions: labels, selected state, visible records, contextual controls, and direct actions carry the workflow. It supersedes the earlier visual checkpoints below. The baseline and earlier screenshots remain for comparison.

The latest revision was critiqued by requested mk-jio Hydrogen and OpenCode agents on the Mac mini and a Luna browser walkthrough. It gives the request a coherent home: a persistent inbox, supplier comparison and rationale, delivery conditions, source excerpts, actual option/information forms, a stored-document library, readable work history, and per-order outcome receipts. The current evidence records its exact app SHA and verification scope. No human proficiency result is claimed.

This is the owner's requested alternative to Vishal's ongoing design, on `design/independent-workspace`. [Draft PR #61](https://github.com/manyakaistha/amber-computer/pull/61) targets `integration/54-followup` so the comparison diff contains the UI and evidence, not the already-published backend slices. Nothing is merged or deployed. Claude is free to continue on its separate branch.

## Baseline and comparison

Fetched all published refs and started from `70b0f33`, which includes #58, #59, #60 and the request-bound actor fix. A final fetch still showed that integration tip. No backend files, manifests, or locks were changed. Existing untracked reports, audit workers, and earlier concept artifacts were left untouched.

The published `design/56-truth` branch at `1ca7c0e` was also inspected. It contains independent delivery-fact and freshness fixes. Its `JobData` fields differ from this branch's fields, so do not combine both `useJob.ts` implementations blindly. Compare the behaviors and choose one data contract before integrating. No replacement shell from Claude was published at the final fetch.

## Product changes

- Persistent labeled navigation, searchable/filterable job records, contextual job views, and a light document layout.
- Job titles come from actual goals. No invented project names, dashboard metrics, or recipient data.
- Shareable job/view URLs, reload and back/forward support, keyboard command search, Escape dismissal, and mobile navigation.
- Vendor quote, owner adders, and comparison total are separate properties. Delivery uses the selected vendor's hash-matched persisted forecast and need date; absent data remains unavailable.
- Core workflow/approval refresh failures disable decisions. Optional supporting-data failures keep healthy job data visible with a warning. Old-project/job output is not reused as current output.
- Decisions show exact packets and require an explicit confirmation. Superseded history is read-only; the server still rejects stale nonces.
- Actual job-specific multipart uploads, file-size feedback, and honest storage-only messaging. The new-job form no longer suggests that file names are ingested or that plan inspection prevents execution.
- Existing workflow graph, citations/PDF highlight, timeline, action history, costs, audit exports, onboarding and connection panels remain reachable.

This is an initial comparison revision, not an owner-approved design or a claim that every enterprise workflow is complete.

## Observed verification

Local services were launched with:

```bash
uv run --all-packages python scripts/demo.py --manual-rev-b --ui dev --dir var/independent-ui-20261203-v3 --amberd-port 8800 --demo-port 8810 --ui-port 5273
```

This uses deterministic replay, mock specialists, and sandbox databases. No live models, real vendor messages, real purchase orders, or production records were used. Earlier exploratory runs used distinct `var/independent-ui-20261203` and `-v2` directories; no user data was cleared.

Commands executed:

```bash
npm run typecheck --prefix apps/mission_control
npm run build --prefix apps/mission_control
uv run --no-project --with playwright python scripts/verify_independent_ui.py
uv run --no-project --with playwright python scripts/verify_independent_ui.py --stale-only
```

Typecheck and build passed. Build still warns about large chunks and a dependency's `use no memo` directive. The final connected replay completed the checks in [verification.json](evidence/verification.json), using local Chromium with desktop 1440×1000 and narrow 390×844 viewports at device scale 1. It exercised search/filters, route reload, keyboard search/Escape, menu focus return, cancelled approval persistence, isolated optional-read failure and recovery, real upload/retrieval, PDF highlighting, mobile navigation, revised evidence and actual approval.

The approved V-B draft committed exactly one local PO effect. A separate stale-nonce attempt returned `STALE_NONCE` and left that effect count unchanged, as recorded in [stale-approval-verification.json](evidence/stale-approval-verification.json). This is bounded correctness evidence, not a performance measurement or broad production qualification.

One earlier exploratory replay timed out waiting for V-B because the revised evidence correctly reopened a discrepancy acknowledgement. The verification path was corrected to acknowledge that explicit local request through the UI before awaiting the recommendation, then rerun on a fresh sandbox. The UI/backend approval gate was not bypassed or weakened.

The primary screenshot set was captured at app commit `46e4bf4`. A later small change removed the history's obsolete test-approval button; the targeted stale-only check verified that read-only history and server refusal. Browser rendering and PNGs were inspected. No full backend suite or live-provider acceptance was run for this frontend comparison. The shared T3 preview twice failed to produce screenshot frames; local Chromium was used for observed evidence instead.

## Screenshots

All images are actual connected-app captures, not generated mockups. Sample vendor/source data comes from the repository's sandbox.

- [Job list](evidence/jobs-desktop.png)
- [Job overview](evidence/detail-desktop.png)
- [Narrow job overview](evidence/detail-mobile.png)
- [Revised quote and current decision](evidence/revision-desktop.png)
- [Confirmation with exact proposed effects](evidence/approval-confirmation.png)
- [PDF evidence and highlight](evidence/evidence-desktop.png)
- [Command search](evidence/command-search.png)
- [Partial-data failure](evidence/partial-failure.png)
- [Decision recorded](evidence/decision-recorded.png)
- [Original UI baseline](evidence/before.png)

The images are committed to the private repository and embedded in #56. Their rendering in a signed-in GitHub reviewer context was not verified here. The images displayed directly in the T3 conversation were verified from the local PNGs. Do not change repository visibility or upload them to a public host to bypass that access boundary.

## Remaining boundaries

Selected-project filtering and provider/connection lifecycle behavior still need a dedicated frontend integration pass against the evolving #54 contracts. This revision does not claim to implement all #54 UI checkboxes. Native keyboard, focus, pointer and narrow layout paths were exercised, but this is not a full accessibility certification, browser matrix, or production deployment review. Code splitting remains follow-up work. Keep the baseline and app SHA explicit when comparing Claude's revision; do not auto-merge either design.

## Current direction: tactile review workspace

The owner supplied the Adaption reference again and requested neo-skeuomorphic depth, personality, and motion that explains completed actions. This direction supersedes the flat appearance in the initial screenshot set above. It stays on the same independent branch; Claude's work was not stopped or overwritten.

The material layer is `src/materials.css`. It defines molded navigation, recessed search/segmented controls, raised buttons, and distinct action/review surfaces. `AgentStatus` projects actual workflow, approval, and ledger state without artificial progress percentages. Completed action events appear with a timestamp and finite acknowledgement motion. Working motion runs only for real running steps.

`ReviewBrief` places the proposed change, supplier or recipient, amount, consequences, and deduplicated supporting sources together. Draft-only effects explicitly say they do not issue or send the PO. Technical details remain inspectable. The confirmation uses a packet matched to the request's current nonce and refuses a request that has changed. A pending request shows a spinner and a waiting message; success animates a check seal only after an OK response. Reduced motion shows the same information without movement.

The latest connected captures and result are under [tactile-evidence](tactile-evidence/). The original flat checkpoint is `d67b25c`; the tactile app capture commit is `987be1e`. Compare these exact revisions rather than mixing their CSS.

Reproduce the tactile run with a fresh unique sandbox directory:

```bash
uv run --all-packages python scripts/demo.py --manual-rev-b --ui dev --dir var/tactile-ui-20261203-v2 --amberd-port 8800 --demo-port 8810 --ui-port 5273
uv run --no-project --with playwright python scripts/verify_independent_ui.py --out docs/design/independent-workspace/tactile-evidence --record-motion
```

Motion capture deliberately delays delivery of the actual local approval response by 2400 ms so the pending state can be observed and recorded. It does not fabricate a response, report completion early, or measure production latency. The mock backend still records the decision and effects. Raw recording is ignored; selected evidence is committed. The first tactile run passed, then a second fresh run captured settled frames after small readability refinements. A preliminary screenshot locator matched hidden history as well as the current request; it was narrowed to the open request before capture. No product assertion was weakened.

New evidence:

- [Raised overview and agent-to-human handoff](tactile-evidence/detail-desktop.png)
- [Human review brief](tactile-evidence/review-desktop.png)
- [Narrow review brief](tactile-evidence/review-mobile.png)
- [Request pending](tactile-evidence/approval-pending.png)
- [Decision recorded](tactile-evidence/approval-recorded.png)
- [Verification record](tactile-evidence/verification.json)

The same no-live-provider, no-real-communication, no-production-write, no-merge, and no-deploy limits remain in effect. The design is for owner comparison, not an approval claim.

The long exploratory video recording was truncated before completion, so it is not published as motion proof. `scripts/record_tactile_approval.py` captures a bounded actual approval on a separate fresh local replay (`var/tactile-ui-20261203-motion`). That clip shows the initial V-C draft, while the full interaction report and main screenshots show the revised V-B path. The short clip uses an explicitly injected 1800 ms response-delivery delay to make pending feedback visible. Both raw and encoded short recordings are decoded before publication.

- [Approval feedback clip](tactile-evidence/approval-feedback.webm)
- [Animated feedback preview](tactile-evidence/approval-feedback.gif)
- [Bounded recording proof](tactile-evidence/short-motion-verification.json)

Record the short clip with:

```bash
uv run --no-project --with playwright python scripts/record_tactile_approval.py
```
