# Vishal: continue the manager workflow

Read [CHAT-AND-VOICE.md](CHAT-AND-VOICE.md) first for the latest owner direction, configuration, implementation and limits. [Conversation evidence](conversation-evidence/README.md) supersedes the earlier shell captures; [CHAT-REFERENCES.md](CHAT-REFERENCES.md) pins T3 Code and LearnHarness. The new first contact is chat with a top composer, contextual summaries and review cards. Keep the recessed buttons, actual mic-reactive bead, editable dictation and existing confirmation/nonce path.

The owner rejected the previous design. More glass and polished buttons did not solve the central problem: managers could not tell what the information meant, what Amber needed, or what would happen next. The current independent implementation addresses that core path. It still needs owner review and a real manager usability session.

The current shell uses a top menu for Ask Amber, Inbox, Jobs, Connections, search and setup. A small Activity control overlays the workspace and exposes real pending requests and finished workflows on hover, click or keyboard focus. Keep this newer shell as the #61 comparison direction.

Start with [MANAGER-AUDIT.md](MANAGER-AUDIT.md), the [current evidence](navigation-evidence/), and the branch diff in [draft PR #61](https://github.com/manyakaistha/amber-computer/pull/61). The comparison branch is `design/independent-workspace`; the tested backend base remains `70b0f33`. A fresh fetch found `integration/54-followup` at `19412bf`, including the new `GET /api/me` verified-attribution signal. That newer backend was inspected but not merged into this comparison branch; integration against it still needs its own connected check. Preserve Claude's separate branch and uncommitted work. Nothing is merged or deployed.

Resources are available in this same branch:

- [User's product-design skill](../2026-12-03/references/product-design-engineering/SKILL.md)
- [User's Adaption reference](../2026-12-03/references/Adaption_Design_Reference.md)
- [Anthropic frontend-design skill](../2026-12-03/references/anthropic-frontend-design/SKILL.md) and its license
- [Pinned source manifest](../2026-12-03/references/manifest.json) and reference snapshots for liquid-glass-js, liquid-logo, and shadergradient
- Official Linear, Notion, and Ramp interaction references linked in the audit
- `scripts/verify_independent_ui.py`, `scripts/verify_manager_requests.py`, and `scripts/record_tactile_approval.py` for real local user paths and reviewable evidence

Use subagents for independent manager walkthroughs, source/contract review, and accessibility. Require observed findings; label screenshot opinions separately from executed behavior. Keep workers read-only or in isolated worktrees/disjoint output paths. A coordinator serializes shared docs and code. Do not replace domain data with invented supplier names, owners, risk scores, savings, completion percentages, or dates.

The owner’s latest direction: do not spoon-feed navigation instructions. Let the object hierarchy, familiar labels, selection, visible status, and direct controls make the next action apparent. Retain essential decision facts and consequences.

Maintain these interaction rules: saved request plus current nonce gates each decision; changed evidence invalidates old approval; changed constraints require a new review; draft is never described as issued; an uncertain action is reconciled rather than resent; pending feedback precedes server-confirmed success; source inspection returns to the same request. Verify actual receipts, not just status badges.

Watcher audit on 4 December: the local duplicate `Amber design #56 owner feedback observer` is disabled. Vishal’s latest issue report says his single loop resumed, but that remote loop’s current execution was not independently confirmed here. Keep ownership explicit; do not report an active loop from an old comment.

For ongoing implementation, use the existing authorized 15-minute feedback mechanism if one is already active. Check for it before adding a duplicate watcher. Post each meaningful design revision to issue #56 with exact branch/SHA, before/after PNGs, source/fixture labels, the task exercised, and remaining limitations. Do not announce a screenshot without attaching/embedding it. Do not stop the other design effort.

## Short prompt for a new thread

> Fetch origin and inspect `design/independent-workspace` / draft PR #61. Read `docs/design/independent-workspace/CHAT-AND-VOICE.md`, `CHAT-REFERENCES.md`, the current evidence and this handoff. Preserve both design branches. Continue the chat-first manager experience using Terra subagents for independent UX, contract and accessibility reviews. Keep context scoped to the visible page and authorized jobs, dictation editable, and every approval in the existing current-nonce confirmation flow. Exercise the real configured chat, microphone/ASR and review paths; post before/after PNGs and exact SHAs to #56 after each meaningful design revision. Check the existing 15-minute feedback mechanism before restoring it; do not duplicate a watcher or claim one is active without checking. Reconcile newer integration backend changes in separate verified work. Do not stop Claude, merge or deploy until the owner selects the design.

GitHub status after publishing this revision: PR #61 reports **conflicting** against `integration/54-followup` (`19412bf`). This is a locally verified comparison branch, not a merge-ready integration. Resolve those overlaps in separate integration work and rerun the connected paths before requesting a merge. No merge or rebase was performed in this pass.
