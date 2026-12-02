# Wave 1 state capsule (coordinator)

Revision: 82185471 (origin/main). Host: omarchyhost, 4 CPU, 7 GiB RAM.

- Gate: `make verify` → `317 passed, 5 deselected in 400.44s`. Blueprint verifier 8/8, codegen OK, lint OK (w1-exec logs/gate.log).
- Demo A (default): procurement job **WAITING_HUMAN** on the Rev B award; `po_draft` PENDING. The submittal job **SUCCEEDED** after 5 approved follow-ups. `submittal_drafts` has 0 rows.
- Demo B (`--finish`): procurement **SUCCEEDED** with 1 PO **DRAFT** (V-B, $1,318,350) and 0 issued POs. The submittal job is the same as in A.
- 9 outbound sandbox emails per run, 9 distinct idempotency keys. Every HITL is `IRREVERSIBLE_ACTION`.
- Inbound MCP has 9 tools: `create_procurement_job`, `get_job_state`, `submit_external_event`, `resolve_hitl_approval`, `steer_job`, `get_verified_report`, `replay_audit_trace`, `cancel_job`, `list_capabilities`.
- Plain-English probes on a standalone amberd (no router, no connectors):
  - (i) "delivery confirmations for open POs…" was **misclassified** as `procure_package`, because the keyword "purchase" matched `goals.py:44-54`. It got `unresolved_fields:[job_type]`.
  - (ii) The Challenge 1.1 example, verbatim, became `chase_late_submittals` with `unresolved:[package_id, spec_section]`.
  - Both jobs stay **PLANNING with 0 nodes and 0 HITL tickets**, but `tools.schema.json:142` promises a MISSING_DATA ticket.
  - Steering returns `ADD_NOTE` with `applied:false`.
- The planner (`planner/goals.py`) only classifies into existing templates (procure_package, chase_late_submittals, rfq_round) or `generic`. `server.py:73-75` gives `generic` no plan. No DAG synthesis exists.
- Contradiction: PROGRESS says the default run "finished both jobs", but the database shows procurement still waiting.
