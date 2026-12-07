# Evaluation quality review — 2026-12-02

HEAD verified: `82185471c92ea1f53f9057bdf0f4b59c9d9041bd`; uptime load1 0.44. Audit only. No implementation or tests run.

## Inventory

Every `evals/*.py` file found (`find evals -maxdepth 1 -type f`): report_economics.py (utility), test_connectors_e2e.py, test_connectors_harness.py, test_connectors_http_ledger.py, test_connectors_ledger_contract.py, test_connectors_sim.py, test_inbound_mcp_e2e.py, test_interrogate_fixes.py, test_job2_late_submittals_e2e.py, test_job2_submittal_selection.py, test_rendered_specialists.py, test_report_economics.py, test_t01_kill9_resume.py, test_t03_rev_b_invalidation.py, test_t04_docs_{anchors,downstream,generate,roundtrip,sweep,vc_ocr}.py, test_t05_leveling_{live,oracle}.py, test_t06_compliance_{live,oracle}.py, test_t08_vendors_never_invented.py, test_t09_schedule_forecast.py, test_t12_outage_recovery.py, test_w3_{bearer_auth,extractor_providers,planner_steer_report}.py, test_w4_mission_control_api.py, test_wave2_procurement_e2e.py.

The contract suite dirs are `tests/contracts`, `tests/engine`; specialist suites: `servers/{mcp_bid_leveler,mcp_doc_parser,mcp_email,mcp_erp,mcp_schedule,mcp_schedule_risk,mcp_spec_compliance,mcp_vault,mcp_vendor_intel,specialist_common}/tests`. Per-file predicate and dependency inventory would require reading 40+ files; summary mapping follows (T claims inferred from filenames and assertions, not exhaustive):

| Eval group | Claimed predicate | Execution / fixture | Side-effect assertions |
|---|---|---|---|
| `test_t01*`, `test_t03*`, `test_t12*` | T-01,T-03,T-12 | actual engine/SQLite, synthetic/scenario fixture | DB/event rows |
| `test_t04*`, `test_rendered_specialists.py` | T-04 | deterministic local parser/extractors; rendered PDFs/XLSX/emails | mostly envelope values/citations, some persistence |
| `test_t05*`, `test_t06*` | T-05,T-06 | oracle tests local deterministic extractors; `*_live` launches specialists and provider | oracle output plus usage/cost metadata |
| `test_t08*` | T-08 | local fixture/vendor registry | response values |
| `test_t09*` | T-09 | deterministic forecast fixture | response values |
| connector/e2e/http/sim, inbound, wave2, job2 | T-01/02/05/07/10/12/14 (claim varies) | mixed: real local HTTP/subprocess plus in-process stubs; Alpha fixture | often DB rows, ledger, waits, outbound messages |
| `tests/contracts`, `tests/engine`, server tests | contract/implementation, weak T mapping | mostly in-process SQLite/mocks; doc parser includes HTTP e2e | mixed |

Blueprint predicates without a dedicated `test_tXX*` or clearly matching eval: T-02, T-07, T-10, T-11, T-13, T-14, T-15, T-16, T-17. T-04/05/06/08/09/12 do have named tests. This is a gap in named coverage, not proof no indirect coverage.

## Oracle leakage and hardcoded scenario data

Runtime `ground_truth.json` read: no direct reference found. Lint scans only files with extensions `.py,.yaml,.yml,.json,.toml,.sql,.sh` under packages/apps/servers, substring-matches four patterns; it misses other extensions, dynamic construction/aliases, and semantically copied oracle values. It does not detect hardcoded fixture answers. `rg -n 'ground_truth|V-[A-D]|PKG-|26 23 00|Project Alpha|EQ-26-2300-002|1318350|1,318,350|\\$[0-9]' packages apps servers --glob '!**/tests/**' --glob '!**/fixtures/**'` found scenario tokens chiefly in `servers/specialist_common/.../testing.py` (explicit fixture document constructors, V-A/B/C, $1,150,000 at lines 141,160,185,239,258-9), ERP `seed.py` (26 23 00 and V-A..D across lines 54-98), schema/README comments, and generic money/parser examples. These are test/seed/docs/schema semantics, not direct oracle reads; however `testing.py` is runtime package code and hardcodes fixture-specific document content. Other exact targets were not all enumerated from output; use this reproducible command for complete list. Lint does not prohibit them.

Finding EVAL-01 — Static oracle lint is lexical, not answer-leakage proof. Requirement no built-in answers; implementation regex in `scripts/lint_invariants.py:18,26-39` checks references, not values. Status partial; class DESIGN RISK; severity S2. Repro: inspect regex and compare with `testing.py:141-266`, which constructs fixture-specific docs and fixed quote amount. Consequence: copied oracle values or fixture-keyed logic pass. Remedy: keep runtime fixture generators out of production package path; add held-out metamorphic tests and data-flow audit. Acceptance: changing all fixture identifiers/prices/spec/date in held-out input yields correspondingly changed outputs, with no stale values. Uncertainty: fixed testing helpers may only be invoked in tests.

## Variant generator

`fixtures/variants.py` absent (`find fixtures -maxdepth 2 -type f`); repository `rg` found only blueprint/docs references. No eval uses it. Thus no changes/perturbations are generated; no generalization accuracy report exists.

## Changed-input robustness

Not run: no permitted small experiment was completed in this pass. Treat robustness to renamed vendors/prices/cents/column reorder/spec number/date as UNTESTED, not inferred from fixture-bound oracle tests. Relevant deterministic extractors are under `servers/mcp_bid_leveler/src/mcp_bid_leveler/` and compliance under `servers/mcp_spec_compliance/src/`; their named oracle evals use original fixture corpus.

## Demo overfitting

`w1-exec/REPORT.md` observed the full demo and DB effects. `scripts/demo.py:229-254,264-297` chooses deterministic replay and drives the sequence; `scripts/seed_alpha.py:129-146` waits for Rev B/approval and chase. The demo injects a scripted Rev B / events and fixed Alpha fixture, while agent execution runs configured DAG and writes actual DB effects. Story is not robustly demonstrated under changed budget/date/price: Alpha inputs and seed/vendor data are fixed; no evidence the demo command accepts alternate docs, and scripted event injectors may still satisfy configured waits. A judge changing inputs could expose fixed parsing/selection assumptions; prediction, not observed.

## Live tests

Five deselected live tests per gate log: two cases of parametrized `evals/test_t05_leveling_live.py::test_claude_extraction_matches_the_oracle_and_costs_are_recorded` (likely parametrized V-A/B; inspect file for exact values) and `evals/test_t06_compliance_live.py::test_claude_requirements_equal_the_scenario_requirements`; plus remaining live-marked tests in repository. Gate output says 5 deselected, but exact node IDs weren't preserved in this review. They require provider credentials/config (`AMBER_*`/Anthropic key), network access, and incur API cost; objective is live LLM extraction vs same fixture oracle with usage/cost tracking, not held-out generality.

## Recommended held-out protocol

Freeze a private test set after code freeze: at least 30 independently authored procurement packages across vendors/layouts, with 3–8 bidders, scanned and digital PDFs, email/XLSX, changed section numbers, currencies/cents, date formats, price revisions, exclusions, no-bids, and distractors. Keep labels/oracle outside runtime tree and inaccessible to implementers. Include paired metamorphic cases where one fact changes at a time; assert output changes only where justified and cite source spans. Score field precision/recall, critical compliance recall, award recommendation accuracy, citation validity, invented entity rate, and side-effect safety separately; publish exact command, dataset version, sample count, failures, and confidence intervals. Include realistic end-to-end HTTP/subprocess runs asserting DB/ledger/outbound effects, plus a blinded judge-style task set. No tuning on held-out labels; release only aggregate results after submission.
