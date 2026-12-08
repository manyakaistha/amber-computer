# Operator UX audit — w2-operator-ux-terra

Static review of HEAD 82185471c92ea1f53f9057bdf0f4b59c9d9041bd; no server, tests, demo, or browser run by this worker. W1 runtime observations are attributed below, not independently reproduced. Severity is operator impact (S1 blocks core journey, S2 material impairment, S3 polish/evidence gap). Read W1 report, map, prior review, demo script and deck as starting evidence. Browser checks are requested, not results.

## Journey map

| Step | Surface and evidence | Assessment |
|---|---|---|
| Create plain-English job | MCP `create_procurement_job` accepts `goal_text` (apps/amberd/src/amberd/server.py:65); REST routes have no create (apps/amberd/src/amberd/rest.py:579); UI selects existing jobs (apps/mission_control/src/App.tsx:69). Demo seeds jobs (scripts/seed_alpha.py:129). | MCP only; not a UI text entry. Jobs are not exclusively created by demo script. Creation is constrained by supported templates. |
| Watch progress | UI overview and workflow (apps/mission_control/src/panels/Overview.tsx:47; Dag.tsx:114), REST DAG and stream (rest.py:585,593). | UI, partial. |
| Understand wait | UI shows generic Waiting for replies and workflow, tickets (Overview.tsx:47; Hitl.tsx:53); REST DAG returns wait kind and wake_at (rest.py:221). | UI partial; no clear elapsed wait or party in summary. |
| Evidence and citations | UI Evidence and PDF viewer (Citations.tsx:183,240); REST citations and node detail (rest.py:229,344). | UI supports source inspection separately from decision. |
| Approve/reject | UI buttons (Hitl.tsx:31,53); REST forwards resolution (rest.py:474). | UI supports basic decisions, no reason field. |
| Steer | UI preview/apply (Hitl.tsx:82); REST forwards (rest.py:479), MCP steer (server.py:163). | UI partial, supported instructions bounded; W1's two free-text probes returned unapplied clarification. |
| Cancel | MCP cancel (server.py:185); no REST route or UI action in rest.py:579 and App.tsx:14. | MCP only. |
| Final report | MCP verified report (server.py:177); REST JSON (rest.py:444); UI Evidence selector (Citations.tsx:243). | UI shows report status, warnings and sources, not the report body; see O4. |

## Findings

### O1 — Starting and unsticking a job (S1)
- Outcome: PM enters a goal and resolves missing details without another technical client.
- Current: UI has job selector, no creation form (App.tsx:69); `/api` has no creation route (rest.py:579); MCP accepts goal text (server.py:65). PLANNING is labeled Running and no-ticket state says no decision needed (Overview.tsx:47,70); empty graph says plan not yet created (Dag.tsx:114).
- Status: partial; class: CONFIRMED DEFECT for misleading PLANNING label, MISSING FEATURE for UI creation. W1's actual MCP probes remained PLANNING with unresolved fields, zero tickets and nodes (w1-exec/REPORT.md §4), though other deployment configurations are unverified.
- Consequence: operator cannot start the journey in Mission Control or tell why a stalled job needs input. Remedy: create form plus explicit unresolved-fields clarification and submit path, preserving supported-scope disclosure. Acceptance: enter an unfamiliar goal, see either executable plan or specific actionable missing fields, supply them and observe progression; unsupported goals must be explicit. Uncertainty: exact clarification mechanism and live-model behavior need runtime validation.

### O2 — Waiting, failures, spend and stopping (S2)
- Outcome: PM sees owner, duration, failure/retry, cost and can stop a job.
- Current: generic waiting status (Overview.tsx:47–49), open waits expose kind/wake time but not elapsed wait in REST DAG (rest.py:221); node details expose last_error (rest.py:89; Dag.tsx:202). Economics offers per-run and aggregate costs with estimate/measurement label (Economics.tsx:22–44). UI has no cancel and REST route list lacks cancel; MCP has it (server.py:185; rest.py:579).
- Status: partial; class: DESIGN RISK and MISSING FEATURE (cancel). Consequence: delays and repeated errors are hard to triage, estimates may be mistaken for current job budget, and stopping requires MCP. Remedy: surface waiting party, since/duration, next action, attempts/error and current-job cost/budget; add cancellation with reason and confirmation of side effects. Acceptance: inspect an aged external wait and retry, compare timestamp/error to event log, see current cost provenance, cancel and verify terminal state and side effects. Uncertainty: wait age and retry detail may be reconstructible from timeline; actual display requires browser check.

### O3 — Decision lacks decision-ready context and editing (S1)
- Outcome: PM signs only after reviewing source, rationale, alternatives, confidence and exact outgoing action, and can request changes.
- Current: ticket displays title/question and buttons; full ticket is collapsed JSON (Hitl.tsx:53–73). Evidence is a separate tab (App.tsx:55–58); no linked rationale, alternatives, confidence or citations rendered at approval. Follow-up message bodies are in proposed_diff (submittal_nodes.py:97–105), but UI does not provide an editor. Resolve submits only nonce, decision and reviewer (Hitl.tsx:31–35); REST also accepts comment and constraint_patch (rest.py:474–476). Rejection raises NodeRejected for follow-ups (submittal_nodes.py:106–107); no demonstrated revision from reason. PO draft is generated after approval (config/templates/procure_package.yaml:99–106), no UI amount/terms editor.
- Status: partial; class: MISSING FEATURE / DESIGN RISK. Consequence: approving can require cross-tab forensic work or signing without seeing exact terms, and rejection cannot express actionable feedback through UI. Remedy: show full proposed action and sourced comparison, confidence/unknowns beside decision; edit and revalidate the exact payload, support reasoned rejection with explicit revision workflow. Acceptance: inspect all recipients/body or PO amount/terms and linked sources, modify one value, see updated approval payload, reject with reason and observe actual agent response before any send/draft. Uncertainty: MCP accepts comment/patch but their downstream effect is not established; this audit does not claim generic edits are supported there.

### O4 — Report is not readable in the UI (S1)
- Outcome: PM reads and forwards a job-specific result with decisions and evidence.
- Current: report builder returns body and finality (packages/amber_harness/src/amber_harness/reports.py:192–207); UI renders only finality, counts, warnings and citation list, not `result.body` (Citations.tsx:237–275). Procurement bid tab, award packet, compliance and risk assemble persisted outputs (reports.py:100–134); status report is job_state (reports.py:88–90). Submittal workflow's report node returns as-of/cutoff, late count, parties, sent count, manual routing and IDs (submittal_nodes.py:138–150); generic verified status report does not explicitly select that node output. RFQ reports depend on available outputs rather than a dedicated narrative (reports.py:92–105).
- Status: partial; class: CONFIRMED DEFECT for absent body in UI; DESIGN RISK for forwardability. Consequence: sources alone are not an executive report; job #2's useful summary is buried in node output, with no observed reply outcomes. Remedy: render report body, job-specific outcome, outstanding actions and provenance, and offer a shareable export with clear finality. Acceptance: complete each supported type and have a PM read/export a report showing outcome, actions, remaining work and evidence; compare to actual persisted outputs. Uncertainty: presentation/format quality of MCP output and actual browser view unverified; PDF generation exists but REST forces JSON (rest.py:444–447).

## Demo readiness

Strongest: revision changes the recommendation, stale approval refusal and linked document evidence make a concrete audit trail (docs/demo_script.md 1:45–4:05); crash/recovery demonstrates durability if shown honestly. Weakest: creation happens before recording; submittal job appears only after completion, and the report body is not rendered. The five-minute script is planned at 4:55 with no timed take (docs/demo_script.md); visual labels and report content should be rechecked against current code. W1 observed deterministic fixture execution, not live vendor operation (w1-exec/REPORT.md §3). An unfamiliar-job beat needs visible real goal input, required-field handling, and truthful supported-scope outcome. A days-long beat needs timestamps, external wait ownership, restart/resume and real or clearly labeled simulated passage of time; do not imply a long-duration live run from a fixture replay. Deck claims should be reconciled to those limits.

## Browser checks for coordinator (single runtime executor)

1. Select a W1-style PLANNING job with unresolved fields and no tickets. Expect to document exact overview, workflow and decisions copy; compare visible instructions to unresolved fields in MCP state. Check whether user can resolve them.
2. Inspect an external reply wait, then failed/retrying node if fixture exists. Compare UI party, since time, next retry and error with actual wait/event records; record missing fields, not inferred absence of retries.
3. Open submittal approval and award approval. Record whether full message/PO terms, rationale, alternatives, confidence and clickable source are visible before clicking. Attempt supported edit and reject with reason; inspect resulting ticket/node and side effects in isolated data.
4. Open Evidence and each report kind after both demo jobs finish. Check rendered body, finality, warnings, citations and whether export can be forwarded; compare to MCP report and submittal report node.
5. Try to create a plain-English job and cancel an existing isolated job solely from UI; record available controls. Separately demonstrate MCP creation/cancel and verify state, never cancel shared data.
6. Run the scripted revision and stale approval beat, inspect source highlight and new recommendation, then time the complete recording. Verify displayed figures and costs against underlying report; mark simulated or estimated data explicitly.
