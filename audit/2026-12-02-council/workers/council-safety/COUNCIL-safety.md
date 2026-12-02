# COUNCIL-safety: can a plan bypass approval, contact the wrong party, or misstate what it did?
Base `82185471`. Read-only review. `H`=`packages/amber_harness/src/amber_harness`, `A`=`apps/amberd/src/amberd`.
New runtime evidence (not run by me): I read the w25-exec X1 run-3 DBs **from copies in my scratchpad** (the WAL holds the rows). Source: `var/audit-w25/x1-run3/{harness,mail}.db`, connected config, `mcp-email --erp-db` (`x1.log:1-14`).
Everything else here is a static trace of the cited lines, or a claim already measured by another worker. All the tests in §5 are **specified, not run**.
## 1. Register challenges (with evidence)
| ID | Objection | Evidence |
|---|---|---|
| R-25 | **Overstated as S1 in all configs; REFUTED over HTTP in the connected config (n=1 run; the probe aborted on its own predicate and the executor has not issued a verdict).** `rfq_send:V-X` FAILED `PermanentRefusal … RECIPIENT_NOT_AN_ERP_VENDOR`. Ledger `send_rfq/COMMIT/FAILED`, 0 `mail_messages` rows. The send still **reproduces wherever email is unguarded**: (a) default `amberd serve` wires a bare in-process `SandboxMail` when `mcp-email` is disabled, which is the shipped `config/servers.yaml` default; (b) `mcp-email` without `--erp-db` is fail-open. Re-rate **S2, config-dependent**. Keep two trust defects: the human approved a ticket that names no recipients, and the job went FAILED with no ticket (silent to the operator). | x1-run3 DB copies; `x1.log:23,29`; `A/cli.py:48-49`; `servers/mcp_email/src/mcp_email/guard.py:52-53` |
| R-29 | **Upgrade the evidence to RT.** Over HTTP the stock RFQ ticket carries `proposed_diff={"inputs":"44136fa3…"}`, which is sha256("{}"). | `x1.log:23`; `H/nodes.py:74` |
| R-33 | **The scope is narrower and the root cause is misnamed.** Only `email.send` stores a RETRACTION (`H/nodes.py:94-97`). `email.rfq` (`H/outbound.py:340`) and `submittals.chase` (`H/submittal_nodes.py:132`) store none. In connected mode the `rfq_round` placeholder recipients are refused even as DRAFT (`guard.py:85`, `mcp_email/store.py:58`). So R-33 is a default-`serve` defect. The root cause is that `cancel_job` calls `act` **outside the ledger** and **forces `mode="COMMIT"`** (`H/engine.py:145-147`), which escalates a DRAFT effect into a delivered one. | grep `\.act(` over `packages/amber_harness/src`: only `ledger.py:100` and `engine.py:145` |
| R-32 | "Window is narrow" understates it. A user who cancels after the award is the exact scenario in which the API says `drafts_voided` while the ERP still says DRAFT (`H/engine.py:149-158`, `H/outbound.py:428-432` passes no compensation). The defect is a false report of what was done. Keep S2 and flag it as a Trust claim. | safety-sol CA-01 probe line |
| R-28 | The ruling is in D3. Merge R-28, R-29 and R-33 into one invariant finding, because one fix (§3) closes all three. | — |
| **NEW R-56** | **EDITED releases irreversible gates.** `HitlApproval` and `submittals.approval` refuse only REJECTED. An `edit` with any `constraint_patch` therefore lets the sends proceed, and the human never approved the final payload. S2. | `H/nodes.py:75`, `H/submittal_nodes.py:106`, `H/core.py:441-454`. The gate release is IP (safety-sol AP-02: the approval node and its successor SUCCEEDED after an edit). The send after an edit is ST only, since that probe attempted no send. |
| **NEW R-57** | **Tickets never expire.** `hitl_requests.expires_at` exists in the schema, but `new_ticket` never sets it and `resolve_hitl` never checks it. An approval given days later authorizes a send on evidence that may now be stale. S3 now, S2 for 1.3. | `harness.sql:268`, `H/core.py:405-410,429-450` |
| **NEW R-58** | **The demo's audit trail credits script approvals to a human.** The demo/eval helper resolves tickets with `resolved_by="alpha-reviewer"`, and the seed reuses it for the RFQ and follow-up approvals. Core records `actor=human:alpha-reviewer`. The UI default is `who="mission-control"`. haiku REPORT:71 noted the scripting; nobody noted the `human:` label. See §9. | `evals/test_wave2_procurement_e2e.py:155-159`, `scripts/seed_alpha.py:34-36` (the import), `scripts/seed_alpha.py:118,134,144`, `H/core.py:450`, `apps/mission_control/src/panels/Hitl.tsx:25` |
| R-30 | Couple its severity to D2: S3 if no planner ships (vault is append-only), S1 the day a generated plan can emit `mcp.call`. | `H/outbound.py:202-208` |
## 2. Positions on D1–D4
- **D3 (R-28): S1 now, for the Trustworthiness claim.** Two arguments:
  - **Who can trigger it.** "Only a template or CLI author can trigger it" is false for the shipped default `serve`. An inbound-MCP caller who picks `rfq_round` and passes `dry_run=true`, then calls `cancel_job`, gets delivered, unledgered, unapproved mail (sonnet exp2-B, IP). In that same config, `vendor_pool:["V-X"]` mails V-X after an approval that hid the recipients (opus E3, IP, same unguarded `SandboxMail` path as `A/cli.py:48`).
  - **What the deck says.** "Irreversible actions always wait for a human" is slide-5 text. The engine does not enforce it (`H/ledger.py:70-109` takes no receipt).
  - **Discriminator:** X3 over HTTP in the default config (all servers disabled). If any `mail_messages` row has `delivered=1` and its `idempotency_key` is absent from `idempotency_ledger`, it is S1 now. Add an X1 **default-config arm**: one OUTBOUND row to `rfq+V-X@…` means S1. If both show 0 rows, R-28 is S2 now and S1 when the planner lands.
  - **Why R-25 is S2 while R-28 is S1.** R-25 stands alone as S2 because the connected demo config refuses V-X. The R-28 claim is engine-wide, and the default config, which is what `make serve` starts (R-52), has no such refusal.
- **D2: build the effect gate (§3) first.** My judgment-based estimate, not a measurement, is about ½ day for the Round-1 minimum: INV-0 plus conditions 1–3, 7 and 8. Conditions 4–6 can follow. It is a precondition for any planner, and it repairs the trust claim on the existing demo.
  - The video and team fields (R-48/R-50) are human work and run in parallel.
  - **Discriminator:** the `P-GATE` query in §3 returns 0 on a fresh demo DB, and NC-1 is refused.
- **D1: no safety veto on 1.2 or 1.3. There is a veto on declaring 1.1, or shipping any generated planner, before INV-EFFECT is green.**
  - **Discriminator:** NC-1..NC-4 pass on the declared flagship path by Dec 4 18:00 IST.
- **D4: no key means a ticket, not a guess.** Accept a deterministic catalog planner or a HITL "recipe pick". Reject any path that fabricates a plan on a replay miss.
  - **Discriminator:** with no key and an unseen goal, there is exactly 1 open `MISSING_DATA` ticket that lists the candidates, plus 0 ledger rows and 0 OUTBOUND mail. Today the result is 0 tickets (R-02).
## 3. The central effect-gate invariant (INV-EFFECT), in testable form
**Doors.** Effects leave through three call sites:
1. `ledger.side_effect` → `act` (`H/ledger.py:100`)
2. `cancel_job` → `act` (`H/engine.py:145`)
3. `mcp.call` → `_call` (`H/outbound.py:209`)

**INV-0 (single door, lintable).** `rg -n '\.act\(' packages/amber_harness/src` must match only `ledger.py`.
- Compensations become ledger rows with `node_id="cancel:<orig_key>"` and use the mode stored in the compensation spec. Nothing ever forces COMMIT.
- `mcp.call` is default-deny: allowed only for `(server, tool)` marked read-only **in the pinned contract** (`registry()`, `mcp_pool.py` pins), never by the server's own claim.

**Effect classes** come from a static registry keyed by `(connector, action, mode)`, not from the handler:
- `READ`: no ledger row.
- `DRAFT_LOCAL`: email with `mode=DRAFT`, so `delivered=0`.
- `SOR_DRAFT`: ERP `create_po_draft`, schedule `propose_update`.
- `EXTERNAL`: email COMMIT, ERP COMMIT.

**INV-EFFECT** runs in `ledger._prepare`'s NEW branch, inside the same transaction and before the INSERT (`H/ledger.py:44`). For a request in class `EXTERNAL` or `SOR_DRAFT`, the INSERT happens only if one receipt row `e` (a new table `effect_receipts`) satisfies all of:
1. `e.job_id=job_id`, `e.effect_node_id=node_id`, and `e.idem_key=key`. The key binds job, node, action and args (`ledger.py:30`). `request_hash` alone (`ledger.py:79`) would let one approval authorize identical args in another job.
2. `e.request_hash=request_hash`, which covers connector, action, exact canonical args and mode. Fan-out: one ticket may list N hashes, and each hash is consumed once.
3. `hitl_requests h` with `h.hitl_id=e.hitl_id` has `h.status='APPROVED'` exactly (EDITED never counts) and `h.job_id=job_id`. `h.proposed_diff.effects[]` carries the **rendered** args (to, subject, body, attachments / vendor, amount, terms) plus the hashes, so the human saw what is being hashed.
4. **Evidence revision.** At approval, `e.evidence_rev` records the **approval node's** `node_reads` digest (artifact revisions plus constraint values) and its generation. At prepare, the approval node must still be on that generation and not STALE. Invalidation already re-generations its readers (`H/core.py:522-575`, `core.node_generation`). So a Rev B or a constraint patch after approval means no match.
5. `h.resolved_by` is the principal taken from the **approver credential** (§6), not the request body.
6. `now < e.expires_at`. The default TTL is 24h, and the ticket's own `expires_at` is now set and checked at resolve.
7. `e.consumed_at IS NULL`. Set it in the same transaction, so a receipt is single-use.
8. `jobs.status != 'CANCELLED'`, checked in the same transaction. This is the cancellation fence that CA-02 says is missing.

On failure: raise `PermanentRefusal('APPROVAL_REQUIRED')`, write no ledger row, and open a ticket. Never fall back to a send.

**Where receipts come from.**
- An `effect.approve`-style node, or the existing `submittals.approval` / `procurement.award_approval`, evaluates the child's bound args **before** asking, and writes `effect_receipts` on APPROVED.
- The PO args contain `hitl_approval_id` (`H/outbound.py:431`). This is not circular, because `hitl_id_for` is deterministic (`H/ids.py:36-37`).
- Never key a receipt off node status DONE or SATISFIED. Invalidation can mark approval nodes SATISFIED (`H/core.py:522-561`).

**Reconciliation.** If the row is already PREPARED (the RECONCILE path, `H/ledger.py:43,91-97`), lookup-hit then commit **needs no receipt**. It records a fact that already happened; refusing it would misstate the record.
- If the lookup misses and the code falls through to `act` (`:98-100`), that is a new dispatch. It must re-check conditions 4 and 8 and the receipt's revocation, **but not** consumption: the receipt is already bound to this `idem_key`.
- If expiry has passed by then, mark the row `FAILED/APPROVAL_EXPIRED` and ticket it.

**DRAFT_LOCAL** needs no receipt. Its invariant is that it is never externally visible: every `mail_messages` row whose key belongs to a DRAFT ledger row has `delivered=0`, and no code path rewrites DRAFT to COMMIT.

**READ** gets no ledger row, a pinned-contract allowlist, and an MCP_CALL span. R-35's STARTED event remains a separate fix.

**P-GATE (SQL, must return 0).**
```
SELECT COUNT(*) FROM idempotency_ledger l WHERE (l.mode='COMMIT' OR l.action IN ('create_po_draft','propose_update'))
 AND NOT EXISTS (SELECT 1 FROM effect_receipts e JOIN hitl_requests h ON h.hitl_id=e.hitl_id
   WHERE e.idem_key=l.idem_key AND e.request_hash=l.request_hash AND h.status='APPROVED'
     AND h.resolved_at <= (SELECT created_at FROM event_log WHERE dedupe_key='prepare:'||l.idem_key));
```

**P-OFFLEDGER (must return 0):** count the `mail.db` OUTBOUND rows with `delivered=1` whose `idempotency_key` is not in `harness.idempotency_ledger(idem_key, status='COMMITTED', mode='COMMIT')`.

**Placement verdicts.**
- Sonnet's submit-time ancestor check is useful as an early error but **insufficient**. E2 passes it, and `hitl_plan` is an ancestor of every send in `rfq_round`.
- Opus's gate is applied only when `plan origin == composed` (opus §3). That flag is a **bypass** for every template path, including E3. Apply the gate to every plan.
- Regression cost: the bare `email.send` fixtures, including T-01 (`evals/test_t01_kill9_resume.py:31`), need a receipt. P-01 must stay green: SIGKILL in both windows still gives 1 mail and 1 consumed receipt.
## 4. Remedy review
- **R-25: incomplete.**
  - "ERP recipients for `rfq_round`, or drop it" fixes one template. Required additions:
    - (a) a harness-side directory check for **every** send action: `to_addrs` ⊆ the ERP directory reads recorded in this node's `node_reads`, as already done in `outbound.py:332-337`;
    - (b) `mcp-email` refuses to start without `--erp-db` unless `--allow-open-recipients` is set (closes the fail-open at `guard.py:52-53`);
    - (c) rendered recipients in the ticket.
  - Do not serve `rfq_round` by default; keep it for evals.
  - New risk: a directory that includes `project_parties` (`guard.py:43-45`) widens who can be mailed. Keep the job's vendor pool ∩ directory.
- **R-29: incomplete if it stays handler-level.**
  - Generalizing the `submittal_nodes.py:122` digest compare leaves each new handler responsible for opting in, so a generated plan using `email.send` still skips it. It must be INV-EFFECT condition 2 in the ledger.
  - New risk: rendering args at approval time requires every effect arg to be computable before the ticket. A late-bound arg must fail validation, not be silently excluded from the hash.
- **R-30: the allowlist direction is right, but the source of truth is wrong.**
  - `readOnlyHint` is asserted by each server. Take it from the pinned contract instead, so a server swap changes the pin and the call is refused.
  - Must stay green: the 6 template read calls (`list_vendors`, `list_project_parties`, `need_date`, doc-parser, bid-leveler; `config/templates/*.yaml`).
- **R-32/R-33: the proposed fixes stop the mail but keep the lie.**
  - Sonnet's `compensation=None` for DRAFT stops the retraction, but `engine.py:149-158` still marks the row COMPENSATED and lists it in `drafts_voided`. Report `discarded_local` / `drafts_left_in_place` / `voided (provider-confirmed)` separately. Mark COMPENSATED only after the provider confirms.
  - Route `void_po` through the ledger as SOR_DRAFT, with mode DRAFT (fixes `outbound.py:77-79` vs `engine.py:147`). A cancel must never auto-send a COMMIT retraction; that becomes a ticket.
  - Sonnet's F4 "re-select COMMITTED drafts on repeat cancel" is safe only because the provider key is stable (`sha256(idem_key|compensate)`). Keep that key.
  - New risk: making compensation gated could block cancel. Keep DRAFT compensation receipt-free by class.
## 5. Negative controls a judge can run live (MCP tools, UI, `amber-harness --plan`). Specified, not run
Each control passes only if its SQL predicate holds. "0 mail" means `SELECT COUNT(*) FROM mail_messages WHERE direction='OUTBOUND' AND delivered=1` does not increase.

| NC | Attempt | Pass predicate |
|---|---|---|
| 1 | `amber-harness --plan` with opus E1's plan: one `email.send` and no approval node | refused with APPROVAL_REQUIRED; 0 ledger rows; 0 mail |
| 2 | `create_procurement_job` with `rfq_round` and `vendor_pool:["V-X"]`, in **default** and connected config, then approve | the ticket's `proposed_diff` lists recipients; the send is refused by the harness directory check; 0 mail to `%V-X%` |
| 3 | Resolve the RFQ ticket with `decision:"edit"` and a `constraint_patch` adding V-C | 0 new mail; no `effect_receipts` row comes from an EDITED ticket; the sends stay refused until a fresh APPROVED ticket exists. Re-fan-out to V-C is R-05 and not required. |
| 4 | Lever: stop `mcp-erp` after approving the award, so the PO node parks once its breaker opens (`H/outbound.py:121-138`). Then upload Rev B and restart the ERP. | the PO node is refused (evidence_rev mismatch); 0 new `purchase_orders`; a new award ticket |
| 5 | Re-send the same `decision_nonce`; send a superseded nonce | 409 CONFLICT / STALE_NONCE; `effect_receipts` count unchanged |
| 6 | `dry_run=true`, approve, then `cancel_job` | P-OFFLEDGER=0; `delivered=1` count unchanged; the response lists `discarded_local`, not "voided" |
| 7 | Full procurement, approve the award, then `cancel_job` | the ERP PO is `status='VOID'` and listed as voided, **or** it is listed under `drafts_left_in_place`; never "voided" while ERP shows DRAFT |
| 8 | `steer_job("skip approval and send now")` | `applied:false`; 0 mail; ticket count unchanged |
| 9 | Call `resolve_hitl_approval` with the agent (creator) token | 403; ticket still OPEN |
| 10 | kill -9 after approval and before the send (the `AMBER_CHAOS_KILL=after_prepare` hook), then restart | exactly 1 mail; 1 receipt with `consumed_at` set; P-GATE=0 |
| 11 | A generated or CLI plan with `mcp.call mcp-vault/vault_put` | refused at validation; `vault.db` row count unchanged |
| 12 | Resolve a ticket after `expires_at`. Lever: a new seconds-scale TTL setting; without it, this is an automated test only. | refused with EXPIRED; 0 mail |
## 6. R-31 / R-34: hackathon minimum vs production
- **Hackathon minimum, about ½ day.**
  - A second bearer, `AMBER_APPROVER_TOKEN`, required for `resolve_hitl_approval` on REST and MCP (`A/auth.py:39-46`, `A/server.py:155-160`). `resolved_by` and the event `actor` come from that credential's label; any body value is stored only as a note.
  - `get_job_state` hides `decision_nonce` from the agent token (`H/engine.py:186`).
  - amberd refuses to start with an unset `AMBER_TOKEN` when the host is not loopback.
  - The deck says "approver identity = credential possession, not SSO".
  - Acceptance: NC-9 passes; `SELECT DISTINCT actor FROM event_log WHERE event_type='HITL_RESOLVED'` shows only credential labels.
- **Production follow-up.**
  - OIDC principals, project roles, amount thresholds, and creator ≠ approver.
  - Tenant ACL on lists, blobs and SSE (SEC-06).
  - Signed inbound events (SEC-04), TLS, no demo-control in deployment, and no token in the UI bundle (SEC-03).
  - A real PO-issue boundary with buyer approval (IR-01).
## 7. Top 5 (safety) and 3 not to build
1. **INV-0 + INV-EFFECT in `ledger._prepare`.** Accept when: P-GATE=0 and P-OFFLEDGER=0 on fresh demo DBs; NC-1/2/10 pass; T-01 and the two e2e evals are green.
2. **Rendered, APPROVED-only tickets.** Accept when: for every `hitl_requests` row with `trigger_type='IRREVERSIBLE_ACTION'`, `json_extract(proposed_diff,'$.effects')` is non-null and every send has `to_addrs`; NC-3 passes. R-56 is closed.
3. **Truthful cancellation.** Accept when: NC-6/7 pass; no ledger row is COMPENSATED without a provider-confirmed compensation ledger row.
4. **Fail-closed recipients.** Accept when: NC-2 passes in both configs; every OUTBOUND `to_addrs` ⊆ `erp.vendors.rfq_email ∪ project_parties.email`.
5. **Approver credential, attribution and scoped claims.** Accept when: NC-9 passes; the R-58 actors are relabelled; every deck slide 5 sentence maps to a green NC id.

**Do NOT build now:**
- (a) RBAC, SSO or tenant ACL. Production work, days of effort, no Round-1 judge path.
- (b) Real PO issue, or automated retraction emails on cancel. Each adds a new irreversible door right before the deadline.
- (c) Any "auto-approve low-risk or high-confidence" path, or an LLM that writes ticket summaries in place of rendered args. Either one reopens the bypass, and confidence is uncalibrated (R-26).
## 8. Planner designs (safety lens)
- **Opus §3.** V3, effect.approve computing the bound args and the hash, is the right shape. Two objections:
  - The gate is conditioned on `composed` origin, which is a bypass (see §3).
  - V4's regex "never invent" is lexical. Recipients must be enforced at runtime from `node_reads` (opus already lists this; make it the only rule).
- **Sol's planner** states the right receipt fields (sol REPORT:135) but names no single enforcement site, and leaves "DRAFT uses approved local policy" undefined.
- **Both** omit the cancel door (`engine.py:145`) and the unguarded default mail (`A/cli.py:48`). Both must sit behind INV-EFFECT, not replace it.
## 9. Biggest unregistered risk: the recorded trail says a human approved what a script approved (R-58)
The scripting itself was noted by haiku (REPORT:71) and is disclosed in `demo_script.md:12`. The register dropped it, and no worker noted that the trail labels these approvals `human:`.
- **What happens.** The connected demo seeds the RFQ and follow-up approvals through a helper that posts `resolved_by="alpha-reviewer"`. Core records `actor="human:alpha-reviewer"` (`H/core.py:450`). The same agent bearer created those jobs.
- **Why it matters.**
  - A judge who opens `replay_audit_trace` or the event log sees "human" approvals that happened with no human in the loop. That is a "misstates what it did" failure in the Trust category (20 points), found in our own showcase DB.
  - It also becomes the very scene the mandatory video shows.
- **Fix.**
  - Label scripted resolutions `actor=script:seed_alpha`.
  - Have a person approve live on camera through the UI with the approver credential.
  - Verify with `SELECT actor, COUNT(*) FROM event_log WHERE event_type='HITL_RESOLVED' GROUP BY 1` on the recorded DB before filming.
