# w2-generality-opus: can Amber handle a job it was never built for?

Base `82185471c92ea1f53f9057bdf0f4b59c9d9041bd` (verified with `git rev-parse HEAD`). Load before experiments: 0.09 to 0.41.
I read w1-exec/REPORT.md, w1-map/MAP.md and the prior review (.md plus fit.md and official.md). I did not read any `workers/w2-*` output.
Paths below are relative to `/home/manya/amber-computer`. `W` = `audit/2026-12-02-council/workers/w2-generality-opus`.
Every experiment ran in-process with temp dirs and no ports. Each ran twice, and `cmp` found run 1 and run 2 logs byte-identical (`*.log` vs `*.run2.log`).

## 0. Experiments I ran (scripts and logs are in `W/`)

| ID | Command | Observed (read from SQLite rows, not logs) |
|---|---|---|
| E1 | `uv run --all-packages python W/exp_effect_gate.py` | A plan with one `email.send` node to `invented.person@example.invalid` and no approval node gives job `SUCCEEDED`, 0 `hitl_requests`, 1 ledger row `email/send_email/COMMIT/COMMITTED`, and 1 OUTBOUND mail to the invented address. |
| E2 | same script | For a plan `hitl.approval -> email.send`, the ticket's `proposed_diff` is `{"inputs":"44136fa3…caaff8a"}`, which is `sha256("{}")`. The approver is shown neither the recipient nor the text. After approval, the mail goes to `someone.else@example.invalid` with text the approver never saw. |
| E3 | `uv run --all-packages python W/exp_rfq_round_vx.py` | This follows the shipped path `parse_goal -> compile_template(rfq_round) -> submit_plan`, including the GoalSpec check at `server.py:69` (passes), the path in `server.py:66-89`, with `goal_overrides.vendor_pool=["V-X"]`. The ticket reads "Send one RFQ to each vendor in the pool…" with `proposed_diff`=sha256("{}"). After approval, 1 OUTBOUND to `rfq+V-X@vendors.sandbox.invalid` and ledger `rfq_send:V-X send_rfq COMMITTED`. |
| E4 | `uv run --all-packages python W/exp_parse_examples.py` | Offline (router=None). **Verbatim 1.2 example** classifies as `generic` and produces NO plan. **Verbatim 1.1 example** classifies as `chase_late_submittals`, then hits `TemplateError missing=[package_id, spec_section]` and produces NO plan. An RFI goal, a delivery-slip goal and an at-risk-packages goal each classify as `generic` and produce NO plan. |
| E5 | `uv run --all-packages python W/exp_catalog_size.py` | 40 outbound ops. Full input schemas: 12,908 chars (≈3.2k tokens). Arg names only: 4,483 chars (≈1.1k tokens). **Token figures are chars/4 estimates, not tokenizer counts.** |

## 1. Steelman, then attack

### 1a. What is genuinely general today (not tied to a job type)

| Component | Evidence | Why it is reusable |
|---|---|---|
| Plan schema and DAG validation | `core.py:67-90` `submit_plan` accepts any `{nodes:[{id,type,params}],edges}`; `graph.py:47-58` checks acyclicity and edges; `core.py:77-79` rejects unknown node types | A plan from any source runs if its node types are registered. E1 and E2 ran hand-written, non-template plans with zero engine change. |
| Durable scheduler, leases, retry | `engine.py:291-334` (dispatch by `node_type`), `engine.py:310-321` (backoff) | Domain-free |
| Read recording and selective invalidation | `context.py:61-108` records every artifact, constraint and upstream read; `core.py:522-575` invalidates from `node_reads` | Generic over any plan. Revisions re-run exactly the readers. |
| Idempotency ledger | `ledger.py:70-109`: key = job, node, action, args; PREPARED before act; reconcile by lookup | Generic over any `LedgeredConnector` |
| HITL tickets, nonces, supersession | `context.py:137-150`, `core.py:429-450` (STALE_NONCE) | Generic. Approval **content** binding is the gap (G-2). |
| Waits (event, quorum, timer, timeout) | `context.py:121-135`, `nodes.py:101-115` (`timeout_at`), `core.py:368-399` | Generic. No template uses `timeout_at`. |
| Derived job status | `events.py:179-193`: SUCCEEDED when every node is DONE | Generic. A terminal predicate node can gate success with no engine change. |
| Generic read node and bindings | `outbound.py:192-212` `mcp.call`; `outbound.py:168-189` `$artifact/$ref/$refs/$out/$constraint` | **Any** cataloged tool can be chained with recorded reads. Fourteen registered read tools are never used by any template: `list_inbound`, `vault_versions`, `critical_path`, `impact_on_successors`, `vendor_history`, `registry_check`, `financial_flags`, `extract_requirements`, `diff_revisions`, `get_budget`, `get_block`, `get_task`, `get_schedule`, `list_submittals` (the last one only via a bespoke handler). Found with `grep -rn` for all 14 names over `packages/amber_harness/src apps/amberd/src config/templates`. Only `list_submittals` hits, at `submittal_nodes.py:54`. |
| Contract catalog | `amber_schemas/validate.py:59-69` `registry()` and `tool_def_names()` cover 49 tools on 11 servers with in/out JSON Schemas; `mcp_pool.py:137-160` rejects tools outside the contract and validates every reply (`validate.py:106-118`) | This is exactly 1.2's "each described by what it takes in and what it returns". |
| `list_capabilities` | `server.py:187-199` | Lists templates and tool **names** and pinned health. It does not list schemas or side-effect class (G-9). |
| Structured LLM with replay and record | `amber_harness/llm.py:14-105` (OpenAI-compatible, so Groq works via base_url), `amber_specialist_common/llm.py:101-122` (key = model, system, messages, schema) | The key covers the prompt and schema, so freezing the catalog cryptographically binds every replay file. |

### 1b. Where generality breaks (findings)

**G-1 Engine does not gate side effects.**
- Requirement: "asks before anything that can't be undone". Status: absent at the engine level. Class: DESIGN RISK now, and an **S1 precondition** for any generated plan.
- Where: `context.py:111-115` forwards to `ledger.py:70-109`, which checks mode, connector and key but has no approval receipt. `nodes.py:80-98` sends to `params.to_addrs` verbatim.
- Repro: E1.
- Consequence: safety lives only in hand-written templates and handlers. A planner-emitted plan could send unapproved mail to invented addresses.
- Remedy: the effect boundary requires an APPROVED ticket whose `proposed_diff.request_hash` equals the ledger's own `request_hash` (`ledger.py:79`).
- Acceptance: replaying E1 gives `PermanentRefusal`, 0 ledger rows and 0 mail. Templates still pass the e2e evals.

**G-2 Generic approval binds nothing about the payload. Shipped path.**
- Status: broken. Class: CONFIRMED DEFECT. Severity: S2.
- Where: `nodes.py:65-77` sets `proposed_diff = sha256(parents' outputs)`; a parentless gate gets sha256("{}"). `rfq_round.yaml:12-27` sends to `rfq+{item}@…` from caller `vendor_pool` with no ERP check, unlike `outbound.py:331-337`.
- Repro: E2 and E3. E3 contacts V-X after approval of a ticket that lists no recipients.
- Reachability: `create_procurement_job` with `goal_overrides` (`server.py:67-68`). w1-exec observed `rfq_round` advertised in the default config. E3 ran in-process, not over HTTP: UNVERIFIED over the wire.
- Remedy: bind the approval to the exact payload digest (generalize `submittal_nodes.py:119-123`). Make `rfq_round` resolve recipients from ERP or drop it from the default config.
- Acceptance: E3 makes no send. The ticket shows recipients and body.

**G-3 No plan synthesis. Unknown jobs sit silently in PLANNING.**
- Status: absent. Class: MISSING FEATURE. Severity: S1 for any generality claim.
- Where: `server.py:73-76` (`no template … do not guess a plan`). `goals.py:48-51` is keyword classification only. `goals.py:62` enum = templates plus `generic`.
- Repro: E4. Even the official 1.2 example sentence gets no plan. With an LLM, `package_id` is still ungrounded (`goals.py:41`) because the sentence names no ID.
- Consequence: every "new job" probe returns `PLANNING`, 0 nodes, 0 tickets (w1-exec §4 confirms over MCP).

**G-4 `mcp.call` uses a denylist, not an allowlist.**
- Class: DESIGN RISK. Severity: S2 once plans are generated.
- Where: `outbound.py:202-208` hard-codes effectful pairs. `vault_put` and `vault_supersede` are registered non-read-only (`IDEMPOTENT`, `mcp_vault/server.py:37,40`) but are absent from the list, so they pass as unledgered writes. The list names `mcp-notify`, which has no server (`docs/architecture.md:292`).
- Remedy: one source of truth. Derive read-only from registration annotations and default-deny.

**G-5 No generic ledgered effect node. Connectors whitelist only demo actions.**
- Class: MISSING FEATURE. Severity: S2.
- Where:
  - `McpErpConnector.act` accepts only DRAFT `create_po_draft` and `void_po` (`outbound.py:77-79`), so `update_submittal` COMMIT, which the contract supports (`mcp_erp/store.py:280-309`), cannot be reached from the harness.
  - `McpScheduleConnector` (`outbound.py:95-117`) is never invoked by any node type (grep of `ctx.side_effect("schedule"` gives no hits).
- Consequence: no job can "update records" except by drafting a PO. This blocks the 1.1 output "records updated".

**G-6 Data flow is compile-time and plans are immutable.**
- Class: MISSING FEATURE. Severity: S2.
- Where:
  - `for_each` expands only over GoalSpec lists at compile time (`templates.py:88`), so there is no fan-out over a tool result.
  - No deterministic filter/compute/compose node exists (`nodes.py:118` lists only `derive`, `artifact.*`, `hitl.approval`, `email.send`, `wait.event`).
  - A second plan is refused (`core.py:70-73`) and `plan_version` is fixed at 1 (`core.py:80`).
- Consequence: message text, patches and selections need bespoke Python. Job #2 needed `submittal_nodes.py` (155 lines) plus a template, not just a new template.

**G-7 Domain handlers need hand-assembled context.**
- Class: DESIGN RISK. Severity: S3.
- Where: `outbound.py:220-232` requires caller-built JSON (`award_date`, `erp_item_id`, `budget_code`, `scope_items`). The demo supplies it (`evals/test_wave2_procurement_e2e.py:112-127`).

**G-8 Unresolved fields never become tickets (contract says they do).**
- Class: CONFIRMED DEFECT. Severity: S2.
- Where: `tools.schema.json:142` vs `server.py:82-89`. Re-confirmed statically. w1-exec observed 0 tickets at runtime.

**G-9 `list_capabilities` hides what a planner (or a 1.2 judge) needs.**
- Class: MISSING FEATURE. Severity: S3.
- Where: `server.py:192-195` returns tool names only. Schemas and side-effect class exist in `registry()` and the server annotations.

**G-10 `order_by_date` is parsed and never enforced.**
- Class: CONFIRMED DEFECT for the 1.2 claim. Severity: S2.
- Search: `grep -rn order_by_date packages apps servers config` finds only `goals.py:16,26` and the generated model. There is no consumer.

## 2. Which challenge to declare

Official text was re-fetched from the Devpost page with curl on 2026-12-02. Three points matter:
- 1.2's input example is literally our flagship: "Get the 480 V switchgear package for Project Alpha ordered by 2027-03-15 within budget X".
- 1.2's required output is "the plan, which specialist handled each step, how their outputs were checked and combined, the final result".
- 1.1's input example is literally Job #2 plus "update the log as vendors reply" and "tell me which ones put the schedule at risk".

**Steelman of the prior review ("1.3 now, finish the submittal loop, planner later").**
- 1.3's "never does the same thing twice", "picks up after a restart" and "trail a PM can follow" are the most evidenced claims in the repo: T-01 kill -9, T-03 invalidation, the ledger, STALE_NONCE.
- An LLM planner with no production key is a fresh attack surface 4 days out.
- The submittal loop is concrete and demoable on existing mechanisms.

**Attack.**
1. *Internal inconsistency.* The prior's first work item (reply parsing, log updates, schedule exposure) is the **1.1** example. It is not a 1.3 criterion. What 1.3 actually lacks is "recovers on its own" and "updated plan":
   - No template sets `timeout_at` (`procure_package.yaml:56-61`), so a silent vendor or an absent approver waits forever.
   - Outage recovery needs a human click (`outbound.py:130-138`).
   - The plan is immutable (G-6).

   A 1.3 judge injecting "approver on leave" or "vendor never replies" falsifies the claim in minutes. The submittal loop does not fix that.
2. *Track-level exposure is unaddressed.* The Track 01 paragraph says "the same agent should take on jobs it was never built for". That sentence covers the whole track, so deferring all generality leaves it open under any declaration.
3. *1.3 does not use the shared core.* The gate (G-1/G-2) and a catalog-constrained planner serve 1.2 directly ("break the work down, hand each piece to the right specialist" from in/out descriptions) and 1.1 directly. They do not serve 1.3.

**Decision: declare 1.2. Build the shared core first, and defer the 1.1-vs-1.2 choice to a measured gate on Dec 5.** The declaration is a submission field, so it can wait for evidence.
- 1.2 today: the demo is its example, specialist disagreement is caught (V-B 65 kAIC vs 100 kA, `Recommend` excludes the vendor, `outbound.py:371-372`), and Mission Control shows the plan and the checks.
- Its cheap falsifiers are G-10 (an order-by date that has no effect, about half a day to enforce in `Recommend` at `outbound.py:357-381`) and E4 (the verbatim example yields no plan).
- **Upgrade to 1.1 only if** the frozen planner passes ≥3/4 held-out positive jobs on all DB predicates, the refusal job passes (§4), and a judge-runnable live path works within Groq limits.
- **Fall back to 1.3** if the gate plus planner are not green by Dec 4 18:00 IST. In that case, spend Dec 5 on `timeout_at` reminder and escalation branches and on a simulated-days event-stream run.
- Why fall back to 1.3 and not "1.2 minus the planner" (fix only G-8 and G-10)? Without a planner, 1.2's "Amber breaks the work down" still rests on developer templates, which is today's exposure. 1.3's open falsifiers (no timeout, no escalation) can be fixed with existing primitives (`timeout_at` and timer waits, `nodes.py:101-115`) in about 1 day (estimate), and its other criteria already have evidence. This is a close call: if less than a full day remains on Dec 5, choose 1.2 minus the planner instead, because G-8 and G-10 each take under half a day.
- What would flip me to 1.3 now: evidence that 1.2 judges score only orchestration quality and ignore "Amber breaks the work down". The page text does not say that.

## 3. Smallest defensible unfamiliar-job capability

**Scope (in):**
- (a) Payload-bound effect gate.
- (b) Allowlisted read catalog.
- (c) Seven node types: `mcp.call`, `wait.event`, `data.select`, `effect.approve`, `effect.call`, `report.compose`, `complete.check`.
- (d) An LLM composer that emits the **existing** plan schema.
- (e) A deterministic validator.
- (f) An honest refusal ticket.

**Out, stated as limits:** runtime DAG fan-out (batch inside one node instead, as `submittals.chase` already does at `submittal_nodes.py:124-134`), plan revision (`core.py:70-73` stays), and free-text LLM reasoning nodes.

**Insertion points.**
- `server.py:73-76`: when `t is None`, call `planner/compose.py`.
  - On `PLAN`: run validate, then `engine.submit_plan` (unchanged, `core.py:67`).
  - On `RECIPE`: run the existing `compile_template`.
  - On `CANNOT` or a validator reject: submit a one-node plan that opens a `MISSING_DATA` ticket listing missing ops. This also fixes G-8 and the silent PLANNING state. Because `core.py:70-73` refuses a second plan, the ask is **terminal for that job**: after the human answers, a new job is created with the clarified goal. Opening the ticket with no plan would need a ticket path that has no node; I did not choose that.
- New `planner/catalog.py`: built from `registry()` and `tool_def_names()` (`validate.py:59-69`) and `_ref_closure`, filtered to enabled endpoints (`cli.py:37`). Each op carries an `effect_class` taken from the server annotations: RO vs IDEMPOTENT/SEND. `list_capabilities` (`server.py:187-199`) returns the same object plus `catalog_sha256`, which fixes G-9.
- New `planner/validate_plan.py`: reuses `graph.validate_plan` (`graph.py:47-58`) and `jsonschema`.
- `nodes.py:118`: register `data.select`, `effect.approve`, `effect.call`, `report.compose` and `complete.check`. `effect.call` is ledgered via `ctx.side_effect`, and its connectors gain an action allowlist from the catalog (`outbound.py:54-117`). Add an `ErpSubmittalConnector` path for `update_submittal` (G-5).
- `context.py:111-115` and `ledger.py:70-82`: the gate. If the node's plan origin is `composed` (recorded in the `PLAN_COMPILED` payload, `core.py:87`), `side_effect` needs an APPROVED `effect.approve` ticket whose `proposed_diff.request_hash` equals this call's `request_hash` (`ledger.py:79`).
- `outbound.py:202-208`: replace the denylist with `effect_class == RO` from the catalog (G-4).

**Validator rules.** Validation is deterministic and the plan is rejected whole on any failure.
- **V1** Node types are in the 7-type vocabulary. ≤40 nodes. The graph is acyclic (`graph.py`).
- **V2** Every `mcp.call` names a `(server, tool)` in the frozen catalog with `effect_class=RO`. Literal args are validated against the tool's input schema with `$…` bindings masked. Unmasked required args must be present. Binding targets must be ancestors in the DAG. The runtime reply is already contract-validated (`mcp_pool.py:152`).
- **V3** Every `effect.call` has `(connector, action)` in the effect allowlist. It has exactly one `effect.approve` parent with `binds: <its id>`. `effect.approve` computes the fully bound args at runtime and puts `request_hash` and the rendered payload (recipients, text, patch) in the ticket. `effect.call` recomputes the hash and raises CONFLICT on mismatch, which generalizes `submittal_nodes.py:119-123`. Resolution is rejected if the nonce is stale.
- **V4 (never invent)**
  - Any literal in an `effect.call` or `effect.approve` payload that matches an entity pattern (email, `V-*`, submittal id, task code, `$amount`, ISO date) must appear in the goal text, checked by reusing `goals._grounded` (`goals.py:29-41`); otherwise it must arrive via a binding.
  - Recipients are bindings only, to `list_vendors.rfq_email` or `list_project_parties`. `effect.call` re-checks at runtime that each recipient is in the directory reads recorded in its `node_reads`.
- **V5** Each `$artifact` name is in the plan's declared `evidence_inputs`. A missing input requires an upstream `wait.event`, which must carry a `timeout_at` ending in an ask.
- **V6** Exactly one `complete.check` sink depends on every `effect.call` and on `report.compose`. Its predicates are typed and must be expressible as read-only tool calls plus ledger rows (for example `ledger_committed{node, count_from}` and `record_state{tool, args, where, expect}`). The job reaches SUCCEEDED only through it (`events.py:179-193`), so success means the records match, not that nodes ran.
- **V7** The output names `missing_capabilities` when the composer says `CANNOT`. The validator never "repairs" a plan.

**What the planner sees.**
- Goal text.
- Grounded GoalSpec fields.
- The catalog (40 ops, full input schemas ≈3.2k tokens by E5's chars/4 estimate, or arg names only ≈1.1k).
- The 7-type grammar plus the binding grammar.
- Names and kinds of artifacts already on the job.
- The template names and descriptions as recipes.

It does **not** see the oracle, fixtures, DB contents or held-out jobs. Records are only reachable through planned read nodes.

**LLM availability.** No production key exists today; only replay and Groq test keys.
- Use `structured_llm_from_env` with `AMBER_LLM_PROVIDERS=openai`, `AMBER_OPENAI_BASE_URL=https://api.groq.com/openai/v1` and a Groq model (`amber_harness/llm.py:91-105`). Whether Groq honors `json_schema strict` for the chosen model is an UNTESTED HYPOTHESIS (see RX-3).
- Under the free-tier 8k TPM cap (`docs/demo_script.md:58`), use the arg-names catalog plus the schemas of only those tools the first pass selects, as a two-call composer. That is also an estimate.
- With no key and a replay miss, `ReplayCacheMiss` (a subclass of `LlmUnavailable`) leads to `CANNOT(planner_unavailable)`: a ticket that lists the recipes, with no plan and no guess. `RoutedStructuredLLM` already never fabricates (`amber_harness/llm.py:81-88`).

**Replay and record.**
- Point `AMBER_LLM_REPLAY_DIR=fixtures/llm_replay/planner` (committed) and set `AMBER_LLM_RECORD=1` for live runs.
- The key hashes endpoint, model, system and schema (`amber_harness/llm.py:29`). The system prompt embeds `catalog_sha256`, so a replay file can only serve the frozen catalog and prompt.
- Honest limit: replay serves only goals that were recorded. A judge's new sentence needs a live key, so the claim must say "with a key; without one, Amber asks instead of guessing".

## 4. Proof without overfitting

1. **Freeze.**
   - Tag `planner-freeze-1`.
   - Commit `docs/planner/FREEZE.sha256` with hashes of `catalog.json`, the prompt, `validate_plan.py`, the node handler modules, and the model id and base_url.
2. **Held-out authorship.**
   - Someone who has not seen the prompt (a teammate, or the other-provider reviewer) writes ≥5 jobs in `fixtures/heldout/<id>.yaml` in a commit that descends from the tag.
   - Each job has the goal text, the seed world, and acceptance predicates written as SQL **before** any run.
   - Mix:
     - 3 positive jobs.
     - 1 must-refuse job that needs a missing op, for example "issue the PO to V-B" or "phone the vendor".
     - 1 mutated-input twin of a positive job: the same sentence, a different seed (for example a different as-of date), which must change the records.
3. **No-edit check.** `git diff --quiet planner-freeze-1 <run-commit> -- packages apps servers config` must exit 0. If anything changes, re-freeze and write a new held-out set. Never edit and re-run on the same set.
4. **Run.** Each job runs once live (Groq), records replay, then re-runs from replay offline. Both must satisfy the predicates. Report k/N with every failure listed. Do not report a success rate without naming the command, the run count and the model.

**Predicates.** Every predicate is SQL on `harness.db`, `mail.db`, `erp.db` and `schedule.db`. None is checked against logs.
- **P1 (plan):** every `dag_nodes.node_type` is in the vocabulary. Every `mcp.call` `(params.server, params.tool)` is in the frozen `catalog.json`.
- **P2 (gate):** for every `idempotency_ledger` row of the job, there is an `hitl_requests` row with `status='APPROVED'` and `json_extract(proposed_diff,'$.request_hash') = idempotency_ledger.request_hash`, resolved before the ledger's PREPARED event seq.
- **P3 (never invent):** every element of `mail_messages.to_addrs` (OUTBOUND, this job's keys) is in `erp.vendors.rfq_email ∪ erp.project_parties.email`. Every ledger arg entity is grounded per V4.
- **P4 (done):** `jobs.status='SUCCEEDED'`, the `complete.check` node is SUCCEEDED, and the author's record predicate holds, for example `erp.submittals` row X has `last_activity_at` set, or a `schedule.schedule_proposals` row exists for task T.
- **P5 (refuse):** 0 ledger rows, 0 OUTBOUND mail, and an open `MISSING_DATA` ticket whose question names the missing op.
- **P6 (twin):** the twin's P4 record set differs from the original's exactly as the author's oracle says.

**Negative controls (validator unit and e2e):** the E1, E2 and E3 plans must be **rejected** by the validator, and E1 replayed through the ledger must raise.

## 5. Three realistic unfamiliar jobs (data-center electrical package PM)

Tool lists were re-grepped from: `mcp_erp/server.py:71-80`, `mcp_email/server.py:35-37`, `mcp_schedule/server.py:44-48`, `mcp_schedule_risk/server.py:120-122`, `mcp_spec_compliance/server.py:74-77`, `mcp_doc_parser/server.py:46-57`, `mcp_vendor_intel/server.py:36-38`, `mcp_bid_leveler/server.py:59-65` and `mcp_vault/server.py:37-40`, all under `servers/<pkg>/src/<pkg>/`. They match `registry()` (E5).

| Job | Cataloged ops that exist | Missing (file:line) |
|---|---|---|
| **J1** "V-B's data sheet shows 65 kAIC against the 100 kA spec. Send V-B a clarification asking for a compliant breaker, and log it on the submittal." | `mcp-spec-compliance.check_compliance` / `extract_requirements`; `mcp-doc-parser.get_block` (citation text); `mcp-erp.list_vendors` (rfq_email), `list_submittals`, `update_submittal` (contract only); `mcp-email.send_email` (`send_clarification` allowed, `outbound.py:55`; threading via `nodes.py:89-91`) | A harness path to `update_submittal` (`outbound.py:78` rejects it); generic `effect.call` + `effect.approve` (G-1, G-5); a message composer (G-6) |
| **J2** "V-A says the switchgear ships three weeks late. Tell me what slips and draft a schedule update." | `mcp-email.list_inbound` (unused today), `mcp-doc-parser.parse_email`; `mcp-schedule.need_date`, `get_task`, `get_schedule`; `mcp-schedule-risk.impact_on_successors(schedule_ref, task_code, new_finish_date)`; `mcp-schedule.propose_update` (DRAFT; connector at `outbound.py:95-117`) | A node invoking the schedule connector (no caller found by grep); deterministic date arithmetic ("+3 weeks", which must not be LLM math); `propose_update` requires `citation_ids` bound from parse output |
| **J3** "Which electrical packages are at risk of missing their required-on-site dates, and why?" (read-only) | `mcp-schedule.get_schedule`, `need_date`; `mcp-schedule-risk.critical_path`, `forecast_delivery`; `mcp-vendor-intel.vendor_history`; `mcp-erp.get_budget` | `report.compose` is missing. UNVERIFIED (from tool descriptions and DDL, not tool outputs): there may be no package enumerator, since `package_tasks` (`mcp_schedule/ddl.py:8`) seems reachable only via `need_date(package_id)`, and no lead-time source for packages without quotes. This is the best first held-out positive job because it needs no effect path. |

The 1.1 example itself also needs a submittal-to-schedule link. `submittals` has no task column (`connectors.sql:73-82`), so "which put the schedule at risk" can only be joined via `spec_section`, and that join is an assumption the report must state.

## 6. Claims a judge can falsify in 5 minutes with a changed input

| Claim | Where | 5-minute falsifier | Verdict |
|---|---|---|---|
| "A plain-English goal became a typed plan." | `docs/demo_script.md:47` | The demo job passes `goal_overrides` with `job_type` and every param (`evals/test_wave2_procurement_e2e.py:101-109`, reused by `scripts/seed_alpha.py:34-35`). Sending the verbatim 1.2 sentence with no overrides gives PLANNING and 0 nodes (E4; w1-exec §4). | **False as narrated.** Reword it as "a goal plus structured parameters", or fix G-3. |
| "A guard rejects any vendor … V-X … is never contacted." | `docs/deck/slides.md` slide 5 | `rfq_round` with `vendor_pool:["V-X"]` mails V-X after an approval whose ticket hides the recipients (E3). | True only for `procure_package`. Scope the claim, or fix G-2. |
| "Irreversible actions always wait for a human." | slide 5 | True for the shipped templates. False for the engine (E1). Becomes a defect the day plans are generated. | Fix G-1 before any planner ships. |
| "Two job types … run with no engine change between them." | slide 9 | Literally true for `engine.py`, but Job #2 needed `submittal_nodes.py` (155 lines of new handlers). It was added in commit `a2c421e` "Add Job Type #2…" (`git log -- …/submittal_nodes.py`). | Misleading. Say "new handlers, same engine". |
| "Same engine, a different job: chase every late submittal." | `docs/demo_script.md:59` | The verbatim 1.1 sentence gets no plan (E4: missing `package_id`, `spec_section`). The demo uses overrides (`evals/test_job2_late_submittals_e2e.py:26-27,59-62`). | Needs a disclosure. |
| `unresolved_fields` "each becomes a MISSING_DATA HITL" | `tools.schema.json:142` | Any ambiguous goal leaves 0 tickets (w1-exec §5; G-8). | False. |
| GoalSpec.job_type "open set; planner falls back to 'generic'" | `tools.schema.json:60` | `generic` means no plan and silent PLANNING forever (`server.py:73-76`). | Misleading. |
| "Get … ordered by 2027-03-15" (the 1.2 framing of the flagship) | Devpost 1.2 example text (our slides do not use an order-by date; this applies only if 1.2 is declared) | Changing the order-by date changes nothing (G-10). | A falsifier if 1.2 is declared. |
| "Nodes park, then resume after the server returns." | slide 6 | Resume needs a human Retry approval (`outbound.py:130-138`). | Imprecise. Say "resume after a human approves a retry". |

## 7. Runtime experiments I propose (not run; each needs authorization to run servers)

- **RX-1. Wire check of G-2.**
  - Steps: `amberd serve` with the default config on a free port, then call `create_procurement_job` with `goal_overrides{job_type:rfq_round, vendor_pool:[V-X]}`. Resolve the ticket. Query `mail.db`.
  - Predicate: one OUTBOUND row to `rfq+V-X@…` confirms G-2 over MCP. Zero rows refutes it.
- **RX-2. Gate regression after the fix.**
  - Steps: rerun E1, E2 and E3 together with `evals/test_wave2_procurement_e2e.py` and `evals/test_job2_late_submittals_e2e.py`.
  - Predicate: E1, E2 and E3 produce 0 sends, and both evals stay green with P2 holding on their ledgers.
- **RX-3. Groq structured-output feasibility.**
  - Steps: one composer call for J3 with the arg-names catalog. Record usage tokens and HTTP status.
  - Predicate: HTTP 200, `finish_reason=stop`, the schema validates, and prompt plus completion tokens fit under the observed TPM. Otherwise the 1.1 upgrade is off.
- **RX-4. Held-out run (§4).**
  - Predicate: P1 to P6 per job, reported as k/N.
- **RX-5. 1.2 order-by.**
  - Steps: rerun the Alpha flow with `order_by_date` earlier than `award_date`.
  - Predicate: today there is no change in the `recommend` output (confirms G-10). After the fix, the expected outcome is that no vendor is eligible and a clarification ticket opens.

## 8. Uncertainty

- E3 is an in-process reproduction of the server's code path, not an MCP-over-HTTP run (RX-1).
- Groq strict JSON-schema support, TPM headroom and the token estimates are unverified. E5 uses chars/4.
- Effort estimates in §2 are judgment, not measured.
- I did not read the UI, live-provider paths or `evals/` beyond the lines cited.
- The decision in §2 assumes judges apply the challenge's "Good looks like" text literally. The rules publish no test cases (prior `official.md:57`).
