# Track 01 implementation fit

## Can it handle unexpected jobs and find its own context?

### Takeaway
The largest Track 01 gap is generality: this is a durable executor of predefined construction workflows, with optional LLM classification/field extraction, rather than an agent that generates a plan for a new job. Context parsing is substantial, but context discovery remains caller-directed.

### Cited Findings
- `templates.py:9` explicitly says the LLM only chooses a template and fills GoalSpec; `compile_template` expands predefined nodes/edges, validates DAG structure, and returns it (`:74-104`). [Compiler](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/templates.py:9)
- The model job-type schema is restricted to existing templates plus `generic`; local classification recognizes submittal chasing or procure/purchase keywords (`goals.py:44-79`). Unknown type causes unresolved `job_type` with no plan (`server.py:73-89`). [Goal parser](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/planner/goals.py:44) [Job creation](/home/manya/amber-computer/apps/amberd/src/amberd/server.py:73)
- Repository has `procure_package`, `chase_late_submittals`, and an older `rfq_round` harness template. Multiple templates demonstrate breadth but not unseen-job planning. [RFQ template](/home/manya/amber-computer/config/templates/rfq_round.yaml:1)
- Procurement waits for caller-supplied artifacts named `procurement_context`, `specification`, and `allowances`. Procurement context must be structured JSON containing award date, ERP item ID, budget code and scope items. [Template](/home/manya/amber-computer/config/templates/procure_package.yaml:17) [Context schema checks](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:215)
- Vault tools are put/get/versions/supersede; no general search interface. Mail has a resumable list_inbound tool, but no use of list_inbound or vault_versions appears in apps or harness runtime. External events are submitted through server API with caller-supplied artifacts/refs. [Vault tool list](/home/manya/amber-computer/servers/mcp_vault/src/mcp_vault/server.py:21) [Mail tool list](/home/manya/amber-computer/servers/mcp_email/src/mcp_email/server.py:22) [Event ingestion](/home/manya/amber-computer/apps/amberd/src/amberd/server.py:106)
- Missing fields are returned as unresolved, but do not generate an active discovery/clarification workflow in job creation. [Job creation](/home/manya/amber-computer/apps/amberd/src/amberd/server.py:71)

### Inferences
- Highest-value change: retain templates as recipes/fallbacks, add a constrained planner over a capability registry, validated typed operations, preconditions, evidence requirements, risk labels and completion predicates. Evaluate on a genuinely unseen third job without source/template changes.
- Add durable context tasks: search mailbox/files/logs, identify authoritative revision, resolve record identities, maintain known/missing/conflicting context, ask specific questions only after search. Demonstration: scattered revised spec + incomplete vendor reply, no preassembled procurement_context JSON.

### Gaps
- No new behavior was executed for this read-only source audit; coordinator covers runtime proof. Absence statements are bounded to inspected runtime and repo searches.

## Can it adapt and orchestrate/check specialists?

### Takeaway
Existing specialist orchestration and deterministic cross-checking are real strengths, but selection is hardcoded and adaptation is dependency invalidation, not structural replanning. Handling semantic disagreements, missing inputs and no feasible answer needs new branches.

### Cited Findings
- Procurement template statically names parser, ERP, schedule and bid-leveler calls; EvaluateQuote hardcodes parser -> quote extractor -> compliance; ForecastQuote calls fixed schedule specialist. [Workflow](/home/manya/amber-computer/config/templates/procure_package.yaml:5) [Quote orchestration](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:239)
- Recommendation integrates bid costs, compliance and schedule: rejects CRITICAL_NON_COMPLIANCE/UNVERIFIABLE, late P80 and over-cap bids, then picks cheapest eligible. [Rules](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:344)
- Evidence is re-located against source units before citation creation. Reports re-check amount support, line sums/adjustments, vendor completeness, forecast availability and citations. Arithmetic deltas are surfaced but explicitly nonblocking. [Citations](/home/manya/amber-computer/servers/specialist_common/src/amber_specialist_common/sources.py:148) [Reports](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/reports.py:112)
- `_ok` checks ERROR only; it returns result for other envelope statuses and does not transform specialist `hitl` into a ticket. [Envelope handling](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:17)
- Transport/schema outages do create a human ticket after breaker opens; this is explicit operational escalation, not semantic expert disagreement resolution. [Outage handling](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:120)
- If no vendor is eligible, approval handler raises INVALID_INPUT rather than generating a clarification/negotiation/alternate-vendor plan. [No feasible award](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:399)
- Steering accepts only one explicitly named ISO need date (or clarification); hold/negotiate contradictions return a question without action. [Steering](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/planner/steering.py:19)
- `vendor_pool` expansion is fixed at compile time; no on-event node insertion in compiler. [Expansion](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/templates.py:85)

### Inferences
- Add plan revision transactions that can insert clarification tasks, alternate specialists/vendors and follow-up waits while preserving completed effects and superseding affected approvals. Demonstration: new vendor after plan creation, all bids fail compliance, then resolve exception through an approved question.
- Introduce a typed conflict record and review action when credible specialists disagree about the same fact. Show incompatible lead-time/spec interpretations, source evidence, resolution rationale and blocked award until resolved. Contract/schema validation alone does not prove semantic correctness.
- Do not prioritize buying every enterprise connector over this: the user-provided track explicitly allows mocks. Honest sandbox actions with visible record updates can demonstrate the required autonomy.

### Gaps
- Expert disagreement is handled indirectly by eligibility rules for different dimensions; I found no general disagreement/arbitration loop. Do not characterize all checking as absent.

## Does it finish the requested job and enforce human boundaries?

### Takeaway
The procurement path finishes at a PO draft and the submittal path finishes after sending follow-ups. They do not yet meet the full natural-language outcomes in the challenge examples. Template-specific approval gates exist, but generated plans would need a universal policy gate before effects.

### Cited Findings
- Procurement final node is po_draft; handler always uses DRAFT and no issue-order operation. ERP connector accepts only draft creation/void. [Final step](/home/manya/amber-computer/config/templates/procure_package.yaml:99) [PO handler](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:416) [ERP boundary](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:77)
- `order_by_date` exists in schema/parser but searching apps/packages/servers/config found no operational consumer. Need-date delivery filtering is implemented, but order deadline is not enforced. [Parser fields](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/planner/goals.py:14) [Delivery filter](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:373)
- Submittal handlers consist of read context, select, approve, send and report. Report lists selected items/emails/manual routes; no reply parse/update-log/schedule-risk reassessment loop. [Handlers and report](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/submittal_nodes.py:138)
- Submittal context date/threshold are supplied as JSON. Messages include schedule context, but the report does not produce per-submittal causal schedule-risk assessment. [Context](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/submittal_nodes.py:23) [Message data](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/submittal_nodes.py:69)
- Procurement RFQs depend on an approval node and awards ask approval. Submittal sends recompute and match the exact approved message digest. [RFQ gate](/home/manya/amber-computer/config/templates/procure_package.yaml:39) [Exact-message binding](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/submittal_nodes.py:119)
- `NodeContext.side_effect` forwards directly to ledger. Ledger validates mode/connector/idempotency but no approval token or risk-policy check. Existing templates provide the gates; arbitrary future plans cannot assume engine-enforced signoff. [Context](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/context.py:111) [Ledger](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/ledger.py:70)
- Generic mcp.call rejects listed effectful tools to require ledgered nodes; useful guard but not a universal approval policy. [Call guard](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/outbound.py:200)
- Wait primitives support event/quorum/timer and timeout, but procurement awaits all vendor nodes without a configured quote timeout/follow-up or escalation branch. [Wait primitive](/home/manya/amber-computer/packages/amber_harness/src/amber_harness/context.py:121) [Quote waits](/home/manya/amber-computer/config/templates/procure_package.yaml:56)

### Inferences
- First finish the literal submittal example: simulate late replies across days; parse promised dates/attachments; propose/approve relevant log changes; commit and show log side effects; recalculate schedule impacts; continue waiting until per-item closure predicate or explicit handoff. This builds end-to-end evidence on existing mechanisms.
- Procurement should clearly distinguish recommended / draft prepared / issued / acknowledged / delivered. Add ordered-by deadline tracking and approved issue-order tool if the intended completion is truly ordered; otherwise narrow the advertised goal to draft preparation.
- Add connector-boundary approval receipts bound to action, arguments digest, revision, approver and expiry. Test direct/generative routes cannot send or issue without receipt; revised arguments invalidate authorization.
- Add durable deadline timers and escalation policies for missing quotes/absent approvers rather than indefinite waiting. A simulated-days demo is enough for competition but must show actual state transitions and action records.

### Gaps
- No fresh execution by this researcher. Coordinator's previous turn ran `pytest -q evals/test_wave2_procurement_e2e.py -k 'not contract'` with both cases passing; this is prior sandbox evidence only, not proof of unseen-job generality or production integrations.
