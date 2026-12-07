# w2-second-opinion-sonnet: approval bypass and write/effect windows (audit 2026-12-02-council)

HEAD verified `82185471c92ea1f53f9057bdf0f4b59c9d9041bd`. Tracked tree clean. Load1 was 0.8-1.0 for every run.
Path prefix `H=packages/amber_harness/src/amber_harness`. All experiments are in this dir. Logs are in `logs/`. Databases lived in `mktemp -d` dirs.
Independence disclosure: two repo-wide greps I ran (for `unapproved`/`no approval`, then for `RETRACTION|drafts_voided`) printed matching lines from other workers' files. One was a docstring line of `w2-generality-opus/exp_effect_gate.py`. The other was a report line and a probe line from `w2-durability-sol` and `w2-safety-sol`. I did not open those files on purpose. My cancel-window result (exp5) was reproduced before that output appeared. Exp6 (`void_po` refused in COMMIT mode) was run AFTER I had seen a one-line mention of an HTTP mode mismatch in `w2-durability-sol`, so treat F3's second defect as primed. It rests on my own reading of `outbound.py:77-79` and `engine.py:145-147` and my own run of exp6, not on that line. F2 rests only on my own runs.

## Verdicts

| Question | Answer |
|---|---|
| Q1: can a plan the developer did not write bypass human approval? | **Yes, if it reaches `submit_plan`.** Result (d): it executes. Nothing refuses at compile, submit or dispatch. |
| Is "safety depends on template authors" true? | **True, with one correction.** It depends on template authors and on handler authors (F1). The only gate for `email.send` and `email.rfq` is a DAG `after` edge to an approval node. No code checks that the edge exists. |
| Q2: window between durable write and external effect | Closed for `send_email` and `create_po_draft` by PREPARED + provider key dedupe + `lookup`. Verified for email by SIGKILL. `update_submittal` has no harness path (absent). Cancel compensation is outside the ledger and has real gaps (F2, F3, F4). |
| Q3: does "logs every specialist it calls" hold under a crash? | **No.** Reproduced with kill -9 (F5): the call happened and left zero rows in `telemetry_spans` and nothing in `event_log` about it. |

## Part 1. Approval bypass

### Reading: every layer a plan passes through
- **Compile.** `H/templates.py:74-104`. `side_effecting_types` is consulted only at `templates.py:93`, to force `mode=DRAFT` when `dry_run`. It is not a validation. Nothing inspects the shape of the graph beyond `validate_plan`.
- **Submit.** `H/core.py:67-90`. The only checks are `validate_plan` (unique ids, known edges, acyclic; `graph.py:47-58`) and `unknown node types` (`core.py:76-79`). `side_effecting` is stored as a column (`core.py:83`) and read only by `invalidate` (`core.py:574`) to open an IRREVERSIBLE_ACTION ticket on a stale committed effect. It is never read as a gate.
- **Dispatch.** `engine.py:291-300`. `handler.run(ctx, params)` is called as soon as a node is READY. `claim_ready` (`core.py:112-136`) checks only the status, the retry time and whether the job is cancelled.
- **Effect primitive.** `H/context.py:111-115` forwards to `ledger.side_effect` (`H/ledger.py:70-108`). The ledger validates `mode in (DRAFT, COMMIT)`, that the connector exists, and the idempotency key and request hash. It takes no approval argument and queries no `hitl_requests`.
- **What does gate today.** (i) `after: [hitl_*]` edges in the three shipped templates plus `DONE = {SUCCEEDED, SATISFIED, SKIPPED}` (`events.py:32`). A rejected approval FAILS, so its children never become READY. (ii) `submittals.chase` re-derives the messages and compares a digest with the approval node's output (`submittal_nodes.py:119-123`). (iii) `procurement.po_draft` needs `approval["recommended_vendor"]`, `["hitl_id"]` and `["recommended_total_usd"]` from an upstream output (`outbound.py:425-431`). The ERP only checks `hitl_approval_id.strip()` is non-empty (`servers/mcp_erp/src/mcp_erp/store.py:221`). Any string passes, and nothing checks it against a real ticket (`store.py:253` just stores it).
- **Plan entry points seen.** `amber-harness --plan <json>` (`H/cli.py:33-34`, arbitrary JSON, builtin handlers incl. `email.send`). Any YAML dropped in `config/templates/` (loaded `apps/amberd/src/amberd/cli.py:59`, compiled `server.py:73-89`). A future LLM planner. `steer_job` writes no nodes (`planner/steering.py`, only `PATCH_CONSTRAINT` on goal_spec). Over inbound MCP today, a caller can only pick among templates already on disk. So the exposure today is a template or CLI author, and tomorrow a generated plan.

### Experiment (exp1_bypass.py, log `logs/exp1.log`)
Setup: scratch template `scratch_templates/unapproved_send.yaml` in this dir. Two `email.send` nodes, `after` nothing, no approval node. Temp harness.db, temp mail.db (SandboxMail), real Engine and BUILTIN_HANDLERS, same call sequence as `H/cli.py:25-38`.

| Layer | Observed |
|---|---|
| (a) compile (`compile_template`) | **passed** |
| (b) submit (`Engine.submit_plan`) | **passed** |
| (c) dispatch | **passed**. Job SUCCEEDED, nodes `{SUCCEEDED: 2}` |
| (d) executed | **yes**. `hitl_requests` count 0. Ledger: 2 rows `email/send_email/COMMIT/COMMITTED`. `mail_messages`: 2 OUTBOUND rows with `delivered=1` |

Controls in the same run: an unknown node type is refused at submit (`core.py:79`). A plan with `mcp.call` is refused at submit only because the scenario's engine lacked that handler (bad control, not a guard).
Second experiment (exp2 part A, `logs/exp2.log`) uses `outbound_handlers({})` so `mcp.call` is registered. `mcp.call` to `mcp-email/send_email` and `mcp-erp/update_submittal` fail with "requires a ledgered node". `mcp-vault/vault_put` and `vault_supersede` pass that guard and fail only with "no endpoint configured" (no endpoint was given). That proves the guard is a name denylist (`outbound.py:202-208`), not a policy. It is fail-open for any tool not listed. The vault tools are append-only and low risk. This is a design smell, not an incident.

### F1. No central approval enforcement on side effects
- **ID / title:** F1 — a COMMIT side effect with no approval node is accepted and executed.
- **Requirement:** "Asks a human before anything that can't be undone."
- **Current implementation:** ordering by `after` edge only. See the gate list above.
- **Status:** absent. **Class:** MISSING FEATURE (reproduced). **Severity:** S2 today (reachable only by a template or CLI author). It becomes S1 the moment plans are generated or templates are user-supplied.
- **Evidence:** `core.py:67-90`, `ledger.py:70-108`, `context.py:111-115`, exp1 result (d).
- **Consequence:** the guarantee is a property of three YAML files, not of the engine. Handlers `email.send` (`nodes.py:80-98`) and `email.rfq` (`outbound.py:321-341`) do no approval check of their own, so they are safe only when a template author remembers the edge. Related: `HitlApproval` shows only the author-written title and question, with `proposed_diff` = a hash of upstream inputs (`nodes.py:74`). The ticket does not show the recipients or body the later node will send (compare `ApproveFollowups`, which shows exact messages, `submittal_nodes.py:97-105`).
- **Blast radius of the remedy (read, not run):** `grep` over `evals packages apps servers` finds `email.send` in 4 files (`evals/test_t01_kill9_resume.py:31`, `evals/test_t03_rev_b_invalidation.py`, `evals/test_w4_mission_control_api.py`, `servers/mcp_email/tests/test_email.py`). I did not check whether each plan has an approval ancestor. Any that submit a bare `email.send` would be refused, so ship the check behind an engine flag (`Engine(enforce_approval=True)`, turned on in `amberd/cli.py:54`) or update those fixtures.
- **Reachability (read, not run):** default amberd wires an in-process `SandboxMail` when `mcp-email` is not enabled (`apps/amberd/src/amberd/cli.py:48-49`), and `create_procurement_job` takes `dry_run` (`server.py:78`). So exp1 and exp2 part B used the default-config connector, and F2 is reachable from inbound MCP by: create with `dry_run=true`, approve the plan ticket, `cancel_job`.
- **Smallest hackathon remedy:** one structural check in `core.submit_plan` (the only choke point, shared by `amberd` and the CLI), before the PLAN_COMPILED write: for every node with `n["type"] in side_effecting_types` and `params.mode != "DRAFT"`, require an ancestor whose type is in `{hitl.approval, submittals.approval, procurement.award_approval}`. Reject with `EngineError("INVALID_INPUT", ...)` otherwise. About 15 lines, reusing the graph `validate_plan` already builds. Optional second layer in `ledger.side_effect` for `mode=="COMMIT"`: require an APPROVED/EDITED `hitl_requests` row in the same job on an ancestor node.
- **Acceptance test:** re-run `exp1_bypass.py`. Scenario `unapproved_template` must report `submit: REFUSED`, with zero ledger rows and zero mail rows. The three shipped templates, plus the same template with a `hitl.approval` ancestor added, must still submit. Run the existing demo path after the change.
- **Uncertainty:** exp1 used `SandboxMail` in-process. The real amberd path adds the mcp-email hop and a recipient policy (`mcp_email/store.py:58`) that would restrict recipients to ERP vendors; that policy is not an approval check. I did not run a through-MCP variant. SATISFIED hypothesis (UNTESTED): I read `invalidate` (`core.py:522-575`), where `causal` takes the request node, all its descendants and its `hitl.*` parents. A child of a SATISFIED approval is itself SATISFIED, which is DONE, so it does not run. I did not read `submit_external_event` end to end, so I cannot rule out another path that marks an approval node done without a human. This does not change the Q1 answer.

### F1b. Approvals are not principal-separated
- **Class:** DESIGN RISK. **Severity:** S3.
- `get_job_state` returns `decision_nonce` to any caller (`engine.py:186`). `resolve_hitl_approval` needs only that nonce and a free-text `resolved_by` (`server.py:154-159`, `core.py:429-457`). Inbound auth is one static bearer token, or open mode when `AMBER_TOKEN` is unset (`auth.py:39-46`). The same token can create the job, read the nonce and approve. In Track 01 the caller is itself an agent, so "a human approved" is only as strong as that agent's discipline. Remedy: out of scope for a hackathon beyond documenting that the approval channel is a separate credential in deployment. Acceptance test (deployment, not code): with `AMBER_TOKEN` set, a client holding only a read-scoped credential must not be able to call `resolve_hitl_approval`; this needs a second credential, which does not exist, so there is no test for the hackathon build. State the limit in the demo instead.

### F1c. `mcp.call` guard is a name denylist
- **Class:** DESIGN RISK. **Severity:** S3. `outbound.py:202-208`. A new effectful tool added to a contract is callable unledgered through `mcp.call` until someone adds it to the list. Remedy: invert it: allow only tools annotated `readOnlyHint` (the contract already carries annotations). Acceptance: exp2 part A shows `vault_put` refused with "requires a ledgered node".

## Part 2. Write and effect windows

`ledger.side_effect` sequence, shared by `send_email` and `create_po_draft` (`H/ledger.py`):
1. `core.claim_ready` tx writes NODE_STARTED (`core.py:131`). Durable.
2. `_prepare` tx (`ledger.py:80`, body `:33-50`): INSERT ledger PREPARED and SIDE_EFFECT_PREPARED in one tx. Durable.
3. `spans.span(CONNECTOR)` opens (`:89`). Its row is written only at exit.
4. If the row was already PREPARED (restart): `conn.lookup` (`:92`). Found means commit via reconcile (`:95`) and return.
5. `chaos.maybe_kill("after_prepare")` (`:98`), the test hook only.
6. **External call** `conn.act(...)` (`:100`). Provider dedupes on `idempotency_key`.
7. `chaos.maybe_kill("after_send")` (`:106`).
8. `_commit` tx (`:108`): ledger COMMITTED plus SIDE_EFFECT_COMMITTED.
9. Node returns; `complete_node` tx (`engine.py:328-334`).

Crash points and what restart does (email rows measured by `exp3_parent.sh`, log `logs/exp3.log`, SIGKILL via the repo's own `AMBER_CHAOS_KILL`, in-process SandboxMail, restart = a fresh process on the same dbs):

| Crash point | State after SIGKILL | Restart |
|---|---|---|
| before step 2 | no ledger row, no effect | node READY again (`reclaim_running`, `core.py:139-149`) → NEW → send. Safe |
| after step 2, before 6 (**measured**) | ledger PREPARED, mail rows 0, node RUNNING | lookup finds nothing → `act` → COMMITTED. mail rows 1, delivered 1. Verified |
| after 6, before 8 (**measured**) | ledger PREPARED, mail rows 1 delivered 1 | lookup finds it → COMMITTED via reconcile; no second send. mail rows 1. Verified |
| after 8, before 9 | ledger COMMITTED, node RUNNING | node re-runs; `_prepare` returns the stored response; no call (read; not run as a separate experiment) |

Per action:
- **`send_email`.** Provider: `mail_messages` has a key column and returns `ALREADY_SENT` on replay (`sandbox_mail.py:54-57`). Lookup: `lookup_send` (`mcp_email/server.py:28-29`, `McpLedgeredConnector.lookup` `outbound.py:61-66`). Reconciliation is possible. Retryable provider errors leave PREPARED so the retry reconciles (`ledger.py:101-103`). `ConnectorUnavailable` is a `RuntimeError`, not an `EngineError`, so it propagates the same way to the engine retry path (`engine.py:309-322`).
- **`create_po_draft`.** Provider: `purchase_orders.idempotency_key` (`store.py:228-235`). Lookup: `lookup_effect` → `lookup_by_key` (`store.py:312-317`). ERP is DRAFT only (`McpErpConnector.act` refuses other modes, `outbound.py:77-79`). Same windows as email; **not run**, since it needs mcp-erp (UNTESTED HYPOTHESIS: same behaviour as email). Reconcile-by-lookup is exercised by `evals/test_connectors_ledger_contract.py:120-128`, which I read, not ran.
- **`update_submittal`.** **Absent from the harness.** No handler calls it. `mcp.call` denylists it (`outbound.py:206`). `McpErpConnector.act` refuses it in both modes (exp6, `logs/exp6.log`). The provider side has DRAFT/COMMIT and `lookup_by_key` through `erp_idempotency` (`store.py:280-325`), but nothing in the harness can drive it. It cannot be reconciled, because it is never dispatched. This matches the earlier reviews that the submittal log is never updated.
- **Side effect with no lookup in its connector.** `mcp-notify` (`post_summary`, `post_ticket`, `update_ticket`) is in the contract and in the `mcp.call` denylist, but has no lookup tool and no server (`scripts/demo.py:8`). If wired later it cannot be reconciled. No harness path today. The three real connectors all have a lookup.

### F2. `cancel_job` on a dry-run job sends real "RETRACTION" emails, off-ledger and unapproved
- **Requirement:** ask before irreversible; log every action; never do the same thing twice.
- **Status:** broken. **Class:** CONFIRMED DEFECT. **Severity:** S2.
- **Evidence:** `engine.py:131-147` selects ledger rows with `mode='DRAFT'` and runs the stored compensation via `connectors[c].act(..., mode="COMMIT")` directly, not through `ledger.side_effect`. `email.send` always stores a RETRACTION email as compensation (`nodes.py:94-97`). The actual vendor-facing mail for a DRAFT is never sent, so there is nothing to retract.
- **Reproduction** (exp2 part B, `logs/exp2.log`): compile `config/templates/rfq_round.yaml` with `dry_run=True` (plan modes `rfq_send:* = DRAFT`), approve the plan ticket, run; mail rows: 2 with `delivered=0`. Then `cancel_job`: mail now has 2 more rows `subject="RETRACTION: RFQ: ..."`, **`delivered=1`**, to the same vendor addresses. Ledger shows only the 2 DRAFT rows (COMPENSATED). No PREPARED/COMMITTED ledger row exists for the retraction, and no ticket was opened for it. Event log has `SIDE_EFFECT_COMPENSATED` ×2 and no matching PREPARED.
- **Consequence:** a dry-run (the "safe" mode) produces real delivered mail on cancel. The comment at `engine.py:142` says "through the ledger"; it is not. For COMMIT sends (real RFQs), cancel does nothing external. The compensation logic is inverted for email. The sandbox recipients are `.invalid`, so no harm in the demo.
- **Smallest remedy:** in `EmailSend`, pass `compensation=None` when `mode == "DRAFT"` (a draft has nothing to retract), and in `cancel_job` skip `act` when the stored compensation is absent (already the case). If real retractions are wanted for COMMIT sends, route them through `ledger.side_effect` behind an approval ticket.
- **Acceptance test:** rerun exp2 part B. After cancel: zero `mail_messages` rows with `delivered=1`; ledger rows COMPENSATED or marked "no external action".
- **Uncertainty:** run against SandboxMail with `act` called in-process. Over MCP, `McpLedgeredConnector.act` would also pass the mcp-email policy; recipients still resolve in the sandbox. Not run through amberd.

### F3. PO-draft cancel reports "voided" but nothing voids the PO
- **Status:** broken. **Class:** CONFIRMED DEFECT. **Severity:** S2.
- **Evidence:** `DraftPurchaseOrder` calls `ctx.side_effect("erp","create_po_draft",{...}, mode="DRAFT")` with **no `compensation` argument** (`outbound.py:428-432`). `cancel_job` then skips the `act` (`if comp and ...`, `engine.py:143-144`) but still marks the row COMPENSATED and appends the PO number to `drafts_voided` (`engine.py:149-157`). Exp5 part A used a fake ERP connector with the same call shape as `DraftPurchaseOrder`: the cancel result lists `drafts_voided: ["PO-1"]`, the ledger row is `COMPENSATED`, and the ERP state is still `DRAFT` with `erp_calls == [create_po_draft/DRAFT]` only. The passing test `evals/test_connectors_ledger_contract.py:135-148` hand-supplies the `void_po` compensation that the production handler omits.
- **Second defect behind it:** even with a compensation, `engine.py:145-147` calls `act(..., mode="COMMIT")`, and the real `McpErpConnector.act` refuses `void_po` unless `mode == "DRAFT"` (`outbound.py:77-79`; exp6: `void_po COMMIT -> REFUSED`, `void_po DRAFT -> passed`). The exception would escape `cancel_job` after the JOB_CANCELLED tx, so remaining drafts stay uncompensated and the ledger stays COMMITTED (see F4). That test passes because its `world` fixture wires the in-process `ErpConnector(ErpStore)` (`test_connectors_ledger_contract.py:37`), not the `McpErpConnector` that amberd wires (`apps/amberd/src/amberd/cli.py:51`). I did not run the HTTP adapter end to end.
- **Consequence:** the cancel response tells the caller a PO draft was voided when it was not. Also a "log every action" violation: the ledger says COMPENSATED for an effect that never happened.
- **Smallest remedy:** pass `compensation={"connector":"erp","action":"void_po","args":{...}}` from `DraftPurchaseOrder`, call compensation with `mode="DRAFT"` for ERP (or let `McpErpConnector.act` accept void_po in COMMIT), and only mark COMPENSATED / list in `drafts_voided` when a compensation actually ran.
- **Acceptance test:** exp5 part A, but with the real `McpErpConnector` over a started `mcp-erp` on a port in 19200-19299: after cancel the PO `status=VOID`, `drafts_voided` lists it. A job with no compensation reports it under a separate `drafts_left_in_place` list.
- **Uncertainty:** the missing compensation is read from code and shown with a call-shape-identical fake; I did not run `DraftPurchaseOrder` itself.

### F4. A crash between the cancel transaction and the compensation act loses the compensation permanently
- **Status:** broken. **Class:** CONFIRMED DEFECT. **Severity:** S3 (sandbox draft-only today).
- **Evidence:** `engine.py:131-136` writes JOB_CANCELLED with `dedupe_key=f"cancel:{job_id}"` and returns the draft list from the same tx. Compensations run afterwards in a separate loop (`:141-157`). A repeated `cancel_job` hits the duplicate event (`:139-140`) and returns `drafts: []`. Exp5 part B: the first cancel fails inside `act` (injected, standing in for process death). The second cancel returns `drafts_voided: []`, `compensations_run: []`. The ledger row stays `DRAFT/COMMITTED` and the job stays CANCELLED. Nothing ever retries it.
- **Consequence:** an interrupted cancel leaves drafts that nobody will clean up. This is the opposite of "picks up again after a restart". There is no compensation PREPARED row to resume from, because compensation bypasses the ledger.
- **Smallest remedy:** make compensation a ledgered action: INSERT compensation rows PREPARED in the cancel tx, and have the engine's startup (`Engine.start`, `engine.py:67`) resume any PREPARED compensation. Or, minimally, make a repeat cancel re-select `status='COMMITTED' AND mode='DRAFT'` rows instead of returning `[]`.
- **Acceptance test:** exp5 part B must end with the second cancel compensating the draft (ledger COMPENSATED, one provider effect).
- **Uncertainty:** the failure was injected as an exception, not a SIGKILL. SIGKILL at that point has the same durable state because the JOB_CANCELLED tx has already committed.

## Part 3. Specialist-call logging under a crash

### Reading
- `SpanRecorder.span` yields a `Span` object and writes the row only in `finally` after the body returns (`telemetry.py:84-100`). The INSERT happens on exit. There is no row at entry.
- `_call` (`outbound.py:141-152`) wraps `endpoint.call` in an `MCP_CALL` span; `McpEndpoint.call` (`mcp_pool.py:137-158`) does no durable write of its own. The `NODE` span is also written on exit (`engine.py:295`).
- What is durable before the call: NODE_STARTED in `event_log` (`core.py:131`) and nothing about the specialist. For ledgered effects, SIDE_EFFECT_PREPARED is durable before the call. For specialists there is no equivalent.
- `telemetry_spans.status` allows only `OK|ERROR|TIMEOUT|CANCELLED` (`harness.sql:293`); `span_kind` includes MCP_CALL. The table has no `RUNNING`/`STARTED` state, so a start row needs an enum change or a `_started` event.

### Experiment (exp3_child.py + exp4_parent.sh, log `logs/exp4.log`)
A one-node `mcp.call` job using the real `McpCall` handler and a duck-typed endpoint (`FakeEndpoint`; no network, no port) whose `call` appends to `calls.log`, drops a marker, then sleeps. The parent waits for the marker, then `kill -9`s the child.

| Observation | Value |
|---|---|
| specialist invocations actually made at kill time (`calls.log`) | 1 |
| `telemetry_spans` rows after kill | **0** |
| `event_log` rows after kill | JOB_CREATED, PLAN_COMPILED, NODE_READY, NODE_STARTED (`spec1`). Nothing records a call |
| node state | `RUNNING`, attempt 1 |
| after restart with a fast endpoint | node SUCCEEDED; `calls.log` = **2** lines; `telemetry_spans` = 1 NODE + 1 MCP_CALL |

### F5. Specialist calls are logged on completion only: a crashed call leaves no record, and a restart re-calls it with 2 calls vs 1 span
- **Requirement:** "Logs every action it takes and every specialist it calls."
- **Status:** partial. **Class:** CONFIRMED DEFECT. **Severity:** S2 (the claim can be disproved by a judge who kills the process).
- **Evidence:** `telemetry.py:98-100`, `outbound.py:147-149`, plus the measurement above.
- **Consequence:** (1) the audit trail has a hole for any call in flight at a crash: `get_job_state` and `replay_audit_trace` show the node STARTED and nothing else. (2) After restart the call is made again (specialists are pure reads, so that is harmless, but LLM specialists cost money). The first call's cost is never recorded, so `economics` undercounts. (3) Side-effecting calls are covered by the ledger's PREPARED event; only specialist (read) calls have this gap.
- **Smallest remedy:** in `_call` (`outbound.py:141-152`), emit an `MCP_CALL_STARTED` event in its own short tx before `endpoint.call`, keyed on the span id already created at `outbound.py:147` (`dedupe_key=f"call:{span.span_id}"`). Do not key on node+attempt+tool: `EvaluateQuote` calls `parse_email` twice and `parse_document` once per attachment inside one attempt (`outbound.py:251-257`), so that key would collide. The event type must also be added to the `EVENT_TYPES` frozenset (`events.py:23-29`); `emit` raises on unknown types (`events.py:58`). `harness.sql:45` carries event types only as a comment, no CHECK, and the contract-codegen check does not list them. So it is a two-line change plus the emit, not literally one. An unmatched STARTED (no span with that id) marks a call that was in flight at a crash; the span stays the finish record.
- **Acceptance test:** rerun `exp4_parent.sh`. After kill, `event_log` has one `MCP_CALL_STARTED` for `spec1` with no matching span id. After restart, there is a second STARTED (different span id) and exactly one span; `replay_audit_trace` lists both calls.
- **Uncertainty:** the endpoint was a fake; the real `McpEndpoint.call` has no durable write either (read `mcp_pool.py:137-158`, `grep` of `store`/`tx` in the file found none). I did not kill during a real MCP HTTP call. Ledgered effects (CONNECTOR span) have the same exit-only span but their PREPARED event covers the crash window, so "every action" holds for effects and fails only for specialist calls.

## Gap summary

| ID | Title | Class | Sev | Status |
|---|---|---|---|---|
| F1 | No engine-enforced approval for side effects (exp1: unapproved COMMIT executed) | MISSING FEATURE | S2 (S1 once plans are generated) | absent |
| F2 | Cancel of a dry-run job sends real RETRACTION mail, unledgered | CONFIRMED DEFECT | S2 | broken |
| F3 | PO cancel reports voided; no compensation passed; void_po refused in COMMIT mode | CONFIRMED DEFECT | S2 | broken |
| F4 | Crash between cancel tx and compensation loses it permanently | CONFIRMED DEFECT | S3 | broken |
| F5 | Specialist call invisible if the process dies mid-call | CONFIRMED DEFECT | S2 | partial |
| F1b | Approval nonce visible to the same token that resolves it | DESIGN RISK | S3 | n/a |
| F1c | `mcp.call` guard is a denylist | DESIGN RISK | S3 | implemented, fail-open |
| F6 | `update_submittal` has no harness dispatch path | MISSING FEATURE | S3 | absent |
| F7 | `mcp-notify` has no lookup tool and no server | DESIGN RISK | S3 | absent |

Hackathon order of work (smallest first): F5 (one `emit` before `endpoint.call`), F1 (submit-time ancestor check), F2 (one line in `EmailSend`), then F3 and F4 together (compensation through the ledger).
What is NOT broken: the email crash windows reconcile correctly and send exactly one message in both measured windows.

## Not done / limits
- No through-amberd (MCP/HTTP) run. No real `mcp-erp` or `mcp-email` process, so ERP windows and `lookup_effect` reconciliation are read, not reproduced.
- No pytest, demo or npm. The 317-test suite was not rerun after any change, since no change was made.
- No attempt to forge a `procurement.po_draft` approval output (needs `hitl_id`, `recommended_vendor`, `recommended_total_usd`; I found no handler that emits those without a ticket, but did not search exhaustively).
