# Durability safety and completion evidence

## Does Amber stay with jobs and avoid duplicate effects?

### Takeaway
The implementation has substantial working durability, tested through real subprocess crashes and standalone HTTP MCP services. These are controlled sandbox construction scenarios, not proof of weeks in production or generalization to unfamiliar jobs.

### Cited Findings
- Audit baseline: repository HEAD `82185471c92ea1f53f9057bdf0f4b59c9d9041bd`. Executed `.venv/bin/python -m pytest -q evals/test_t01_kill9_resume.py evals/test_job2_late_submittals_e2e.py evals/test_t12_outage_recovery.py` once on 2026-12-02. Actual output: `6 passed in 53.60s`. Duration is test execution wall time, not an agent latency benchmark. Inputs are fixed four-vendor RFQ plans, seeded 40-row ERP submittal log and rendered Project Alpha quotes. Limiters: sandbox mail/ERP, seeded fixtures, deterministic/replayed extraction, explicit injected crashes/outages. — [Crash eval](/home/manya/amber-computer/evals/test_t01_kill9_resume.py:1), [submittal eval](/home/manya/amber-computer/evals/test_job2_late_submittals_e2e.py:81), [outage eval](/home/manya/amber-computer/evals/test_t12_outage_recovery.py:38)
- Two RFQ crash cases kill the actual worker after PREPARED and after provider send; restart reconciles, each vendor gets exactly one email, a third invocation changes nothing, completed pre-crash nodes do not rerun, event-fold state equals database projections. — [Assertions](/home/manya/amber-computer/evals/test_t01_kill9_resume.py:73)
- Full submittal HTTP service test kills amberd after a send before ledger commit; restart finishes with five unique messages and five committed ledger entries, including reconcile, and another cold restart sends nothing. — [Assertions](/home/manya/amber-computer/evals/test_job2_late_submittals_e2e.py:166)
- Outage test kills bid-leveler, observes waiting human blocker and no PO, restores same endpoint, explicitly approves retry and award, and observes completion without duplicate RFQs. This is assisted recovery for sustained specialist failure, not fully autonomous service restoration. — [Outage assertions](/home/manya/amber-computer/evals/test_t12_outage_recovery.py:38)
- The engine reclaims RUNNING nodes and checks event-fold/projection consistency on start. Ledger prepares durably before dispatch, reconciles lookup on an uncertain prior attempt, and refuses permanently failed keys. — [Restart](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/engine.py:67), [Ledger](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/ledger.py:70)
- Persisted timer waits and scheduled retries exist. An existing simulated-clock test advances nine then two days and checks wakeup; I inspected but did not rerun that specific unit test. — [Timer engine](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/core.py:385), [Simulated clock test](/home/manya/amber-computer/tests/engine/test_engine.py:209)

### Inferences
- Strong fit to Track 01 persistence/restart/nonduplication requirements within configured templates and provider idempotency contracts.
- Do not promise universal exactly-once effects: correctness depends on connector lookup/deduplication, stable keys, and external provider behavior. Existing tests cover selected crash windows.
- Runtime lease expiry is written at claim time but scheduler only expires waits/retries, so a hung handler is not reclaimed solely because its lease timestamp passed. Source-based limit, not an executed hang reproduction. — [Scheduler](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/engine.py:230)

### Gaps
- No evidence from this run for real inboxes, real ERP, actual multi-week unattended deployment, arbitrary provider failures, backup/restore or multi-host takeover.
- Best next demo: a simulated multi-day sequence containing missing context, approver absence, quote expiry, late reply, an outage and a hard restart, with assertions on final real sandbox records and no duplicate effects.

## Does it meet the human approval and action logging rules?

### Takeaway
Existing workflows explicitly gate outgoing messages and award drafts, and maintain a rich event/action history. The safety invariant is largely encoded in workflows/handlers, rather than centrally enforced for any new plan, and specialist-call logging has a crash-window limitation.

### Cited Findings
- RFQs are downstream of human approval in procurement template. Follow-up approval shows exact messages and SendFollowups recomputes a digest, refusing changed content; the executed service test observed no mail before approval. — [RFQ approval](/home/manya/amber-computer/config/templates/procure_package.yaml:39), [Follow-up approval and digest](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/submittal_nodes.py:84), [Service assertion](/home/manya/amber-computer/evals/test_job2_late_submittals_e2e.py:99)
- Award approval displays supplier and amount; downstream PO creation is DRAFT only. Superseded approval nonces are rejected. — [Award handler](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:394), [Nonce validation](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/core.py:429)
- Generic side_effect delegates directly to ledger, whose function validates mode/connector and durable key but does not check a human approval. Generic mcp.call blocks known write tools from bypassing ledger. — [Context primitive](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/context.py:111), [Ledger primitive](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/ledger.py:70), [Write-tool guard](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:192)
- Side effects write PREPARED and COMMITTED events, and specialist calls get MCP_CALL spans. Span rows are inserted in the context manager's finally block, after dispatch/return or exception. — [Effect audit](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/ledger.py:33), [Specialist dispatch](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:141), [Span persistence](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/telemetry.py:84)

### Inferences
- To safely generalize planning, enforce action risk/approval centrally at dispatch and bind approvals to recipient/content/amount/artifact revisions. Existing submittal digest pattern is a reusable starting point.
- An abrupt process death while a specialist call is active can prevent its final span from being inserted; do not equate completed-call telemetry with a crash-proof log of every specialist dispatch. This is a code-derived inference, not an executed reproduction. Add durable CALL_STARTED before network dispatch and CALL_FINISHED/UNKNOWN afterward.
- Requiring approval for a reversible PO draft is conservative; inability to issue real orders does not by itself violate the safety rule. Completion claim must accurately say draft.

### Gaps
- This audit did not inject an unapproved arbitrary handler or kill precisely during an MCP call; central policy and logging recommendations derive from code inspection.
- Verified approver identity and granular authorization are production gaps, separate from challenge requirement to ask a human.

## Does the overdue submittal job reach the requested outcome?

### Takeaway
It completes the first chase round, not the full pasted example: replies are not interpreted, logs are not updated as replies arrive, and per-submittal schedule exposure is not computed.

### Cited Findings
- Executed service eval seeds 40 rows, selects nine overdue items under a seven-day cutoff, groups into five parties, sends five approved messages, rejects exact-seven-day boundary items, uses ERP addresses, and checks six messages only after creating a distinct stricter-threshold job. It explicitly asserts the submittal log is unchanged. — [Selection/send assertions](/home/manya/amber-computer/evals/test_job2_late_submittals_e2e.py:111), [No log updates](/home/manya/amber-computer/evals/test_job2_late_submittals_e2e.py:143)
- The template ends with `chase -> report`; registered submittal handlers are context/select/approval/chase/report only. Its report contains dates/counts/parties/email counts/IDs, not schedule-risk analysis. — [Template](/home/manya/amber-computer/config/templates/chase_late_submittals.yaml:1), [Report and handlers](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/submittal_nodes.py:138)
- The email includes the package schedule need date. That is useful context, but it is not a dependency-aware forecast of which particular late submittal threatens which milestone. — [Executed assertion](/home/manya/amber-computer/evals/test_job2_late_submittals_e2e.py:138)

### Inferences
- The highest-value focused completion work is correlated reply ingestion -> cited status/commitment extraction -> approved log update -> dependency-specific schedule-risk refresh -> follow-up/escalation until resolved, then final report. Keep job open until an explicit user outcome predicate is satisfied, not merely until the emails are sent.
- Acceptance demo: vendor A replies with promised date, architect approves another item, contradictory reply triggers human question, duplicate reply/restart cause no double update, final ERP log and risk report reflect changes.
- Production integrations are useful but not mandatory for this track, which explicitly permits mock specialists; honest sandbox labels plus a complete adaptive end-to-end path are more important than accumulating connector brands.

### Gaps
- No source evidence found for reply-driven submittal log commits, recurring chase escalation policy, or per-item dependency schedule risk in this workflow.
