# Static map — partial research handback

Base verified: 82185471c92ea1f53f9057bdf0f4b59c9d9041bd. Static inspection only; no runtime assertions. This is an incomplete map: input schemas, complete dispatch analysis, docs comparison, and several prior claims still need inspection. Absence of a finding here is not evidence of absence.

## 1. Component map

- `apps/amberd`: `amberd` CLI (`apps/amberd/pyproject.toml:8`); MCP server and REST (`apps/amberd/src/amberd/server.py:51`, `rest.py:579`).
- `apps/mission_control`: frontend for mission control; API implementation is `apps/amberd/src/amberd/rest.py:156`.
- `packages/amber_harness`: durable engine (`packages/amber_harness/src/amber_harness/engine.py:43`), DAG compiler (`templates.py:74`), ledger (`ledger.py:71`), planner (`planner/goals.py:44`).
- `packages/amber_schemas`: contracts, generated models and validators (`packages/amber_schemas/pyproject.toml:4`).
- `packages/amber_connectors_sdk`: connector protocols, sandbox systems, MCP registration (`packages/amber_connectors_sdk/pyproject.toml:4`).
- `servers/specialist_common`: citation, confidence, sources and LLM helpers (`servers/specialist_common/pyproject.toml:4`). Remaining server entries and tools below.
- `config/templates`: three static DAG definitions; `config/servers.yaml`, `policy.yaml`, `pricing.yaml`: server, policy and price configuration.
- `scripts/`: demo, seed, verification and code generation; `evals/`: end-to-end and recovery evaluations; `fixtures/`: scenario and rendered input documents; `sim/`: vendor bot and chaos utilities. Execution not inspected.

## 2. Inbound surface

MCP server `amber-computer`, registered at `apps/amberd/src/amberd/server.py:200`: create_procurement_job (goal_text, client_request_id, optional goal_overrides, dry_run, max_usd); get_job_state (job_id, include); submit_external_event (event_kind, dedupe_key, payload, optional job_id, artifact_refs); resolve_hitl_approval (hitl_id, decision_nonce, decision, resolved_by, option_id, comment, constraint_patch); steer_job (job_id, instruction, confirm, requested_by); get_verified_report (job_id and report arguments); replay_audit_trace (job_id, from_seq, to_seq, as_of_seq, limit); cancel_job (job_id, reason, requested_by); list_capabilities. These fields are from handler accesses, not an exhaustive schema enumeration. Each operation is implemented in `server.py:65-198`. Resource `amber://jobs/{job_id}` at `server.py:218`.

Yes: `create_procurement_job` accepts plain-English goal_text (`server.py:66`), parsed by `packages/amber_harness/src/amber_harness/planner/goals.py:44`. Offline detection recognizes procurement/purchase and late/overdue/chase submittals; otherwise generic. Optional LLM classification can choose a configured template or generic; overrides can select a job type. Templates are rfq_round, procure_package and chase_late_submittals. Generic or unknown type creates a job without a compiled plan, marked unresolved (`server.py:72-90`).

REST, mounted at `/api` (`rest.py:605`): GET `/health`, `/jobs`, `/jobs/{job_id}`, `/jobs/{job_id}/dag`, `/jobs/{job_id}/nodes/{node_id}`, `/jobs/{job_id}/events`, `/jobs/{job_id}/hitl`, `/jobs/{job_id}/ledger`, `/jobs/{job_id}/artifacts`, `/jobs/{job_id}/citations`, `/jobs/{job_id}/telemetry`, `/jobs/{job_id}/stream` (SSE), `/jobs/{job_id}/reports/{report_kind}`, `/artifacts/{artifact_id}/blob`, `/economics`, `/economics/report`; POST `/jobs/{job_id}/steer`, `/jobs/{job_id}/external-events`, `/hitl/{hitl_id}/resolve` (`rest.py:579-602`). Query and body field inventory remains unverified.

## 3. Job types and templates

`config/templates/rfq_round.yaml:6`, `procure_package.yaml:1`, `chase_late_submittals.yaml:5` are static templates. `templates.py:74` compiles a template. Goal planner does classification and extraction, not DAG synthesis: a configured LLM receives a schema restricted to existing templates plus generic, grounded extracted values must appear in the text, and explicit overrides are merged last (`planner/goals.py:29-82`). Offline extraction does not populate those structured fields. Unrecognized type has no template plan (`server.py:73-76`). No exhaustive scan of other hard-coded job types completed.

## 4. Engine

Event append/projection/invalidation transaction described at `packages/amber_harness/src/amber_harness/core.py:5`; scheduler and leases `engine.py:67,230`; exponential retry `engine.py:310-321`; waits and tickets `context.py:121,137`; cancellation and draft compensation `engine.py:120-150`; graph-derived selective invalidation `core.py:522-575`; event dedupe and invalidation transaction `core.py:603-635`.

Ledger path: compute key and request hash, transactionally insert PREPARED and SIDE_EFFECT_PREPARED, return cached committed response or reject terminal failure, reconcile an existing PREPARED by connector lookup, call connector with the same idempotency key, then transactionally write COMMITTED and SIDE_EFFECT_COMMITTED (`ledger.py:29-65,71-111`). A crash after act and before commit requires provider lookup/dedup to reconcile; do not infer exactly-once behavior without provider guarantees. Generic dispatch and central approval enforcement require further tracing.

## 5. Specialists and connectors

- `mcp-bid-leveler`: extract_quote, level_bids, diff_revisions (`servers/mcp_bid_leveler/src/mcp_bid_leveler/server.py:50-65`); includes Claude extractor and deterministic paths; mode selection requires further inspection.
- `mcp-spec-compliance`: extract_requirements, check_compliance (`servers/mcp_spec_compliance/src/mcp_spec_compliance/server.py:68-77`); Claude and deterministic modules present.
- `mcp-doc-parser`: parse_document, parse_xlsx, parse_email, get_block; explicitly no LLM (`servers/mcp_doc_parser/pyproject.toml:4`, `src/mcp_doc_parser/server.py:26-57`).
- `mcp-schedule-risk`: forecast_delivery, critical_path, impact_on_successors (`servers/mcp_schedule_risk/src/mcp_schedule_risk/server.py:67-124`).
- `mcp-vendor-intel`: vendor_history, registry_check, financial_flags (`servers/mcp_vendor_intel/src/mcp_vendor_intel/server.py:23-40`).
- `mcp-erp`: list_vendors, get_budget, create_rfq, record_quote, create_po_draft, void_po, lookup_effect, list_submittals, list_project_parties, update_submittal (`servers/mcp_erp/src/mcp_erp/server.py:30-82`).
- `mcp-email`: send_email, lookup_send, list_inbound (`servers/mcp_email/src/mcp_email/server.py:25-39`).
- `mcp-schedule`: get_task, need_date, get_schedule, propose_update, lookup_proposal (`servers/mcp_schedule/src/mcp_schedule/server.py:24-50`).
- `mcp-vault`: vault_put, vault_get, vault_versions, vault_supersede (`servers/mcp_vault/src/mcp_vault/server.py:24-42`).
- Stores/fixtures are present for ERP, schedule, email and vault; exact persistence and production adapter boundaries remain to be checked.

## 6. Capability table

Static evidence, not end-to-end proof; partial denotes a bounded implementation rather than a measured capability.

| Direction | Status | Evidence and note |
|---|---|---|
| unfamiliar job | partial | `planner/goals.py:44`, `server.py:73`: classifies but no arbitrary DAG synthesis |
| context finding | unverified | `config/templates/procure_package.yaml:22`: context node exists; autonomy unexamined |
| planning/adapting | partial | `templates.py:74`, `core.py:522`: static graph and selective invalidation |
| specialists and disagreement | partial | specialist registrations above; disagreement resolution not traced |
| staying with job | partial | `engine.py:67`, `ledger.py:71`: restart/reconciliation paths; runtime not observed |
| knowing when to ask | partial | `context.py:137`, template approval nodes; coverage not established |
| logging every action and specialist call | unverified | `ledger.py:45`, `mcp_pool.py:137`: completeness and crash windows not checked |
| structured JSON output | partial | `server.py:65`, `amber_schemas/validate.py`: validated envelopes and goals |
| MCP server | implemented | `server.py:51,200`: registration present; runtime unverified |
| citations | partial | `rest.py:292`, doc parser block anchors; completeness unverified |
| confidence | unverified | `servers/specialist_common/src/amber_specialist_common/confidence.py` |
| human handoff | partial | `server.py:154`, `context.py:137`: ticket resolution path |
| never invent | partial | `planner/goals.py:29`: grounding gate for extracted fields; no global guarantee |
| cost/latency per run | partial | `rest.py:492`, `server.py:86`: telemetry paths, live economics unverified |

## 7. Prior claims: first-read pointers

(a) `planner/goals.py:44`, `server.py:72`: constrained classification and static compilation.
(b) `config/templates/procure_package.yaml:100-104`: final configured node is PO draft.
(c) `planner/goals.py:16,26`: date field is extracted; enforcement not yet traced.
(d) `config/templates/chase_late_submittals.yaml:36-48`: followups followed by report; no reply processing node in this template.
(e) `config/templates/procure_package.yaml:6-22`: explicit calls and context node; discovery implementation unexamined.
(f) `core.py:522`: invalidates graph descendants; structural replanning not established.
(g) `context.py:111`, `ledger.py:71`: ledger entry point has no visible approval argument; trace callers and policy before concluding.
(h) `servers/mcp_bid_leveler/tests/test_scope_and_disagreement.py`: disagreement tests exist; propagation not examined.
(i) `engine.py:67`, `ledger.py:29`, `core.py:603`: restart, ledger, event dedupe paths.
(j) `mcp_pool.py:137`: call path; span persistence timing not yet traced.
(k) `evals/report_economics.py`, `rest.py:492`: reporting exists; no live run assessed.
(l) `apps/amberd/src/amberd/auth.py:11`, connector store modules: inspect auth and adapter boundaries before verdict.

## 8. Docs versus code

Not systematically audited. No exhaustive contradiction claim is made.

## 9. Blind spots

Judge-path usability and input requirements, deployment configuration, credential handling, connector failure behavior, and exact semantics of generic jobs require independent inspection. Runtime behavior belongs to the separate execution worker. Inputs, permissions, and confidence/citation quality need real-document evaluation.
