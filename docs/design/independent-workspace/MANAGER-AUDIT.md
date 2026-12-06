# Manager workflow audit and revision

Latest extension: [chat and voice workspace](CHAT-AND-VOICE.md) and [conversation evidence](conversation-evidence/README.md). The original inbox audit remains the foundation of the approval flow; chat is now the first entry point. Terra's new integration and screenshot critique are recorded in the extension.

The rejected design polished controls before giving the information a coherent place. A manager was being asked to approve $1,329,000 while seeing only a supplier code and a price. This revision makes the request, comparison, sources, decision, and resulting business record one continuous task.

## Council and evidence limits

Reviewed baseline: `201775e801966acfe00fbcbda2f8a4d495438882` on `design/independent-workspace`.

- [mk-jio Hydrogen on Mac mini](t3-thread://v2/66a65353-a5f9-4bdd-85c2-d5f04c6a1d95/mcp:launch:d717ce783b0b78f9a5aeb7d5c58e0f7e1bb259c8c5d4fc812183869e74c0d6af): exact-source inspection, backend contract probes, and official product references. Executed model reported `gemini-4-hydrogen-high`.
- [OpenCode on Mac mini](t3-thread://v2/66a65353-a5f9-4bdd-85c2-d5f04c6a1d95/mcp:launch:b634addb7058c5050e6aafb45a1b8f9546f517913f5a1a74a3b994075f5eb227): independent source/contract critique and product references, using `opencode/big-pickle`.
- Luna: actual read-only Chromium navigation, then a second walkthrough of the implementation at desktop and 390px width. It opened sources, returned to the request, and cancelled a decline confirmation. It did not resolve requests.

The remote tool rejected worktree isolation for linked delegates. Both remote reviews therefore ran read-only in the existing Mac checkout, using `git show 201775e:<path>`; neither switched branches or changed Claude's work. No target app was running there, so neither remote review is represented as a browser test. The local walkthrough and coordinator's connected replay supply the runtime evidence.

## Findings and dispositions

| Problem reproduced | Result in this revision |
| --- | --- |
| `ReviewBrief` ignored the comparison already stored in `Ticket.proposed_diff`. Its default view showed supplier ID and amount. | A saved-request brief shows the named supplier, quote, extra project costs, comparison total, configured project budget, eligible alternatives, and exclusion reasons. Context is checked against the exact packet's vendor, amount, and nonce. |
| Current approval had no explanation for choosing V-C over cheaper quotes. | Current verdicts explain eligibility. The table retains excluded/no-bid suppliers rather than silently dropping them. |
| `api.resolve` accepted only binary decisions; `Ticket.options` were not rendered. Intake required `edit` plus `constraint_patch`. | Option cards preserve `option_id`; common missing fields have typed inputs; edits use `constraint_patch` and an explicit confirmation. Infeasible awards can submit changed date/budget constraints for rechecking. |
| All `hitl_award` items were called purchase order drafts, including infeasible/no-award requests. | The queue uses the actual request title and request kind. |
| Evidence and review were separate destinations. | The inbox remains visible while reviewing; excerpts are beside the brief, and the source dialog returns focus to the originating excerpt. |
| Terms were hidden as raw JSON; shipping and on-site forecast looked inconsistent. | The supplier's conditional shipping commitment is visible. Planning arrival is separately labeled P80 with its award-date basis and need date. Shipping versus arrival is explicitly explained. Raw records remain secondary. |
| Approval erased the request and offered a vague instruction to look elsewhere. | The selected inbox request remains open. Pending/recorded feedback precedes the actual per-PO record, including draft number/state and the issuance handoff. Generic COMMIT counts, which include emails, are not used as PO issuance evidence. |
| Managers faced a low-level event feed as the main history. | Default work history is built from actual requests, ledger receipts, and evidence revisions. Raw execution events remain available separately. |
| Uploaded files disappeared from the user's view. | A searchable job document library lists stored files, versions, replacement status, and authenticated downloads. Uploading is still honestly described as storage rather than automatic workflow ingestion. |
| A stale award could still be advertised as actionable elsewhere in the UI. | App and agent status use the same stale-award exclusion as review. Both decision buttons require the current packet. |
| New jobs landed on an overview without a clear next task. | Creation opens the job's requests directly, including missing-information forms. Amber's execution budget is distinguished from the procurement budget. |
| Luna's second pass found a clipped mobile table, text covered by the sticky footer, and conflicting timezone formats. | Supplier rows become stacked mobile cards; mobile actions remain in normal flow; request timestamps use the browser's local timezone consistently. |

Verified source probes included `git show 201775e:apps/mission_control/src/panels/ReviewBrief.tsx`, `Hitl.tsx`, `Inboxes.tsx`, `api.ts`, and `workspaceTypes.ts`, compared with `packages/amber_harness/src/amber_harness/{core,outbound,completion}.py` and `apps/amberd/src/amberd/rest.py`. The coordinator reran these reads and observed the current requests through the real local API.

Two critique claims were corrected: supplier legal names are already available from the ERP `directory` node, so this was a frontend omission; and a supplier ship date differing from modeled on-site delivery is not itself a data error. The design must explain that distinction. The `Completion` type already had `met`; the missing per-order contract/rendering was the relevant gap.

## Product references translated into behavior

- [Linear Inbox](https://linear.app/docs/inbox): keep a selected item and its actions in a focused inbox context. Applied to the queue plus request brief; snoozing was not added without a persistent backend contract.
- [Linear Triage](https://linear.app/docs/triage): separate work awaiting a decision from normal work. Applied to explicit decision/information/conflict/interruption labels, with real request titles.
- [Notion database layouts](https://www.notion.com/help/layouts): important properties belong to the object, with detail panels for supporting material. Applied to the purchase request's named supplier, financial facts, conditions, and evidence region.
- [Ramp procurement](https://support.ramp.com/ramp-procurement-quick-start-guide/): connect a request and approval to the resulting order record. Applied using Amber's own draft-only semantics; Ramp's issuance behavior is not assumed for Amber.

The Adaption material reference still informs floating navigation, inset search, raised controls, larger continuous-corner surfaces, and restrained glass. Content surfaces are quieter and more opaque so hierarchy comes from information rather than a stack of competing shadows. The original supplied skill, Adaption reference, Anthropic frontend-design skill/license, and pinned library snapshots are bundled under [references](../2026-12-03/references/).

## Verification and honest limits

See [current evidence](navigation-evidence/) and its capture manifest; [the preceding checkpoint](manager-evidence/) is retained for comparison. The current manifest records the exact app SHA, commands, data, and screenshots. `scripts/verify_independent_ui.py` executes the real connected local workflow: queue/search/routing, supplier comparison, source focus return, cancel confirmation, optional read failure/recovery, upload/retrieval/library, PDF highlighting, narrow navigation, Rev B, explicit discrepancy acknowledgement, current approval, persisted draft receipt, and stale nonce refusal. No live providers are used.

`scripts/verify_manager_requests.py` exercises real composer intake and numeric budget editing with a review note. Its multi-option check is explicitly an inert seeded contract fixture resolved through the real UI/API; it proves option persistence and zero effects on that job, not full email-conflict ingestion.

Early replay attempts clicked a source button containing the words “approved submittals” because an old test locator matched any button containing “Approve.” The locator now identifies the actual primary decision control. The approval/nonce assertions were retained. Build retains the existing bundle-size and dependency-directive warnings.

This is agent walkthrough evidence, not a measured human usability study. The owner's target remains: a new nontechnical reviewer should complete at least four of the five tasks below within 20–30 minutes, without coaching or an incorrect external action. That result has not been measured.

1. Identify the current request and why Amber needs a person.
2. Explain the supplier choice, total, delivery condition, and material alternative exclusions.
3. Open a cited source and return to the same request.
4. Explain and confirm the intended decision, or provide the missing information.
5. Find the resulting draft/outcome and identify what a person must do next.

## Remaining product work

1. **Ownership and scoping:** consume the newer `GET /api/me` verified-attribution contract from integration `a93bbfd` (not in this tested base), then wire team identities and assignment, then scope Jobs/Attention/Connections consistently by project. Do not infer ownership from a free-text reviewer name. The Review inbox is workspace-wide and must not be represented as personal assignment.
2. **Other workflow briefs:** procure-package has the richest domain data. Submittal chasing, PO amendments, delivery confirmation, and reconciliation need equally clear domain-specific summaries and outcomes. The generic work history is useful but is not a complete business brief for each workflow.
3. **Reports and operations:** render verified report bodies rather than only report citations; give uncertain actions a guided reconciliation flow; move circuit-breaker/RBAC/MCP diagnostics into an administrator-oriented destination. Existing diagnostic views are retained.
4. **Richer intake and revision explanation:** add a server-provided field schema for complex input values, structured revision deltas, and an explicit document-ingestion contract. The current common-field forms do not claim to cover every possible adaptive planner schema. Uploading does not trigger unsupported reprocessing.
5. **Handoff ownership and accessibility:** replace unassigned issuance handoffs with real owners when the identity contract is ready; perform a human usability session, full contrast/keyboard/screen-reader review, and production browser coverage. Code splitting is still needed for the large initial bundle.

These are concrete follow-ups, not implemented features. Keep both design branches available for comparison; do not merge automatically or stop Claude's continuing work.

## Owner correction: communicate through the interface

The owner rejected instructional copy as a substitute for intuitive UX. The Dec 4 pass removes the workspace walkthrough, review checklist prose, repeated navigation instructions, and empty-state coaching. The default screen is a familiar Review inbox: selected request, explicit pending state, named supplier, comparison, delivery facts, adjacent source controls, and an “Approve draft” action. Source cards keep their document icon, page, excerpt, verification state, hover/focus, and arrow. Superseded requests expose an actual “Open current request” control instead of text explaining where to click.

Financial and operational consequences remain visible facts: an unissued draft, no supplier notification, quoted versus comparison cost, shipping versus forecast arrival, and recorded order state. Removing instructions does not mean hiding terms, risk or action scope. The real task paths are rerun against this version; this is still not a human proficiency measurement.

## Owner correction: top menu and floating activity

The full-height sidebar is removed. Inbox, Jobs, Connections, job search, setup and new-job creation are available from a compact top bar. Review content occupies the released horizontal space. A small fixed Activity control opens a glass panel above the content; it does not reserve a rail or move the review when expanded. It shows actual pending requests and recently finished workflows, not fabricated unread notifications.

Hover opens the panel on a fine pointer, with a short leave delay to bridge the gap into the panel. Clicking keeps it open; outside click and Escape dismiss it. Keyboard focus opens it, Tab reaches its controls, and Escape restores trigger focus. Closed content is inert. Touch has an explicit tap/close path. Reduced motion removes transition movement. At narrow widths the top navigation becomes a second row rather than an inaccessible hover-only menu.

The new read-only `scripts/verify_navigation.py` exercises real top-menu search and routing, pending/finished activity links, hover and pinned behavior, outside dismissal, keyboard order/Escape, touch input, responsive widths, reduced motion, and absence of review reflow when the overlay opens. The connected procurement replay is rerun as well.
