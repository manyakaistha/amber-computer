# Implement the Amber workspace design

Use this brief in Vishal's new thread. The linked planning PR contains the references and council reports. [Issue #56](https://github.com/manyakaistha/amber-computer/issues/56) holds feedback, screenshot evidence, and the implementation checklist.

## Model and authorization

The requested coordinator is **Opus 5.5**, with Opus 5.5 subagents as needed for this implementation thread. Verify the exact available model identifier and runtime mode. Do not silently substitute another model or revive the older multi-provider council instructions. If unavailable, report that boundary. This audit itself used only OpenAI Luna, Terra, and Sol.

When this brief is invoked for implementation, carry out the design plan autonomously within its scope. Create isolated implementation branches/worktrees, implement bounded slices, run appropriate non-live checks, exercise actual local user paths, post screenshots, and open draft PRs. Do not merge or deploy. Do not make real vendor communications, issue real POs, write production records, call live models/CLI providers, buy services, change account/repository visibility, commit secrets, or modify the frozen blueprint and verifier.

Keep #55's qualification process with its current coordinator. Keep #54's release hold until that queue is explicitly released. This design task does not release unrelated enterprise work. Continue independent design/token/shell work when a dependency is held and report exactly what cannot proceed. Do not stop for ordinary choices about file names, layout, tokens, or component shape.

## Start from actual repository state

1. Read `AGENTS.md`, `CLAUDE.md` if present, this dossier, and the latest full #32/#42/#54/#55/#56 bodies and relevant comments. Do not paste old raw council logs into your context.
2. Check local dirty state and preserve user work. Fetch/pull with a safe fast-forward when appropriate. Record the actual main and candidate SHAs.
3. Read [BRANCHES.md](../BRANCHES.md). E8's UI and paired routes already exist in the enterprise rollup. Do not recreate them or cherry-pick the whole feature queue again.
4. Read [PLAN.md](../PLAN.md), [REFERENCES.md](../REFERENCES.md), the supplied Product Design Engineering skill, Adaption sections 14/16/17/18, and the downloaded Anthropic skill. Missing companion references in the supplied skill are disclosed; do not claim to read them.
5. Inventory every existing route, visible action, service dependency, and state in the chosen matched checkout. Capture baseline screenshots and run the existing local sandbox path before changing behavior. If rollup/release is held, keep dependent implementation held.
6. Transfer the 15-minute feedback watcher using [WATCHER.md](WATCHER.md). Keep one feedback actor and independent checkpoints across machines. Do not launch competing #28-style loops that can merge changes.
7. Post a claim on #56 with branch/worktree, app SHA, file ownership, dependency/release state, first acceptance scenario, and watcher owner.

## Design requirements

Implement Amber field desk: charcoal task panels, restrained amber signal, inset labeled navigation, precise controls, one clear next action, and a readable source-linked decision. Global destinations are Home, Jobs, Decisions, and Connections; Settings/Help are utilities. Job views are Summary, Workflow, Evidence, Decisions, and More.

Make zero jobs and sample onboarding useful. Show actual task progress, waits, and consequences. Keep selected project and job visible. Use plain labels while preserving technical details for inspection. Match the app's existing React/Vite/TypeScript stack. Separate component behavior from visual material. Do not add a generic marketing page or unnecessary framework migration.

Correct the P80 false certainty, names-only file input, and misleading create/review boundary before calling the workflow ready. Show stale evidence, unknown effects, partial data errors, and unavailable services honestly. Keep exact money categories and business lifecycle states separate. Project selection must be enforced by backend scope. Never use UI state or an editable name to grant authority.

Keep optional effects behind the complete static flow. A shader is not a delivery milestone. Use an original Amber mark and no third-party demo logos. Keep approvals, critical text, and data opaque/readable. Check reduced motion, missing WebGL, context loss, hidden tabs, long text, narrow widths, touch, zoom, focus, and keyboard behavior.

## Run a bounded council and implementation team

Use a small flat team. Workers do not spawn more workers. Start with a product/workflow reviewer, a shell designer/implementer, and a state/API implementer only when their file ownership can be disjoint. The coordinator adjudicates, integrates, and owns shared state.

Give each worker this explicit contract:

```text
Objective: <specific PLAN.md phase and user outcome>.
Authorization: implement only this bounded slice; local non-live use/checks;
commit to your isolated assigned branch; no merge, deploy, real external effect,
paid/live model call, account change, secret commit, or nested delegation.
Inputs: <app SHA, source paths, reference sections, issue, dependency state>.
Owned paths: <exact files/directories>. Do not edit any other paths.
Acceptance: <real input, UI action, persisted side effect, visible result>.
Evidence: <before/after and state PNGs, viewport, SHA, command, observed result>.
Shared files and issue updates belong to the coordinator.
Return PASS | ISSUES | BLOCKED, commit SHA, brief changed behavior,
commands and observed output, evidence paths, and unresolved dependencies.
```

Only one worker edits `App.tsx` and the global styles at a time. Serialize `api.ts`, `types.ts`, `rest.py`, `cli.py`, `server.py`, `core.py`, schema/generated files, dependency manifests/locks, progress registries, and canonical checklist updates. Split `JobExtras.tsx` ownership explicitly before two workers use it. Use an integration handback rather than parallel writes to those files.

After the first shell slice, hold a read-only critique from a peer agent. Check task clarity and state correctness against the actual screenshots and connected path. Resolve objections with source/runtime evidence; do not concatenate opinions. Verify each phase's exit predicate before the next phase depends on it.

## User-path verification

Use the current repository's documented local sandbox. A starting point after checking its current CLI is:

```bash
uv run --all-packages python scripts/demo.py --fresh --manual-rev-b --ui dev --dir var/ux-proof/<unique-run>
```

Use the actual printed backend/UI URLs. Run only mock/non-live providers. Existing `seed_alpha.py` is an alternate read-mostly baseline. Check the relevant README and script arguments before use; never assume this command proves current enterprise wiring.

Exercise the full acceptance scenarios in PLAN.md. Run frontend `npm run typecheck` and `npm run build` in `apps/mission_control` after UI changes. Run affected non-live behavior tests and current lint/codegen requirements per slice. Reserve one serial full `scripts/verify.sh` for the integrated candidate after dependencies are ready; coordinate with any ongoing #55 gate rather than competing for the runtime slot.

Do not report tests as proof of rendering, screenshots as proof of persistence, or previous branch results as proof of this SHA. Name exact commands, inputs, observed output, and limitations. For any reported benchmark or metric also name dataset, run range/count, and limiter. If errors prevent proof, report INCONCLUSIVE.

## Screenshots and feedback are delivery requirements

After each visual slice, post the issue comment described in [SCREENSHOT_COMMENT.md](SCREENSHOT_COMMENT.md). Include actual rendered before/after PNGs plus narrow-screen and relevant failure/decision states. Keep source mode, app SHA, evidence commit, viewport, and behavioral result in each update.

The owner should be able to see the images directly in #56. Verify issue image rendering with an authorized reviewer context. A path on your workstation is insufficient. Keep private images private; use authenticated GitHub attachments or tested repository-backed images without public hosting. If image publication is unavailable, post artifact links and mark the image requirement BLOCKED. Do not call that slice visually delivered.

At each 15-minute feedback tick, read full authoritative issue bodies and new owner comments, acknowledge applicable instructions, and incorporate them within scope. The initial watcher attached to this planning thread is observation-only; transfer active implementation handling to this new thread without duplication. Re-check feedback before final handoff. Do not interpret an absence of feedback as approval to merge or expand scope.

## Finish with a reviewable result

Open draft implementation PRs to the authorized base. Link them to #56 and the relevant #54/#42 items. Publish a final table of user outcomes, app SHA, observed proof, screenshot comments, and remaining limitations. Update checklist entries only when the user path has been observed. Keep live/provider/deployment items open.

Leave a compact state capsule with the current branch/SHA, completed phases, next bounded task, file ownership, watcher owner/task ID, blockers, and links. The owner should not need the prior thread transcript to continue.

## Short prompt for the new thread

```text
Use Opus 5.5 and bounded Opus 5.5 subagents to implement Amber design issue #56.
Fetch the latest repo and the design/mission-control-hackathon-plan branch.
Read docs/design/2026-12-03/handoff/VISHAL.md, PLAN.md, BRANCHES.md, and the
bundled skills/references. Follow that handoff fully. Reuse the enterprise E8
delivery, honor current #55/#54 release holds, and preserve existing behavior.
Transfer the single 15-minute owner-feedback watcher. Implement and verify
bounded slices in isolated branches; post real before/after and state PNGs
inline in #56 after each visual slice. Open draft PRs. No merges, deployment,
live provider calls, real mail/POs, or production writes. Continue autonomously
within scope and report observed user-path evidence and remaining gaps.
```
