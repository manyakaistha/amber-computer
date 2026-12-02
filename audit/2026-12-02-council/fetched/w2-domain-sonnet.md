# w2-domain-sonnet: procurement and submittals audit (PM / procurement-lead view)

Run: 2026-12-02-council. Base: `82185471c92ea1f53f9057bdf0f4b59c9d9041bd`, re-verified with `git rev-parse HEAD`. Audit only; nothing implemented.
Line numbers come from per-file `grep -n`. Experiments are in `experiment.py`, `experiment2.py` and `experiment3.py` with `.out` files beside them. They are in-process Python on hand-built ParsedDocuments and the deterministic extractors only, with no servers or LLM. Database reads used `sqlite3 -readonly` on `var/audit-w1/demo-b`.

Labels: `CD` confirmed defect, `MF` missing feature, `DR` design risk, `UH` untested hypothesis. Each finding gives a requirement, the current code, status, class and severity, evidence, consequence, remedy, acceptance test and uncertainty.

## Verdict in six lines

1. The deterministic spine is strong. Cited line items, owner-sheet allowances, exclusion sweep, Monte Carlo that includes the submittal cycle, ledgered sends, and an approval gate before the PO draft are all real.
2. The PO draft is not a PM-safe artifact. Its amount is the leveled total, which includes owner-side plug allowances, so it overpays the vendor. Its terms are empty, and nothing ties it to `order_by_date` (P1, P2).
3. Specialist escalations (vendor arithmetic discrepancy, incomplete scope, low confidence) are computed and then dropped by the harness. The PM only ever sees `IRREVERSIBLE_ACTION` tickets (P3).
4. Challenge 1.1 is half built. It selects late submittals and sends approved chasers, but it never processes a reply, never updates the log, and never reports schedule risk. The log is unchanged after the run (S2 to S5).
5. A natural-language request cannot start either flow as typed. A late-submittal job needs `package_id`, `spec_section` and an uploaded as-of artifact. A procurement job also needs uploaded context.
6. Parser edges fail silently on cents, credit lines, unnumbered spec clauses and non-week lead times. A PM would find these on the first real vendor quote (P8, P9).

---

## A. PROCUREMENT

### A1. Commercial scope in leveling (apples to apples?)

What is leveled: 5 scope items (`freight_to_jobsite`, `rigging_offload_set`, `seismic_cert_anchoring`, `factory_witness_test`, `startup_field_service`).
- They are named in the uploaded `procurement_context.scope_items` (`outbound.py:215-231`) and keyworded in `scope.py:25-31`.
- Vendor lines are summed in `level.py:55`. Excluded or missing items get the owner's cited Leveling Allowance (`level.py:63-70`), so `leveled_total = line_sum + adders` (`level.py:85`).
- An item with no allowance, or an AMBIGUOUS item, drops the vendor as INCOMPLETE (`level.py:73-84`).
- This is the right design for scope gaps. Adders are cited, never guessed, and the line-item sum is used rather than the printed total. The demo shows it working: V-A $1,182,400 plus $122,300 of adders gives $1,304,700.

| Term | Handled? | Evidence |
|---|---|---|
| Exclusions, line-item or footnote | Yes for the 5 scope items | `scope.py:14-23` cues. Experiment: a footnote exclusion plus a `$0` freight line gives AMBIGUOUS, a safe stop. |
| FOB / freight | Yes, via the freight item | `scope.py:19-23` treats "FOB factory" as an exclusion cue. |
| Startup, commissioning | Yes, as a scope item | `scope.py:30` |
| Clarifications | Only if the text matches a cue | `scope.py:14` |
| Alternates and adders ("Alternate 1: add $50,000") | **No.** Silently ignored. | `experiment.out` §4: lines and total unchanged, no warning. |
| Taxes | **No** | No hits in `servers/` or `packages/`. Fixture p.14 says "taxes shown separately" (`generate_docs.py:469`). |
| Escalation (copper clause) | **No** | `generate_docs.py:488-494` plants a 5% LME clause as `trap="escalation:copper"`. No consumer exists; the bid tab shows V-A as a firm price. |
| Payment terms, retainage | **No** | Fixture says "net 30 with milestone billing" (`generate_docs.py:443`). Not extracted. |
| Quote validity vs award date | **No** | See P6. |
| Warranty | Only as a spec parameter (`requirements.py:28`, MINOR plus a note for the EOR). Not leveled and not priced. |
| Spare parts, training | **No** | Only an unrelated schedule task `PR-TRAIN`. |

### P1. PO draft amount is the leveled total, not the vendor's price (CD, S1, status broken)
- **PM outcome:** the PO commits to the vendor what the vendor quoted.
- **Code:** `outbound.py:430` sends `amount_usd = approval["recommended_total_usd"]`, which is `leveled_total` (`outbound.py:384-388`) and so includes owner estimating plugs. `outbound.py:431` sets `"terms": {}`.
- **Evidence:** `purchase_orders` in demo-b has `PO-DC02-000123 | V-B | 1318350 | {} | DRAFT`. V-B Rev B's line sum and printed total are 1,294,350. The $24,000 difference is the owner's rigging allowance, for scope V-B explicitly excludes (`Clarifications!B12`). Reproduce with `sqlite3 -readonly var/audit-w1/demo-b/erp.db 'select * from purchase_orders'`.
- **Consequence:** the PO overpays V-B by $24k, or the PM has to correct it by hand. The ticket question ("a purchase order draft for V-B at USD 1,318,350?") reads like the vendor price.
- **Remedy:** carry `vendor_price`, `leveled_total` and `owner_adders[]` separately. The PO amount is the vendor price, and the owner adders go to the budget or commitment record.
- **Acceptance:** for a quote with exclusions, `PO.amount_usd == printed_total` and the ticket shows both numbers.
- **Uncertainty:** low.

### A2. Budget
- `budget_cap_usd` is a goal constraint (`procure_package.yaml:3,91`; demo goal_spec 1,450,000). It is compared against the **adjusted** `leveled_total`, not the base bid, in two places.
  - `level.py:98-99` only emits an `OVER_BUDGET_CAP` warning.
  - `Recommend` makes a vendor ineligible with `over_cap` (`outbound.py:358,378-379`).
- If no cap is supplied, the cap is None and nothing is enforced at the recommend step.
- The ERP does enforce `amount > budget_usd - committed_usd` at `store.py:245-247` (`BUDGET_EXCEEDED`). But `committed_usd` is never written by any code (`grep committed_usd`: only reads), so a second PO draft on the same line would see the same headroom. The ERP `get_budget` tool is never called by a template.
- `budget_alert_ratio` (default 0.9, `models/tools.py:106`) is never used by the harness. The demo award sits at 0.9092 of cap (`pct_of_budget_cap`) with no `BUDGET_THRESHOLD` ticket, and that trigger type has no raise site.
- Class: DR/MF, S2.

### A3. Dates

**P2. `order_by_date` is parsed and never enforced (MF, S1, absent).**
- `order_by_date` exists in the goal schema (`goals.py:16`, `tools.schema.json:76`) and in the fixture (2027-03-15), but it appears nowhere else. `grep order_by_date` over `packages/ apps/ servers/ config/` hits only `goals.py` and the schemas. The template params (`procure_package.yaml:3`) do not include it.
- The forecast uses `award_date` from the uploaded procurement context (`outbound.py:226,317`; the fixture sets 2027-01-11), not the order-by date.
- **Experiment** (`experiment3.out`): moving the award to the PM's own deadline, 2027-03-15, flips every vendor to infeasible against the 2027-12-01 need date.

| Vendor | P80 with award 2027-01-11 | P80 with award 2027-03-15 | float at P80 |
|---|---|---|---|
| V-A | 2027-12-13 | 2028-02-14 | -75 d |
| V-B | 2027-10-18 | 2027-12-20 | -19 d |
| V-C | 2027-11-12 | 2028-01-09 | -39 d |

- V-C's fixed-ship condition requires approved submittals by 2027-03-05, which is before the order-by date.
- **Consequence:** "ordered by 2027-03-15" cannot be verified. The recommendation silently assumes an award 9 weeks earlier. A PM would not know V-B only works if the award happens by about mid-January.
- **Remedy:** make `order_by_date` a template param. Check `award_date <= order_by_date`. Re-forecast at `order_by_date` and show the latest-award-date per vendor ("V-B holds the 12-01 need date if awarded by about 2027-02-xx").
- **Acceptance:** setting `order_by_date` after the latest feasible award flips the recommendation to NONE, with a reason.
- **Uncertainty:** the latest-award date needs a search over the existing `forecast()` (cheap).

**Required-on-site vs P80, with the submittal cycle: implemented** (`outbound.py:376-377`, `montecarlo.py:97-102`).
- `approval = vendor_submittal_prep + ae_review + Bernoulli(resubmittal) * cycle` is added to manufacturing and transit. P80 is compared to `need` as an ISO-date string.
- Limits (DR, S2):
  - The submittal-cycle parameters are fixture constants (`scenario_alpha.json schedule_model`: prep 2/3/5 wk, A/E 2 wk, 35% resubmit). They do not come from the ERP submittal log or the schedule's `PR-SWGR-2A-SUB/REV` (21+14 d, `network.py:21-22`).
  - `_forecast` never passes `model_ref`, so the model is always `scenario_alpha` (`model.py:18`). A vendor outside the fixture is refused with `NOT_FOUND` (`server.py:71`).

**P9. Lead-time grammar and forecaster do not agree (CD, S2).**
- The parser emits bases `ARO`, `UNSTATED` and `FIXED_SHIP_DATE` (`lead_time.py:50-57`). `_check_lead` accepts only two (`server.py:33-48`).
- `experiment3.out`: `UNSTATED`, `ARO` and `FIXED_SHIP_DATE` are all REJECTED with `INVALID_INPUT`. `experiment.out` §5: "Lead time: 40 weeks" parses as `UNSTATED`, and "9 months", "12-14 months" and "260 days ARO" return None.
- `INVALID_INPUT` is non-retryable (`engine.py:310-312`), so the `schedule_risk:<vendor>` node FAILs and `recommend` never runs. The job is stuck FAILED or WAITING with no ticket (`events.py:derive_job_status`).
- **Remedy:** map `ARO` to a documented assumption, or raise a MISSING_DATA ticket asking the vendor to clarify. Parse months and days.
- **Acceptance:** a quote saying "40 weeks ARO" yields a forecast or a ticket, never a dead job.

**Infeasible for all vendors (P5, DR, S2; code trace, UH for runtime).**
- `Recommend` returns `recommended_vendor=None` (`outbound.py:382-384`). `ApproveAward` then raises `INVALID_INPUT "no eligible vendor to approve"` (`outbound.py:403`), a non-retryable node failure and job FAILED. No ticket is raised.
- The decision data exists (verdict reasons, `float_at_p80_days`, mitigation list), but `mitigations` is never read by the harness or UI code (`grep mitigation`: schema only).
- `experiment3.out` (need 2027-06-01): all three vendors infeasible by -139 to -195 days, with 3 or 4 mitigations each (A/E 1-week review, early submittal release, slot reservation, expedited transit).
- **Remedy:** an "all infeasible" HITL option set ("accept latest P80 with vendor X / expedite / relax need / re-RFQ") with mitigations and days saved.

### A4. End state: PO DRAFT
- `po_draft` is the last node (`procure_package.yaml:103`). `create_po_draft` has `mode=DRAFT` only, and the ERP has no tool that issues a PO (`mcp_erp/README.md:4`). With a human-approval policy, DRAFT is the correct stopping point for money. Awarding a PM-approved draft in the ERP stays a human click.
- **P10 (MF, S2):** the job reports SUCCEEDED at that point, and the PM's goal ("get it ordered") is not met. "Ordered" would need:
  1. a PO issue step behind a second approval, carrying vendor, price, terms, `required_on_site_date` and the quote revision;
  2. an order acknowledgment from the vendor (a `vendor_email` wait: ack, confirmed ship date, submittal due date);
  3. a first-submittal request and log entry;
  4. a delivery-tracking milestone or reminder trail.
- The PO draft today has `terms {}`, no quote ref, no lead time and no need date (`outbound.py:431`).
- The award approval has two options (approve/reject). It carries `proposed_diff = rec` with `verdicts[]` of reason codes (`outbound.py:404-412`), `citation_ids=[]` and `context_ref=NULL` (demo `hitl_requests`).
- **P4 (DR, S2).** The ticket lacks:
  - cited adders and exclusions;
  - what changed in Rev B (the `diff_revisions` tool exists but is unused);
  - P80 dates and `p_on_time` for the recommended vendor;
  - mitigations;
  - the 0.909 budget ratio against the 0.9 alert;
  - quote validity.
- The Mission Control Citations tab links `award_packet` (`panels/Citations.tsx:12`) and `reports.py` builds it with cited bid tab and risk, so the evidence exists elsewhere. I did not trace whether the HITL panel surfaces that evidence at the point of signing (UH). A PM signing from the ticket sees only vendor, rev, total and reason codes such as `critical_non_compliance:R-02`.
- **P3 (CD, S1). Specialist escalations are dropped.**
  - `level_bids` returns `hitl` reasons (`level.py:107-109`: MISSING_DATA, LOW_CONFIDENCE, VENDOR_ARITHMETIC_DISCREPANCY) and status `NEEDS_HUMAN`. `extract_quote` does the same for money disagreements.
  - The harness reads only `env["result"]` (`outbound.py:17` `_ok` and `outbound.py:141-153`). `grep -rn "NEEDS_HUMAN"` over `packages/amber_harness` finds nothing; the only hit is `apps/amberd/src/amberd/server.py:104` (steering).
  - Demo: V-A has a $54,000 arithmetic delta, and all 4 tickets are `IRREVERSIBLE_ACTION`. The delta shows up only as a `report` flag.
  - Vendors dropped as INCOMPLETE leave `bid_tab`, and `Recommend` iterates `bid_tab` (`outbound.py:360`), so they never appear in `verdicts` for the PM.
  - **Remedy:** convert `ToolOutcome.hitl` into `ctx.ask_human`, with blocking reasons gating the downstream nodes. Include excluded vendors in the verdicts.
  - **Acceptance:** replaying the demo creates a VENDOR_ARITHMETIC_DISCREPANCY ticket for V-A before the award ticket.

### A5. Changed-input experiments (real outputs)

`experiment.out` and `experiment2.out`:

| Input | Output | Verdict |
|---|---|---|
| `parse_money("$1,234,567.89")` | `None` (refuses, by design; `money.py:34-35`) | Safe at the function. The caller drops the row. |
| A line "$4,500.25" with a whole-dollar total | The line vanishes: `lines=[1,000,000]`, printed 1,004,500, **no warning** (`table_extractor.py:95-96` "repeated header" path). | P8a CD S2. Leveled on a short sum, with the delta flagged MEDIUM only (and see P3). |
| `"USD 1.2M"`, `"1.2M"`, `"$1.2 million"` | `None`, row silently skipped | Same. A quote in $M is read as having no lines. |
| `"($12,000)"` or `"-$12,000"` as a discount line | **`12000` (sign lost)**; line sum 1,012,000 vs printed 988,000 | P8b CD S2. A credit is read as a charge, which overstates by $24k. The delta is surfaced only as a MEDIUM, non-blocking flag. |
| `"$ 1 234 567"`, `"$1,2OO,000"` | `1` and `12` | Garbage in, garbage out; OCR typos are plausible. |
| Total line `Total $1,234,567.89` or `Total USD 1.2M` | `TOTAL_LINE` no match (`table_extractor.py:28`), so NOT_FOUND "printed total" (MISSING_DATA) | Fails stop, which is fine. |
| Line-item exclusion in a table row ("Freight - EXCLUDED, $0") with a footnote | AMBIGUOUS, so vendor INCOMPLETE and blocking | Good fail-safe. |
| Footnote only ("Freight to jobsite by others") with no priced line | EXCLUDED, so the allowance applies | Good. |
| "Optional startup at additional cost" | `startup_field_service` EXCLUDED | Good. |
| "Alternate 1: add $50,000 ..." | Ignored, no warning | P6 MF. |
| Escalation, tax, validity, payment text | Ignored, no warning | P6 MF. |
| Spec line without `1.5.A`-style numbering ("Interrupting rating: ...", "A. Bus ampacity ...", `2.1(a)`, prose) | **`requirements=0`, `unmapped=[]`, no warning** (`requirements.py:31,93`: non-matching lines are skipped without an `unmapped` entry) | P8c CD, S1. See below. |
| Numbered `1.5.A ... [R-02]` | R-02 interrupting >=100 critical; R-10 warranty | Works. |

- **P8c consequence (inferred from code, not executed end to end).** `check_compliance_impl` iterates `reqs` and has no empty-list guard (`check.py:162`, the loop over `reqs`), so zero requirements yield zero findings. `Recommend` marks vendors eligible when no finding is CRITICAL (`outbound.py:381`), so a differently formatted spec makes every bid vacuously compliant. Real CSI specs often use `A.` / `1.` outline numbering rather than `2.2.B.`. The live Claude extractor (`AMBER_SPEC_EXTRACTOR=claude`) is the intended alternative but is off by default.
- **Remedy:** fail with MISSING_DATA when 0 requirements are extracted. List every non-matching clause-shaped line in `unmapped`. Add a count to the report.

### A6. Fixture realism
- Spec 26 23 00 "Low-Voltage Switchgear" is the correct MasterFormat title. The parameters are plausible: 480 V, 5000 A, UL 1558 / ANSI C37.20.1, 100 kAIC, drawout LSIG breakers, copper bus, ERMS, IBC seismic.
- Prices of about $1.1M to $1.33M and a $1.45M cap are plausible for a 5000 A main-tie-feeder lineup.
- Vendors are generic and marked "(SYNTHETIC)": Northline, Meridian, Cobalt and Ridgeway. No real manufacturer or model number is invented. The only brand mention is a regex comment in `guard.py:13`.
- Fixture lead times of 28-38 weeks ARO after approved submittals sit **below** public 2025-26 figures, and the blueprint concedes this (`IMPLEMENTATION_BLUEPRINT.md:59`). Public figures I found:
  - [Oct 2025 whitepaper](https://ecmweb.com/whitepapers/whitepaper/55318991/single-source-procurement-saves-time-and-money-for-hyperscale-data-center-projects): MV/LV gear averages over 60 weeks.
  - [Gigaenergy](https://www.gigaenergy.com/blog/lead-time-delays-for-data-centers): a survey average of 44 weeks, with early-2026 standard switchboards near 52 weeks and power-breaker switchboards over 84 weeks.
  - [Tech Energy America](https://www.techenergyamerica.com/blog/ul-switchgear-lead-times): a seller's 16-26 weeks for custom 480 V, undated.
  - No source is authoritative. A procurement judge will likely see 28-38 weeks as optimistic. It is a framing risk rather than a defect.
- **P6 fixture-internal finding (DR, S2).** V-A's quote is valid "30 days" (`scenario_alpha.json`), dated about 2026-12-06 (sim day 5 after the 12-01 RFQ issue), so it expires about 2027-01-05. `planned_award_date` is 2027-01-11. No code compares validity to award. V-B Rev B and V-C have 60/90 days. This is the sort of trap a PM expects the tool to flag.
- The RFQ body is `"Please submit your quotation for {objective}."` (`procure_package.yaml:47-55`). It has no due date, spec reference, scope list, validity request or alternates request, so vendors are not asked for the data the leveler never reads. I did not check the sandbox attachments.

---

## B. SUBMITTALS

### S1. "More than a week late": clock and field
- **Field:** the ERP `submittals.due_date` (one column, `connectors.sql:79`). Late means `due_date < as_of - overdue_days` (`submittals.py:14-26`), which is strictly greater than N days. Boundary tests exist (the decoy "Nameplate schedule" is exactly 7 days and is excluded).
- **Clock:** none. The wall clock is deliberately unused. `as_of_date` and `overdue_days` come from an uploaded `submittal_context` JSON (`submittal_nodes.py:23-40`; template `chase_late_submittals.yaml:27-34`).
- **Closed:** only `APPROVED` and `APPROVED_AS_NOTED` (`submittals.py:11`). `REVISE_RESUBMIT`, `REJECTED` and `IN_REVIEW` are all counted late, grouped by the party holding the ball.
- **P-S1 (MF/CD, S1).** The phrase "more than a week" is never parsed. The goal text is stored as `objective` only (`goals.py:44-54`). The w1 probe shows `create_procurement_job("Chase every submittal more than a week late")` creates a job with `unresolved_fields:["package_id","spec_section"]` and zero tickets (`w1-exec/REPORT.md:99,109`).
  - Even with those two fields supplied, the `await_context` node blocks forever until someone uploads the JSON. The demo and e2e tests do this (`evals/test_job2_late_submittals_e2e.py:64-70`).
  - **Remedy:** parse "N days/weeks" into `overdue_days`. Default `as_of_date` to today in the project time zone, with an explicit override recorded in the log. Resolve `package_id` and `spec_section` from the ERP or open a MISSING_DATA ticket.
  - **Acceptance:** the verbatim 1.1 sentence reaches the approval ticket without any upload.
- **DR, S3:** a single `due_date` means "late" can refer to the vendor's submission due date or to the reviewer's return date. Items `IN_REVIEW` with the A/E are chased against the same date.

### S2. Chaser content (partial, S2)
Sample (demo-b, `mail.db`, V-A): 3 items, each with id, spec, title, status, due date and "N days overdue", then "Please reply with the current status and a committed date for each item." Good: it is specific per item and the content is deterministic.

Gaps for a vendor to act on:
- It says "awaiting V-A" (an internal vendor id) and gives no project name, sender or signature.
- The sentence "Spec 26 23 00 items gate package SWG-480V-DC02: schedule task PR-SWGR-2A-DLV must finish by 2027-12-01" (`submittals.py:75-78`) is keyed on a spec-section match, not on any link from the submittal to a schedule task or float. It is true for shop drawings and overstated for "Warranty and O&M documentation". It exposes an internal P6 code to the vendor.
- It asks for a "committed date" but the log has nowhere to record one (S3).
- There is no reply instruction or thread reference, no escalation language, and no tiering for repeat chasing.
- The Owner, Architect, Engineer and GC get the same template (4 of the 5 chasers).

### S3. Reply processing: no path exists (MF, S1, absent)
Evidence:
- The chase template ends `chase -> report` (`chase_late_submittals.yaml:43-50`) with no `wait.event` for replies.
- `list_inbound` has no caller outside the mail server and the sim (`grep`: none in `packages/ apps/ scripts/`). amberd has no polling.
- `vendor_email` events are consumed only by procurement `await_quote` (`procure_package.yaml:56-62`) and are injected by the seed scripts.
- `update_submittal` cannot be reached from a template:
  - `McpCall` forbids it (`outbound.py:206` "requires a ledgered node").
  - The `McpErpConnector` allows only `create_po_draft` and `void_po` (`outbound.py:78`).
  - So even a `ctx.side_effect("erp","update_submittal")` node would be refused with `INVALID_INPUT`.
- The ERP patch is limited to `status`, `ball_in_court` and `last_activity_at` (`store.py:31`). There is no committed-date, revised-due or comment column.
- Demo: `mail_inbound` has 0 rows, `submittal_drafts` has 0 rows, and all 40 `submittals` rows are identical before and after (w1-exec REPORT.md:45,54). The job reached SUCCEEDED right after sending.
- Consequence: "update the log as vendors reply" is not delivered. This is the core of 1.1.

Minimal reply processing (smallest set that closes the gap):
1. **Ingest.** Poll `list_inbound(since_cursor)` in amberd, or run a node that waits on `vendor_email` with `thread_id` equal to the chaser's `Message-ID`. Add a per-chaser timeout (`wake_at`, for example 3 business days).
2. **Parse.** A deterministic matcher over the submittal ids quoted in the email (they are in the body). Extract a status keyword (submitted, resubmitted, approved), an ISO or US date and any attachment. Anything unmatched or ambiguous opens a LOW_CONFIDENCE ticket.
3. **Propose.** A `submittals.apply` node writes `update_submittal(mode=DRAFT)` patches. The PM approves the diff, then the same patches go through at `mode=COMMIT`.
4. **Schema.** Add `committed_date`, `last_chased_at` and `chase_count` to the submittals table and to `PATCHABLE_COLUMNS`. Allow `update_submittal` in `McpErpConnector.act`.
5. **Loop or close.** If anything is still open, re-chase after N days or escalate.
- **Acceptance:** a scripted vendor reply for V-A shop drawings ("resubmitted 2027-03-02, review due 03-12") changes the row (`status`, `last_activity_at`, `committed_date`) after approval, and the final report lists "replied / no reply / escalated".
- **Uncertainty:** the e2e proof for ledger idempotency of `update_submittal` exists in `evals/test_connectors_http_ledger.py`, but only through the connector tests.

### S4. Schedule exposure: not reported (MF, S1, absent)
- The report node returns counts, parties, ids and `needs_manual_routing` (`submittal_nodes.py:138-150`). The demo report is `{as_of_date, cutoff, emails: 5, late_count: 9, parties: [...], submittal_ids: [...]}` with no risk field.
- `need_date` is fetched but used only for the one gating sentence (`submittal_nodes.py:73-75`). The tools that would answer the question exist and are unused by this job: `mcp_schedule_risk.impact_on_successors` and `critical_path` (`server.py:90,97`), and `mcp-schedule.get_task`.
- The schedule network has `PR-SWGR-2A-SUB`, `-REV`, `-MFG` and `-DLV` on the critical path (`network.py:22-28,92`). Nothing links a submittal row to a task code. There is no submittal-to-task map, required-by date or float in the log.
- **Remedy:** add `schedule_task` (and a required-return date) to each submittal. For every late item, compute days late, forecast finish (`impact_on_successors`) and float consumed. Report a ranked list: "26 23 00-002 switchgear shop drawings (V-A, 12 d late) pushes PR-SWGR-2A-REV and consumes about X d of 0 d float on the critical path". Add an at-risk flag with a reason.
- **Acceptance:** the report names the at-risk submittals, each with task code, float and date delta, and says explicitly "no schedule impact" for the rest.
- **Uncertainty:** the demo seed has no mapping, so the first step is data design.

### S5. Chasing does not leave a trace in the log (MF, S2)
Sending never stamps `last_activity_at` or a chase counter. A second weekly run sends the same text again (idempotency is per message) with no memory of the first chase, so there is no escalation.

### S6. Closure: when is a chase job "done"?
Today: SUCCEEDED when the emails are sent. For a PM, done should mean one of these holds per submittal, and the job holds a state per item:

| Predicate | Meaning |
|---|---|
| CLOSED | Status is APPROVED or APPROVED_AS_NOTED in the log. |
| RECOVERED | A reply gave a committed date, the log is updated, and the date is on or before the schedule need date minus review time. |
| ESCALATED | Past K chasers or past the no-reply timeout with schedule exposure. This is a human-owned item with a ticket. |
| STALE-REPLY | A reply arrived but could not be parsed. This is a ticket. |
| NO-IMPACT | Late, but float-consuming days are 0 against all successors, with the check date recorded. |

The job reaches a terminal state when no item is open without an owner and a next-check date. Otherwise it parks in WAITING_EXTERNAL with a timer, and the report separates "closed, committed, escalated, silent" lists. SUCCEEDED while any item is silent is misleading.

---

## C. TOP 5 EACH

### "A PM would not trust or use this tomorrow because..."
1. **The PO draft overpays and has no terms** (P1: amount 1,318,350 vs the vendor's 1,294,350; terms `{}`).
2. **The 1.1 loop stops at "email sent"** (S3, S5: no reply path, 0 log changes, 0 inbound mail, `update_submittal` blocked in the harness).
3. **It cannot say which late submittals threaten the schedule** (S4: the report is counts and ids, with the explicit success criterion missing).
4. **Warnings that matter never reach me** (P3: arithmetic delta, incomplete scope and critical flags dropped by the harness; I sign from reason codes with no citations; P4).
5. **My own deadline ("ordered by 2027-03-15") is not checked** (P2: the same data is feasible at a 2027-01-11 award and infeasible at 03-15), and a quote format change (cents, credits, unnumbered spec, "12 months") fails silently or kills the job (P8, P9).

### "A PM would love this because..."
1. **Every number is cited and recomputed in Python** (bid tab with 19 citations, line-item sum used over the printed total, allowances from a cited sheet: `level.py:55-85`, demo bid tab).
2. **It catches the traps a human misses:** the `65 kAIC` buried in the data sheet, the footnote exclusions, the transposed vendor total (V-A -$54k) and the Rev B flip with an automatic re-recommendation.
3. **Forecasts are honest about risk.** P80, P(on time) and float days include the submittal cycle, with mitigations and days saved available (`montecarlo.py:97-182`).
4. **Safe by construction.** The ERP has no tool to issue a PO. Every send goes through an idempotency ledger, so crash-replay gives no double email or PO. Chaser recipients come only from ERP records, and the exact email text is shown for approval.
5. **Selection of late items is deterministic and testable.** The as-of date is explicit, the boundary is strict, ball-in-court grouping is correct, and there is an oracle test (9 of 40, 5 parties). The email is specific per item.
