# COUNCIL-pm: senior construction PM / procurement lead

Lens: would I act on this agent's output tomorrow? Base `82185471`. Read-only. Code re-verified by grep and sed; the other evidence comes from the worker reports I cite.
I read the brief, the register, hydrogen-fit, web-haiku, w2-domain-sonnet, the two planner sections, and `w25-exec/logs/x1.log`.

## 1. Challenges to the register

**R-10 (wrong PO amount): confirmed, and the register understates it.**
- `outbound.py:386` sets `recommended_total_usd = best["leveled_total"]`.
- `outbound.py:407` asks the human "Create a purchase order draft for V-B at USD 1,318,350?"
- `outbound.py:430-431` posts the same amount with `"terms": {}`.
- The demo-b row is `PO-DC02-000123 | V-B | 1318350 | {} | DRAFT`, against V-B's own printed total of 1,294,350 (domain P1).
- The wrong figure appears on the ticket the approver signs, not only in the ERP row. The ticket is the artifact on camera in the video. It also has no quote ref, no need date and no lead time.
- Keep it S1. It is the cheapest S1 to fix and the most embarrassing to leave.

**R-11 (`order_by_date`): confirmed.** `grep order_by_date` over packages, apps, servers and config hits only `goals.py:16,26` and `models/tools.py:125`.
- The understated part: the recommendation silently assumes a 2027-01-11 award, nine weeks before the PM's own 2027-03-15 deadline.
- At the real deadline every vendor misses the need date: V-B P80 is 2027-12-20, and 2027-12-01 is the need date (domain experiment3).
- A PM would approve a vendor on a schedule claim that is false under their own constraint.
- S1 stays.

**R-22 (dropped escalations): confirmed.** `outbound.py:17-23` `_ok()` returns `env["result"]` only. `grep NEEDS_HUMAN` over `packages/amber_harness` has no hit.
- Add: vendors dropped as INCOMPLETE leave `bid_tab`, and `Recommend` iterates `bid_tab`, so they never reach `verdicts`. A silent vendor drop is as bad as the dropped ticket.
- This also directly falsifies challenge 1.2's own criterion: "disagreements between specialists are caught instead of passed on".

**R-15 and R-43 are duplicates.** Both say the award ticket has no evidence at the point of signing (`citation_ids=[]`, `context_ref=NULL`). Merge them as one S1 (value).
- R-29 (generic approval binds `sha256("{}")`) is the same family. Treat R-15, R-29 and R-43 as one theme, "approval view", not three findings.

**R-07, R-17 and R-19 are one finding: "the chase has no closure".**
- R-07: SUCCEEDED after sends.
- R-17: no reply path.
- R-19: the log is untouched, so a rerun repeats the chaser.
- Separately, R-07 applies to the procurement flow too: SUCCEEDED means "PO DRAFT exists", not "the PO is correct".
- R-18 (schedule exposure) stays separate. It is the other half of the 1.1 example sentence.

**R-14 should be split, because the severities differ.**
- Unnumbered spec clauses give `requirements=0`, no warning, and every bid vacuously compliant (domain P8c, `check.py:162`, no empty guard). That is S1, because the PM signs "compliant" on nothing.
- Cents dropped and credits read as positive (domain exp1-2) are silent money errors of $24k scale. That is S2 and nobody notices.
- "40 weeks" → UNSTATED → a dead node is S2. It fails loudly, but with no ticket (see R-02).

**R-16 (ends at PO DRAFT) is overstated as a defect.** A PM does not want the agent issuing a PO (domain A4: the ERP has no issue tool, and DRAFT is the correct stopping point for money).
- The real defect is R-07, the SUCCEEDED label. Downgrade R-16 to S3 and fix the wording: "PO drafted for human release".
- Do not build PO issue or delivery tracking.

**R-25 (invented vendor): keep it pending, and re-grade it.**
- The "invented" vendor is one a caller typed into `vendor_pool`. The agent did not make it up.
- To a PM that is a caller error with a missing directory check, which is S2.
- It stays S1 only as a judge-facing claim, because deck slide 5 says "never contacted" and the rules say fabrication is "heavily penalized".
- X1 is not yet evidence over HTTP. `w25-exec/logs/x1.log` shows the first attempt rejected: `INVALID_INPUT ... 'objective' is a required property (at /goal_overrides)`. The probe then crashed on exit.
- The cheap fix is directory-membership validation at job creation, plus rewording slide 5.

**R-28: S2 now.** See D3.

**Missing from the register:**
1. **M-1 (S2): the RFQ body asks for none of what the leveler needs.** `procure_package.yaml:47-55` sends "Please submit your quotation for {objective}." There is no due date, scope list, validity, alternates or terms request (domain A6). Quotes then lack the data the PM must compare.
2. **M-2 (S2): quote validity is split from R-13.** V-A's quote expires about 2027-01-05, before the planned 2027-01-11 award. This is a planted trap, and a procurement judge will probe it. Nothing compares validity to award (domain P6).
3. **M-3 (S2): the chaser email states something false to a third party.** `submittals.py:75-78` says "Spec 26 23 00 items gate package ... PR-SWGR-2A-DLV must finish by ...". That is a spec-section match, not a link, so it is wrong for "Warranty and O&M documentation". It also exposes an internal P6 code and "awaiting V-A" (domain S2). Raise R-21 from S3 to S2 because it goes outside the company.
4. **M-4 (S3, credibility): fixture lead times are 28-38 weeks.** Public 2025-26 figures are 44-60+ weeks (domain A6). A data-center procurement judge will read that as naive. Add one sentence in the deck: "synthetic; real lead times are longer".
5. **M-5 (S2): "all vendors infeasible" kills the job with no ticket** (`outbound.py:403` raises INVALID_INPUT). The mitigations the specialist computed are never read. R-06 covers only "no eligible vendor"; this is the schedule-infeasible case and the PM-facing one.

## 2. Positions on the open disagreements

**D1: declare 1.3.**
- The PM-trust story is "never twice, resumes, leaves a trail". That is the only part with strong runtime evidence (P-01: SIGKILL at both ledger windows gives exactly 1 message; `STALE_NONCE`; Rev B selective invalidation).
- 1.2's own "Good" sentence fails today on R-22. After the R-22 fix it becomes a supporting story rather than the headline.
- 1.1 fails its own sentence on R-01, R-03 and R-17.
- Re-declaring 1.2 after the fix is acceptable. The discriminating test is on the register (see D2).
- **Settling observation:** replay the demo and run the challenge's own "Good" sentence as a checklist.
  - 1.3: Rev B arrives, the old ticket returns STALE_NONCE, there is 1 send per key, the job survives kill -9.
  - 1.2: a VENDOR_ARITHMETIC_DISCREPANCY ticket for V-A appears before the award ticket. This fails today.
  - Declare whichever challenge's checklist passes on DB rows.
- **Switchgear award vs submittal chase:** the corrected award packet is the more valuable outcome per day of work.
  - It is a $1.3M irreversible decision, 80% built, and the fixes are about a day (P1, P3, P2).
  - The submittal chase is more frequent but still needs 2-3 days: schema, polling, parser, schedule link.
  - The closed-loop chase is the more valuable outcome per PM-hour once built. Do both, in this order.

**D2: build order.**
1. Human blockers run in parallel from hour 0: repo public, team names, video booking (R-48, R-49, R-50).
2. Correctness of the flagship: PO amount, escalation tickets, `order_by_date`, ticket context. About 1 day.
3. A thin reply loop with schedule exposure for the submittal chase. About 2 days.
4. The effect gate comes only if there is time. A catalog planner is a non-goal.
- **Code freeze Fri Dec 4 18:00.** Record the video only after it.
- **Discriminator:** after step 2, re-run the demo and read `purchase_orders`, `hitl_requests` and the award ticket. If the PO equals the vendor's printed total and the ticket carries cited adders, step 3 starts.

**D3: R-28 is S2 now.**
- No shipped template has an ungated send or commit. Domain verified the exact email text is shown for approval, and `po_draft` follows `approve_award`.
- It becomes S1 only if we show generated plans, which we should not do.
- **Cheap and valuable:** add a static lint over `config/templates/*.yaml`. Every node with `email.send`, `submittals.chase` or `erp.*COMMIT` must have a `hitl.approval` ancestor. Add it to the eval suite so the claim is mechanically true.
- **Discriminating experiment:** compile every template and assert the ancestor property. Failure on any template makes it S1.

**D4: proving unfamiliar-job handling without a production key.**
- A PM trusts an honest "I don't have a recipe; the closest is X; I'd need operations Y and Z; shall I ask you?" more than a plausible plan.
- Recommend a deterministic fallback: nearest recipe plus a typed `MISSING_DATA` ticket naming the missing operations. This is the "recipe pick" HITL option, and it also fixes R-02.
- **Predicate:** over a held-out set of 5 prompts the authors never saw, every created job has at least one node or one open ticket within N seconds, and none is left in PLANNING with 0 nodes and 0 tickets.
- **Honest limit:** this proves graceful degradation, not planning. Say so in the deck.

## 3. The five items that must be built or fixed

1. **PO correctness (R-10).** Carry `vendor_price`, `leveled_total` and `owner_adders[]` separately in the award record, and fill PO terms.
   - Predicate: in demo-b, `purchase_orders.amount_usd == 1294350` for V-B Rev B.
   - `terms` JSON contains the quote revision, validity, lead time and need date.
   - The ticket text shows both the vendor price and the leveled total.
2. **Escalations and approval context (R-22, R-15, R-43).** Convert `hitl` blocks into tickets. Add citations, adders, P80/p_on_time and what changed in Rev B to the award ticket.
   - Predicate: a demo replay writes a `hitl_requests` row with a discrepancy type for V-A before the award ticket.
   - The award ticket has `citation_ids` non-empty.
   - INCOMPLETE vendors appear in `verdicts` with a reason.
3. **Enforce `order_by_date` and add an infeasible-award ticket (R-11, M-5, M-2).** Re-forecast at the order-by date, show the latest feasible award date per vendor, and compare quote validity to award.
   - Predicate: `order_by_date=2027-03-15` makes the recommendation NONE with a reason.
   - A feasible date yields a recommendation whose report states the latest award date.
   - An all-infeasible case yields an open ticket with options and no FAILED node.
4. **No silent stall (R-02, R-03).** The verbatim 1.1 sentence must either run or produce a typed ticket.
   - Predicate: after `create_procurement_job` with that sentence, a `hitl_requests` row exists or `plan_nodes > 0` within 5 seconds.
   - Parse "N days/weeks" into `overdue_days`.
   - Never show PLANNING as "Running".
5. **Thin reply loop with schedule exposure (R-17, R-18, R-07, R-19).** Poll or wait on `vendor_email` for the chaser thread. Run a deterministic matcher on the submittal ids and a status/date. Raise a draft update with PM approval, then COMMIT through the ledger. Map submittal to schedule task and float for the at-risk list.
   - Predicate: one scripted V-A reply changes the ERP `submittals` row after approval and creates a `submittal_drafts` row.
   - The final report has `replied`, `silent`, `escalated` and `at_risk` lists, each at-risk item with a task code and float.
   - A rerun does not re-chase closed items.
   - The job is not SUCCEEDED while any item is silent without an owner.

## 4. Three things NOT to build now

1. **A general LLM planner, runtime fan-out or structural replanning (R-01, R-05).** It does not fit before Dec 6 including the video, the key is unverified (RX-3), and a half-working planner creates new S1 findings (R-28, R-25-style invention) that sink the trust score.
2. **PO issue, order acknowledgment or delivery tracking (R-16), plus lease-expiry, RBAC and tenant hardening (R-31, R-34, R-39).** A PM does not want the agent releasing money. Mark these as a documented non-goal. They help neither Accuracy nor Customer value in a demo.
3. **UI job creation and cost-cap enforcement (R-42, R-40).** MCP creation is how Track 01 rules say the agent is called. Spend the time on item 5 instead.
- Also hold back: commercial-term leveling for tax, escalation, payment and alternates (R-13). Add a "terms not leveled" line to the report instead.

## 5. Planner critique, PM view

**w2-generality-sol, minimum catalog planner.** Its candor is the most useful part: "Missing operations for the requested outcome" for open-PO deliveries, RFI and pay-app review (the table at "Unfamiliar job").
- Its own table shows each unfamiliar job needs read and write operations that do not exist. So a planner would produce a plan the PM cannot execute.
- Its risk paragraph is right: a valid plan can omit a clause or bind the wrong recipient. That is an S1 for a PM.
- A 9-file, 13-17-function estimate is not feasible in 4.5 days alongside the video.

**w2-generality-opus §3, smallest defensible design.**
- The 7 node types, validators V1-V7 and an LLM composer are rigorous but too large.
- Steal two ideas only: V6 `complete.check` (a terminal verifier, so SUCCEEDED means the records match; it fixes R-07 for both templates cheaply) and V4 "recipients only from directory bindings" (a cheap guard for R-25).
- Do not build the composer.

**Which unfamiliar job a PM hands over first: expediting open POs for delivery confirmation (sol row 1).**
- It is the same shape as the submittal chase: email vendors, read replies, update a status, escalate silent ones, report schedule risk.
- A PM does it weekly, it has low irreversibility, and it is the first job a PM hands to a junior.
- Pay-app verification is a close second in value, but PMs keep it. Drawing-discrepancy RFIs come third.
- Cheapest honest generality evidence: build item 5 as a record-type-parameterized "chase-and-reconcile" node, with submittals the first config. Run a second config (open POs, a stub list) with no engine change. Config-only reuse is verifiable on DB rows, which a planner claim is not.

## 6. The biggest risk nobody raised

**The video's climax is a number a procurement judge can falsify in 30 seconds, and nothing schedules the fix before recording.**
- The approval ticket shows V-B at USD 1,318,350. V-B's own quote says 1,294,350.
- The deck says "every number cited".
- Judges are construction procurement people who read bid tabs. Once one sees the mismatch, they will distrust every other number, and the Trustworthiness criterion is 20%.
- Every code fix changes the numbers on screen, so any fix after the take means re-recording. The register has no code-freeze date.
- Without one, the fixes and the 5-minute take collide on Dec 5-6, and the likely result is a video that shows the old numbers.
- Set a freeze at Dec 4 18:00, then record, then do only deck and README edits.
- If the PO fix slips, cut the leveled-vs-quoted comparison from the script and show the bid tab only.

## 7. Evidence limits
- Runtime X1-X6 are unobserved by me. The only x1.log I saw shows an input-schema failure, not a result.
- I trusted the domain report for demo-b DB rows and its in-process experiments; I did not re-run them.
- I verified only: `outbound.py:17-23,386,407,430-431`, `goals.py:16,26`, `models/tools.py:125`, and the one-hit `grep order_by_date`.
