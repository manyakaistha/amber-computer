---
marp: true
theme: default
paginate: true
title: Amber Computer, Kaya AI Grand Challenge Track 01
---

<!-- Every number on a slide traces to a path named in that slide's speaker notes. A value written as {{TBD: ...}} comes from a Wave 4 run that has not finished. All placeholders are listed at the end of this file. -->

# 1. Problem: long-lead procurement runs for months

- A 480V low-voltage switchgear package (UL 1558, spec 26 23 00) is bought once per data center phase.
- The planning band for lead time is about 30 to 80 weeks. Our fixture bids quote 28 to 38 weeks after approved submittals.
- The work spans email, scanned and native PDFs, spreadsheets, an ERP and a P6 schedule. It runs for weeks.
- A missed required-on-site date (2027-12-01 in our scenario) delays the whole phase.
- Agents that hold state in memory repeat sends and lose context when the process restarts.

<!--
Speaker notes
- Sources: kaya-track01-blueprint/IMPLEMENTATION_BLUEPRINT.md section 1 (premise correction 3) for the 30 to 80 week band. The blueprint marks that band [Inferred] and the fixture lead times as synthetic. State that on the call.
- The scenario dates and the 28 to 38 week range come from fixtures/scenario_alpha.json and blueprint section 2.2.
- Say "switchgear" and "required-on-site date" in plain words. Do not claim a dollar cost for a slip. No source in the repo gives one.
-->

---

# 2. What Amber Computer does

```
goal (plain English)
   |
   v
typed plan (DAG of nodes) --> human approves the communication envelope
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

- One goal in. One cited award packet out. The agent never issues a purchase order.
- A durable event log lets the job resume after a crash.

<!--
Speaker notes
- Sources: blueprint section 2.1 (the goal text) and section 4 (architecture). The agent stops at a DRAFT purchase order: blueprint section 2.2, last row (po_commits = 0), and evals/test_wave2_procurement_e2e.py.
- The inbound MCP server exposes 9 tools: evals/test_inbound_mcp_e2e.py (asserts exactly the 9 registry tools).
- Replace the ASCII diagram with the Mermaid diagram from docs/architecture.md if that file lands before the deck is rendered.
-->

---

# 3. Four proof moments

| Moment | What the demo shows | Eval that proves it |
|---|---|---|
| Crash recovery | Hard kill inside the send. Restart reconciles. One email per vendor. | `evals/test_t01_kill9_resume.py` |
| Rev B replan | Only the V-B branch re-runs. A stale approval is refused. | `evals/test_t03_rev_b_invalidation.py` |
| Critical deviation | 65 kAIC offered against 100 kA required, shown with both citations. | `evals/test_t06_compliance_oracle.py` |
| Citations | Click a number, see the PDF page with the box drawn on it. | `evals/test_t04_docs_anchors.py` |

{{TBD: four stills from the final demo take, one per row}}

<!--
Speaker notes
- Sources: the Eval column paths, plus docs/demo_script.md for the order of beats.
- Gate numbers behind these rows (PROGRESS.md, row W1.2): T-01 ran with a real SIGKILL in two ledger windows, 1 mail per vendor, resume reconciles. T-03 re-ran 8 nodes, satisfied 3, left 3 pending and 20 untouched, equal to the oracle, and a stale nonce returned STALE_NONCE with the event sequence unchanged. Both gates were green on 10 of 10 repeat runs.
- The stills are placeholders until the final take is recorded.
-->

---

# 4. Architecture

- `amberd` is one process. It owns a single-writer SQLite database in WAL mode and serves the inbound MCP server and a REST and SSE API.
- Specialists and connectors are separate MCP servers over Streamable HTTP. Specialists are stateless. Each connector owns its own database file.
- The engine pins each server's tool contract on connect. A tampered schema parks the work and opens a blocking ticket.
- Three mechanisms carry the guarantees: the event log (replay), the idempotency ledger (no duplicate effects), and the invalidator (selective re-run).
- Seven endpoints are enabled for the procurement job. The tool registry has 49 tools across 11 servers.

<!--
Speaker notes
- Sources: blueprint section 4 (process model); config/servers.yaml (seven endpoints) and PROGRESS.md section "Wave 2 procurement"; decisions.tsv row dated 2026-11-24T07:35:58Z "contract" (49 tools across 11 servers); evals/test_wave2_procurement_e2e.py::test_amberd_parks_work_for_a_tampered_mcp_schema (tampered schema).
- The full diagram and prose are in docs/architecture.md, written by a separate worker. Use its figure here.
- The Windows port keeps the single-owner lock on msvcrt: decisions.tsv row 2026-11-24T09:53:25Z.
-->

---

# 5. Trust

- Every extracted number carries a citation: artifact, page, bounding box (PDF points, top-left origin). The viewer reads the text layer under the box and reports a mismatch.
- Arithmetic, dates, percentiles and exclusion sweeps run in Python. No model produces a total.
- Confidence bands are configured at 0.85 for high and 0.60 for medium in `config/policy.yaml`.
- A critical finding opens a ticket with two citations: the spec clause and the vendor data sheet.
- A guard rejects any vendor, product or model string that is absent from the sources. V-X, an unsolicited bidder, is never contacted.
- Irreversible actions always wait for a human. A decision carries a nonce, and an old nonce returns STALE_NONCE.

<!--
Speaker notes
- Sources: config/policy.yaml (confidence_bands high 0.85, medium 0.60); apps/mission_control/README.md on branch w4/mission-control (bbox coordinates, text-layer check, HTTP 409 for STALE_NONCE); evals/test_t05_leveling_oracle.py (exact to $1, no invented vendor, manufacturer or model strings); evals/test_t08_vendors_never_invented.py (every recipient is an ERP vendor, V-X never contacted); evals/test_t04_docs_anchors.py (citation boxes against the generator's oracle).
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
- Disagreements surface as evidence conflicts. V-B's cover email says "per plans and specs", and its data sheet says 65 kAIC. The engine opens a ticket instead of choosing one.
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
| Late-submittal chase: 9 late items, 5 emails, 0 duplicates | pass | `evals/test_job2_late_submittals_e2e.py` |

**No variant-suite accuracy report exists.** The blueprint plans 30 generated variants and an `accuracy_report.py` (section 13, day 5). Neither `fixtures/variants.py` nor `accuracy_report.py` is in the repository, so there are no recall, precision or critical-finding numbers over variants. The command that will produce them is `{{TBD: variant-suite accuracy command, once fixtures/variants.py and accuracy_report.py land}}`.

Command for the checks above, on an idle machine:

```
uv run --all-packages python -m pytest -q -m "not live" evals/test_t04_docs_sweep.py evals/test_t04_docs_anchors.py evals/test_t05_leveling_oracle.py evals/test_t06_compliance_oracle.py evals/test_t09_schedule_forecast.py evals/test_job2_late_submittals_e2e.py
```

<!--
Speaker notes
- Do not describe these as variant-suite results. They are single-fixture oracle checks. Say so.
- Sources: the eval files in the table; fixtures/ground_truth.json for the totals (also blueprint section 2.2); PROGRESS.md row W3 #11 for "9 late, 5 groups, 5 emails, 0 duplicates" via decisions.tsv row 2026-11-24T07:35:58Z.
- The deterministic extractors produced these results with no model key. The live Claude path in evals/test_t05_leveling_live.py and evals/test_t06_compliance_live.py is INCONCLUSIVE because no production key was available (decisions.tsv row 2026-11-23T20:30:10Z "frame").
- Slide 7 stays at "no variant numbers" until the variant generator and report script exist. Blueprint section 12 sets the T-04 targets: exclusion recall and precision at least 0.95 and box IoU at least 0.5 for at least 95 percent of anchors on the fixture plus 30 variants. Those are targets, not results.
-->

---

# 8. Models, cost and latency: ESTIMATE, T-17 INCONCLUSIVE

| Task | Engine | Model |
|---|---|---|
| Totals, dates, percentiles, exclusion sweep, citation check | Python | none |
| Inbound email triage, ticket text | LLM | Haiku 5.5 |
| Goal parse, quote extraction, spec requirements, clarification drafts | LLM | Sonnet 5.5 |
| Plan compile, replan, award memo | LLM | Opus 5.5 |

- **ESTIMATE, not measured.** The blueprint's planning figure is $1.09 of LLM cost per flagship run and about 2.5 minutes of demo wall-clock at 1 simulated day per 10 s.
- **T-17 is INCONCLUSIVE.** The only key available is a Groq free-tier key capped at 8,000 tokens per minute. The quote requests are about 17,000 tokens, so the live call returned HTTP 413. No Anthropic or OpenAI production key was available.
- Replay and Groq runs are never reported as MEASURED.
- T-17 replay numbers (non-LLM, flow timing only): `{{TBD: T-17 replay mean, min, max and p50/p95 per node type}}`.
- Demo wall-clock from the final take: `{{TBD: demo timings}}`.

Command that produces a MEASURED verdict, given a production key:

```
uv run --all-packages python evals/report_economics.py --runs 10 --live
```

<!--
Speaker notes
- Sources: blueprint section 10 (routing table, $1.09 estimate, 2.5 minute figure, list prices); config/pricing.yaml (pricing_version anthropic-2026-11-03); PROGRESS.md row for issue 13 and section "Running T-17"; decisions.tsv rows 2026-11-24T07:50:38Z and 2026-11-24T08:13:05Z for the 8,000 TPM cap and the HTTP 413.
- The report writes to var/economics/<UTC stamp>/report.{md,json}. The one-call Groq run is in var/economics/groq-live/20261124T074516Z (2990 input and 2619 output tokens); that directory is not in git, so cite it only if it still exists on the recording machine.
- Say "ESTIMATE" every time. Do not say "measured".
- The Groq price in config/pricing.yaml is an unverified assumption and feeds no reported number.
- The $5 per-job guard (config/policy.yaml, budget.default_max_usd) is a limit, not a cost.
-->

---

# 9. Customer value and portability

Before: a project manager reads four bids by hand, builds the bid tab in a spreadsheet, chases missing documents by email and tracks revisions in their head.

After: the PM states a goal, approves the plan, resolves the tickets the engine raises, and approves the award. Each number links to its source.

| Product | Templates | Connectors swapped in |
|---|---|---|
| Construction procurement (this build) | `procure_package`, `chase_late_submittals` | email, ERP, vault, P6, Slack |
| FinOps AP and 3-way match | `match_invoice`, `chase_missing_receipts` | NetSuite or SAP AP, bank feed, email |
| Legal contract operations | `review_redline`, `renewal_watch` | CLM, DocuSign, email |
| SaaS renewals | `renewal_desk`, `quote_to_close` | Salesforce, billing, Slack |
| Industrial expediting | `expedite_shipment` | carrier and 3PL APIs, ERP, email |

The engine, ledger, invalidation, ticket flow, citations and Mission Control do not change between rows. Two job types already run on it with no engine change: procurement and a late-submittal chase.

<!--
Speaker notes
- Sources: blueprint section 5.4 (portability map; only the first row is built, the others are a design); blueprint section 2.3 and evals/test_job2_late_submittals_e2e.py for the second job type.
- The before and after description is the workflow in blueprint section 2.2, not a measured time saving. Do not quote hours saved. No source in the repo has one.
-->

---

# 10. Team, Round 2 plan and ask

- Repo: `{{TBD: repository URL}}`. Run it with `make demo`.
- Verify it: `make verify` runs the blueprint checks, codegen drift, lint and all non-live tests. Last recorded count: `{{TBD: final test count}}`.
- Last count before Wave 4 feature work: 288 passed, 5 deselected on Windows 11 with Tesseract 5.4.
- Round 2 plan:
  1. Build the variant generator and `accuracy_report.py`, freeze a held-out split, report before and after numbers.
  2. Run T-17 live with a production key and replace the ESTIMATE label.
  3. Parse vendor replies in Job #2 and move submittal updates from DRAFT to COMMIT.
  4. Count specialist LLM cost against the per-job guard.
- Team: `{{TBD: team names and affiliations}}`.

<!--
Speaker notes
- Sources: PROGRESS.md row W4.0 (288 passed, 5 deselected, 963.60 s, Windows 11) and section "Known Wave 3 limits" (items 3 and 4 of the plan, plus the narrative check); blueprint section 13 (Round 2 hill-climbing on the variant suite) and section 14.2.
- Item 2 of the plan needs a key the team does not have today. Say that.
- The final test count replaces 288 once the Wave 4 gate has run.
-->

---

## Placeholders to fill

| Placeholder | Slide | Produced by |
|---|---|---|
| `{{TBD: four stills from the final demo take, one per row}}` | 3 | The final demo recording |
| `{{TBD: variant-suite accuracy command, once fixtures/variants.py and accuracy_report.py land}}` | 7 | A future variant-suite slice |
| `{{TBD: T-17 replay mean, min, max and p50/p95 per node type}}` | 8 | `uv run --all-packages python evals/report_economics.py --runs 3` (replay, no key) |
| `{{TBD: demo timings}}` | 8 | The final demo take (stopwatch) |
| `{{TBD: repository URL}}` | 10 | The coordinator |
| `{{TBD: final test count}}` | 10 (also `docs/demo_script.md`, 4:20 beat) | The final `make verify` run |
| `{{TBD: team names and affiliations}}` | 10 | The team |
