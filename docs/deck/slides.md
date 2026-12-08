---
marp: true
theme: default
paginate: true
title: Amber Computer, Kaya AI Grand Challenge Track 01
---

> **SUPERSEDED by `docs/deck/pitch`.** Counts, estimates and the team placeholder in this older Marp deck are historical snapshots (test counts date from 2026-11-24), not the submission's current numbers.

<!-- Most numbers trace to a path named in that slide's speaker notes; numbers marked ESTIMATE or INCONCLUSIVE do not. -->

# 1. Problem: long-lead procurement runs for months

- A 480V low-voltage switchgear package (UL 1558, spec 26 23 00) is bought once per data center phase.
- Fixture lead times (28 to 38 weeks after approved submittals) are synthetic. Our planning band of roughly 30 to 80 weeks for UL 1558 low-voltage switchgear is an assumption, not a cited public statistic.
- The work spans email, scanned and native PDFs, spreadsheets, an enterprise resource planning (ERP) system and a P6 schedule. It runs for weeks.
- A missed required-on-site date (2027-12-01 in our scenario) delays the whole phase.
- Agents that hold state in memory repeat sends and lose context when the process restarts.

<!--
Speaker notes
- Sources: kaya-track01-blueprint/IMPLEMENTATION_BLUEPRINT.md section 1 (premise correction 3) for the 30 to 80 week band. The blueprint marks that band [Inferred] and the fixture lead times as synthetic. It is an assumption, not a public statistic. State that on the call.
- The scenario dates and the 28 to 38 week range come from fixtures/scenario_alpha.json and blueprint section 2.2.
- Say "switchgear" and "required-on-site date" in plain words. Do not claim a dollar cost for a slip. No source in the repo gives one.
-->

---

# 2. What Amber Computer does

```
goal (demo seeds goal_overrides)
   |
   v
YAML template -> DAG of typed nodes --> human approves the communication envelope
   |
   v
specialists over MCP: parse documents, level bids, check compliance, forecast delivery
   |
   v
side effects through an idempotency ledger (email, ERP, vault)
   |
   v
human approves irreversible steps --> award packet + DRAFT purchase order
```

- **We declare Challenge 1.3, work that takes days.** One goal in, one cited award packet out, with the waiting, reminding and escalating done by a durable engine. The agent never issues a purchase order: the DRAFT PO carries V-B's quoted price, $1,294,350. The award ticket shows three figures: vendor price $1,294,350, owner adders $24,000, leveled total $1,318,350.
- Intake is honest, not "any job": both official goal sentences plan, or open per-field MISSING_DATA tickets that compile on the same job. An unknown goal opens one capability-gap ticket. The demo seeds `goal_overrides` and does not compile free text.
- Every external effect needs a single-use receipt from an APPROVED ticket bound to the rendered packet. An ungated plan sends 0 mail and writes 0 ledger rows.
- MCP-compatible; independent implementation; not connected to or endorsed by Kaya's Amber / Amber Computer product.
- A durable event log lets the job resume after a crash.

<!--
Speaker notes
- Challenge 1.3 rests on `evals/test_r1_days_scenario.py` (day 0 RFQs; day 3 exactly 1 approved reminder; day 5 exactly 1 escalation; late Rev B re-runs the frozen dirty set; ERP outage parks; kill -9; restart ends SUCCEEDED with outcome COMPLETED_WITH_HANDOFF, 1 PO, 0 repeated logical sends). That is a scenario test on a simulated clock, not the default demo. Intake: `evals/test_r1_intake.py`. Gate: `evals/test_r1_dispatch_gate.py`. Three figures: `evals/test_r1_dates_award.py` and `evals/test_r1_dispatch_gate.py::test_po_effect_carries_the_vendor_quote_price_not_the_leveled_total`. Say plainly: we do not claim any job.
- Sources: blueprint section 2.1 (the goal text) and section 4 (architecture). The agent stops at a DRAFT purchase order: blueprint section 2.2, last row (po_commits = 0), and evals/test_wave2_procurement_e2e.py.
- The inbound MCP server exposes 9 tools: evals/test_inbound_mcp_e2e.py (asserts exactly the 9 registry tools).
- Replace the ASCII diagram with the Mermaid diagram from docs/architecture.md if that file lands before the deck is rendered.
-->

---

# 3. Five proof moments

| Moment | What the demo shows | Eval that proves it |
|---|---|---|
| Crash recovery | Hard kill inside the send. Restart reconciles. One email per vendor. | `evals/test_t01_kill9_resume.py` |
| Rev B replan | Only the V-B branch re-runs. A stale approval is refused. | `evals/test_t03_rev_b_invalidation.py` |
| Critical finding | 65 kAIC (kilo-amperes interrupting capacity) offered against 100 kA required, shown with both citations in the compliance matrix. | `evals/test_t06_compliance_oracle.py` |
| Citations | Click a number, see the PDF page with the box drawn on it. | `evals/test_t04_docs_anchors.py` |
| Days of waiting | Day 3: one approved reminder. Day 5: one escalation. Late Rev B re-runs the frozen set. Outage, `kill -9`, restart: 1 PO, 0 repeated sends. | `evals/test_r1_days_scenario.py` |

<!--
Speaker notes
- Sources: the Eval column paths, plus docs/demo_script.md for the order of beats. Stills from the final take can be added when it is recorded.
- Gate numbers behind these rows (PROGRESS.md, row W1.2): T-01 ran with a real SIGKILL in two ledger windows, 1 mail per vendor, resume reconciles. T-03 re-ran 8 nodes, satisfied 3, left 3 pending and 20 untouched, equal to the oracle, and a stale nonce returned STALE_NONCE with the event sequence unchanged. Both gates were green on 10 of 10 repeat runs.
- The days row is a scenario test on a simulated clock. In the default demo all Alpha quotes arrive before the deadline, so `POST /demo/advance {"days":N}` shows the clock and `GET /demo/proof.md?job=<id>` shows the proof export, not a reminder. Say that.
- The stills are placeholders until the final take is recorded.
-->

---

# 4. Architecture

- `amberd` is one process. It owns a single-writer SQLite database in WAL mode and serves the inbound MCP server and a REST and SSE API.
- Specialists and connectors are separate MCP servers over Streamable HTTP. Specialists are stateless. Each connector owns its own database file.
- The engine pins each server's tool contract on connect. A tampered schema parks the work and opens a blocking ticket.
- Three mechanisms carry the guarantees: the event log (replay), the idempotency ledger (no duplicate effects), and the invalidator (selective re-run).
- The connected demo launches the servers and enables the endpoints it needs for procurement; the shipped `config/servers.yaml` has every endpoint `enabled: false`, so standalone `amberd serve` is not a full agent (README). The tool registry holds 61 tools on 12 entries (the inbound server plus 11 MCP servers); 49 tools on 11 servers was the 2026-11-24 count.

<!--
Speaker notes
- Sources: blueprint section 4 (process model); config/servers.yaml (all disabled; the demo enables them) and PROGRESS.md section "Wave 2 procurement"; decisions.tsv row dated 2026-11-24T07:35:58Z "contract" (49 tools across 11 servers on that date; the registry now has 61 tools on 12 entries, adding 6 mcp-gmail tools and 6 PO lifecycle tools); evals/test_wave2_procurement_e2e.py::test_amberd_parks_work_for_a_tampered_mcp_schema (tampered schema).
- The full diagram and prose are in docs/architecture.md, written by a separate worker. Use its figure here.
- The Windows port keeps the single-owner lock on msvcrt: decisions.tsv row 2026-11-24T09:53:25Z.
-->

---

# 5. Trust

- Every extracted number carries a citation: artifact, page, bounding box (PDF points, top-left origin). The viewer reads the text layer under the box and reports a mismatch.
- Arithmetic, dates, percentiles and exclusion sweeps run in Python. No model produces a total.
- Confidence bands are constants in `servers/specialist_common/.../confidence.py`: 0.85 for high and 0.60 for medium. `config/policy.yaml` repeats them but no code reads it.
- A critical finding is recorded in the compliance matrix with two citations: the spec clause and the vendor data sheet. The recommendation step (`Recommend`) excludes that vendor, and the verdicts list all four vendors (V-D is excluded as NO_BID).
- Specialist concerns reach a person as escalation tickets before the award. Rev A opens three (V-A $54,000 arithmetic discrepancy, V-B critical non-compliance, V-B evidence conflict). Rev B re-opens the V-A discrepancy before "Approve V-B Rev B". The demo driver acknowledges them as `script:alpha-reviewer`: scripted, not a person.
- A guard rejects any vendor, product or model string that is absent from the sources. V-X, an unsolicited bidder, is not contacted: mail is refused for any recipient outside the ERP vendor directory (`evals/test_r1_containment.py`, `evals/test_t08_vendors_never_invented.py`).
- Irreversible actions always wait for a human, and an approval authorizes only the packet it showed. A decision carries a nonce, and an old nonce returns STALE_NONCE. Receipts expire (`AMBER_RECEIPT_TTL_HOURS`, default 24): an expired receipt re-opens a fresh approval and the send happens exactly once.

<!--
Speaker notes
- Sources: servers/specialist_common confidence.py (bands 0.85 and 0.60; config/policy.yaml is not read by code); packages/amber_harness/src/amber_harness/outbound.py, class Recommend (critical finding excludes the vendor); escalation tickets: evals/test_wave2_procurement_e2e.py (R-22 block, resolved_by script:alpha-reviewer); evals/test_r1_dispatch_gate.py; evals/test_r1_days_scenario.py::test_expired_receipt_reopens_a_fresh_approval_and_sends_exactly_once; docs/architecture.md; apps/mission_control/README.md (bbox coordinates, text-layer check, HTTP 409 for STALE_NONCE); evals/test_t05_leveling_oracle.py (exact to $1, no invented vendor, manufacturer or model strings); evals/test_t08_vendors_never_invented.py (every recipient is an ERP vendor, V-X never contacted); evals/test_t04_docs_anchors.py (citation boxes against the generator's oracle).
- Known limit to state if asked: verify/narrative_numbers.py does nothing until model prose reaches the reports (PROGRESS.md, "Known Wave 3 limits").
-->

---

# 6. Specialists and connectors

| Server | Role |
|---|---|
| `mcp_doc_parser` | PDF, OCR, XLSX and EML into blocks with page and box |
| `mcp_bid_leveler` | Quote extraction, exclusions, leveled totals |
| `mcp_spec_compliance` | Requirements against vendor evidence |
| `mcp_schedule_risk` | Seeded Monte Carlo delivery forecast and critical path |
| `mcp_email`, `mcp_erp`, `mcp_vault`, `mcp_schedule`, `mcp_vendor_intel` | Connectors, each with its own system of record |

- Contract pinning: the engine hashes each tool schema on connect and refuses drift.
- Disagreements surface as evidence conflicts. V-B's cover email says "per plans and specs", and its data sheet says 65 kAIC. The compliance step records an evidence conflict, and the critical finding keeps V-B out of the recommendation.
- A specialist outage opens a circuit breaker. Nodes park, then resume after the server returns (T-12).

<!--
Speaker notes
- Sources: servers/ directory listing; servers/README.md; evals/test_t06_compliance_oracle.py::test_v_b_conflict_reproduces_when_the_cover_email_arrives_as_parse_email_output; evals/test_t12_outage_recovery.py; decisions.tsv rows 2026-11-23T20:30:10Z to 2026-11-24T04:56:05Z for the contract and pool work.
-->

---

# 7. Accuracy

Results that exist in the repo today. All of them run against the single Alpha fixture and its oracle, `fixtures/ground_truth.json`.

| Check | Result | Command |
|---|---|---|
| Leveled totals exact to $1 (V-A $1,304,700; V-B Rev B $1,318,350; V-C $1,329,000) | pass | `evals/test_t05_leveling_oracle.py` |
| V-A printed-total error of $54,000 flagged | pass | `evals/test_t05_leveling_oracle.py` |
| V-A exclusions found in footnotes 3, 5 and 6 only | pass | `evals/test_t04_docs_sweep.py` |
| Citation boxes against the generator's oracle | pass | `evals/test_t04_docs_anchors.py` |
| Critical finding on R-02 with two citations | pass | `evals/test_t06_compliance_oracle.py` |
| Delivery percentiles equal the oracle with the fixture seed | pass | `evals/test_t09_schedule_forecast.py` |
| Award packet: vendor price $1,294,350, adders $24,000, leveled $1,318,350 | pass | `evals/test_r1_dates_award.py` |
| Order-by P80 is later than the award-date P80 (sensitivity only). Observed V-B dates: 2027-11-01 vs 2028-01-03 (recorded in `decisions.tsv`, not asserted by the test) | pass | `evals/test_r1_dates_award.py` |
| Late-submittal chase (Job #2): 9 late items, 5 emails, 0 duplicates | pass | `evals/test_job2_late_submittals_e2e.py` |

**No variant-suite accuracy report exists.** The blueprint plans 30 generated variants and an `accuracy_report.py` (section 13, day 5). Neither `fixtures/variants.py` nor `accuracy_report.py` is in the repository, so there are no recall, precision or critical-finding numbers over variants. Until they land, no variant numbers are claimed.

Command for the checks above, on an idle machine:

```
uv run --all-packages python -m pytest -q -m "not live" evals/test_t04_docs_sweep.py evals/test_t04_docs_anchors.py evals/test_t05_leveling_oracle.py evals/test_t06_compliance_oracle.py evals/test_t09_schedule_forecast.py evals/test_r1_dates_award.py evals/test_job2_late_submittals_e2e.py
```

<!--
Speaker notes
- Do not describe these as variant-suite results. They are single-fixture oracle checks. Say so.
- Sources: the eval files in the table; fixtures/ground_truth.json for the totals (also blueprint section 2.2); decisions.tsv row 2026-11-24T07:35:58Z (issue-11) for "9 late, 5 groups, 5 emails, 0 duplicates".
- The deterministic extractors produced these results with no model key. The live Claude path in evals/test_t05_leveling_live.py and evals/test_t06_compliance_live.py is INCONCLUSIVE because no production key was available (decisions.tsv row 2026-11-23T20:30:10Z "frame").
- Slide 7 stays at "no variant numbers" until the variant generator and report script exist. Blueprint section 12 sets the T-04 targets: exclusion recall and precision at least 0.95 and box IoU at least 0.5 for at least 95 percent of anchors on the fixture plus 30 variants. Those are targets, not results.
-->

---

# 8. Models, cost and latency: ESTIMATE, T-17 INCONCLUSIVE

| What runs | How |
|---|---|
| Totals, dates, percentiles, exclusion sweep, citation check | Python, no model |
| Quote extraction, spec requirements, parameter mapping | Deterministic extractors by default. An LLM extractor is opt-in through `AMBER_QUOTE_EXTRACTOR`, `AMBER_SPEC_EXTRACTOR`, `AMBER_PARAM_MAPPER` and `AMBER_LLM_PROVIDERS`. |
| Models named in code | `claude-sonnet-5-5` (specialist extractor, `servers/specialist_common/.../llm.py`); `gpt-5.4-mini` (default `AMBER_OPENAI_MODEL`, `packages/amber_harness/src/amber_harness/llm.py`); `openai/gpt-oss-120b` (Groq provider default, test-only) |

The default run makes 0 paid model calls. Opt-in, local-testing-only subscription providers (`claude_code`, `codex_cli`, `evals/test_r1_cli_providers.py`) report `TOKENS_MEASURED_COST_IMPUTED`, never MEASURED cost. Planned, not built: the blueprint routes inbound triage to Haiku 5.5, extraction to Sonnet 5.5 and plan compile and award memo to Opus 5.5. No `config/routing.yaml` exists. (Later change: Ask Tern Unrestricted mode routes to `claude-opus-5-5` or `gpt-5.4`, and the Ask Tern default is `gpt-6.1-terra`; see the README table.)

- **ESTIMATE, not measured.** The blueprint's planning figure is $1.09 of LLM cost per flagship run and about 2.5 minutes of demo wall-clock at 1 simulated day per 10 s.
- **T-17 is INCONCLUSIVE.** The only key available is a Groq free-tier key capped at 8,000 tokens per minute. The quote requests are about 17,000 tokens, so the live call returned HTTP 413. No Anthropic or OpenAI production key was available.
- Replay and Groq runs are never reported as MEASURED.
- No T-17 replay timing report is committed (`var/economics/` is not in the repo), so this deck quotes no replay latency.
- Demo wall-clock from a final take is not recorded; claim none.

Command that produces a MEASURED verdict, given a production key:

```
uv run --all-packages python evals/report_economics.py --runs 10 --live
```

<!--
Speaker notes
- Sources: servers/specialist_common llm.py and the AMBER_* environment variables (what exists today); blueprint section 10 (planned routing table, $1.09 estimate, 2.5 minute figure, list prices); config/pricing.yaml (pricing_version anthropic-2026-11-03); PROGRESS.md row for issue 13 and section "Running T-17"; decisions.tsv rows 2026-11-24T07:50:38Z and 2026-11-24T08:13:05Z for the 8,000 TPM cap and the HTTP 413.
- The report writes to var/economics/<UTC stamp>/report.{md,json}. The one-call Groq run is in var/economics/groq-live/20261124T074516Z (2990 input and 2619 output tokens); that directory is not in git, so cite it only if it still exists on the recording machine.
- Say "ESTIMATE" every time. Do not say "measured".
- The Groq price in config/pricing.yaml is an unverified assumption and feeds no reported number.
- The $5 per-job `max_usd` is stored on the job but nothing enforces it. There is no cost guard yet (docs/architecture.md).
-->

---

# 9. Customer value and portability

Before: a project manager reads four bids by hand, builds the bid tab in a spreadsheet, chases missing documents by email and tracks revisions in their head.

After: the PM states a goal, approves the plan, the reminder and the award, acknowledges escalations, and reviews the compliance matrix. Each number links to its source.

Built today: three templates run on one engine, `procure_package`, `chase_late_submittals` and `rfq_round`. Procurement and a late-submittal chase run on the same engine; `rfq_round` is eval-only (`amberd serve --eval-fixtures`). Whether any engine change was needed between them is not claimed.

Planned, not built: how the connectors would map to other products. These templates and connectors do not exist.

| Product | Would need | Connectors it would swap in |
|---|---|---|
| FinOps accounts payable | new matching templates and specialists | NetSuite or SAP AP, bank feed, email |
| Legal contract operations | new clause-compliance specialist | contract lifecycle system, DocuSign, email |
| SaaS renewals | new quote and discount specialists | Salesforce, billing, Slack |
| Industrial expediting | new lead-time specialist | carrier and 3PL APIs, ERP, email |

<!--
Speaker notes
- Sources: blueprint section 5.4 (portability map; none of its other rows is built); config/templates (procure_package, chase_late_submittals, rfq_round); blueprint section 2.3 and evals/test_job2_late_submittals_e2e.py for the second job type.
- The before and after description is the workflow in blueprint section 2.2, not a measured time saving. Do not quote hours saved. No source in the repo has one.
-->

---

# 10. Team, Round 2 plan and ask

- Repo: `https://github.com/manyakaistha/amber-computer`. Run it with `make demo`, or `uv run --all-packages python scripts/demo.py --manual-rev-b` to inject Rev B live.
- Verify it: `make verify` runs the blueprint checks, codegen drift, lint and all non-live tests. Last recorded full-gate count: `317 passed, 5 deselected` (release gate on `main`, 2026-11-24, Windows 11), before the Round 1 changes. Round 1 issues (#21 to #25, #29) were verified by targeted runs recorded in `PROGRESS.md`; no full-gate count on the final SHA is claimed here.
- Last count before Wave 4 feature work: 288 passed, 5 deselected on Windows 11 with Tesseract 5.4.
- Round 2 plan:
  1. Build the variant generator and `accuracy_report.py`, freeze a held-out split, report before and after numbers.
  2. Run T-17 live with a production key and replace the ESTIMATE label.
  3. Parse vendor replies in Job #2 and move submittal updates from DRAFT to COMMIT.
  4. Count specialist LLM cost against the per-job guard.
- Team: Team Terner (Manya Kaistha and P J Vishal), as stated in `docs/devpost_submission.md`. All vendors, people, projects, prices and quotes in this demo are fictional. Any resemblance to real companies is coincidental.
- Scope: MCP-compatible; independent implementation; not connected to or endorsed by Kaya's Amber / Amber Computer product. Fixture lead times (28 to 38 weeks after approved submittals) are synthetic. Our planning band of roughly 30 to 80 weeks for UL 1558 low-voltage switchgear is an assumption, not a cited public statistic.

<!--
Speaker notes
- Sources: PROGRESS.md row W4.0 (288 passed, 5 deselected, 963.60 s, Windows 11) and section "Known Wave 3 limits" (items 3 and 4 of the plan, plus the narrative check); blueprint section 13 (Round 2 hill-climbing on the variant suite) and section 14.2.
- Item 2 of the plan needs a key the team does not have today. Say that.
- The final test count replaces 288 once the Wave 4 gate has run.
-->

<!-- SUPERSEDED deck: see the banner at the top. -->
