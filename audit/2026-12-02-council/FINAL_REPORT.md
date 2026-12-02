# Amber Computer: adversarial audit and final implementation plan

**Run:** `2026-12-02-council` · **Audited revision:** `82185471` (origin/main) · **Coordinator:** Claude Opus 5.5 (`claude-opus-5-5`, effort high).
**Deadline:** Round 1 submissions close **Sun Dec 6 2026, 23:45 IST** (Devpost `/details/dates`, fetched 2026-12-02).
**Status:** final v1, after an independent plan review (see §12).

**Companion files** in `audit/2026-12-02-council/`:
- `DECISIONS.md`: the decision trail.
- `REGISTER_DRAFT.md`: the pre-council register.
- `fetched/*.md`: every worker and council report.
- `evidence/web/*.txt`: the official rules text.
- Worker branches: `origin/audit/2026-12-02/<worker>`.

---

## 1. Executive summary

1. **The engine is real, and its durability claims hold under test.**
   - `make verify` on omarchyhost: `317 passed, 5 deselected in 400.44s`.
   - The connected demo reaches the expected DB states.
   - SIGKILL at both ledger windows still produces exactly one email.
   - Rev B selectively re-runs work, and stale approvals return HTTP 409 `STALE_NONCE`.

   This is our strongest, defensible asset.
2. **Neither official example sentence works.** We ran both challenge example sentences verbatim through `create_procurement_job` on the connected stack (w25-exec X4):
   - The 1.1 sentence ("Chase every submittal…") classifies, then stalls on `package_id`/`spec_section`.
   - The 1.2 sentence ("Get the 480 V switchgear package … ordered by 2027-03-15 …") classifies as `generic`.

   Both stay in `PLANNING` with **0 nodes, 0 tickets**, although the contract promises a `MISSING_DATA` ticket. A judge who types the organizers' own example sees nothing happen.
3. **Unfamiliar jobs are not handled.** The planner is a keyword/LLM classifier over 3 YAML templates (`planner/goals.py:44-91`). An unknown job gets no plan (`server.py:73-75`). Two providers independently confirmed this. **We must not claim Challenge 1.1 in Round 1.**
4. **Three trust defects are confirmed on real HTTP and must be fixed before anyone sees a demo:**
   - **False success.** Status-only replies mark an RFQ job `SUCCEEDED` with no quote (R-08, X2).
   - **Unapproved delivered mail.**
     - Cancelling a dry-run RFQ sends unledgered retractions (R-33, X3).
     - Standalone `serve` emails an invented vendor `V-X` (R-25, X1).
     - Approval tickets don't show recipients or content (R-29).
     - The engine itself enforces no approval: ungated plans execute (R-28). Three providers confirmed this in-process, and it is reachable through the shipped `amber-worker --plan` CLI.
   - **Escalations discarded.** Specialist `NEEDS_HUMAN` escalations are dropped, so V-A's $54k arithmetic discrepancy never reaches a person (R-22).
5. **The flagship produces a wrong number at the moment of signature.** The PO draft and the award ticket say **$1,318,350**, which is the leveled comparison total including the owner's $24k allowance. V-B's quote is **$1,294,350** (R-10, demo DB). `order_by_date` is ignored (R-11, X5).
6. **Accuracy rests on deterministic regexes that break on changed inputs.**
   - Cents are dropped and credits become charges.
   - Unnumbered spec clauses yield 0 requirements, so every bid looks compliant.
   - "40 weeks" fails the node.
   - Schedule risk refuses any vendor not in the fixture (R-14, R-56).
   - The default run makes **0 LLM calls**, and `--live` is mostly inert (R-57).
7. **Submission-readiness blockers are human tasks, not code:**
   - No demo video exists.
   - Team names are TBD.
   - The repo is **private**, and making it public would also expose `audit/*` branches with copied private research.
   - The deck renders 11 slides, with 4 TBDs and several overclaims.
8. **Recommendation.**
   - **Declare Challenge 1.3 (work that takes days).**
   - Spend Wed–Thu on the trust core (effect gate, truthful cancellation, false-success fix, escalation tickets, span-before-call), in parallel with the human submission track.
   - Spend Fri on flagship correctness and honest intake (a `MISSING_DATA`/capability-gap ticket instead of silent stalls).
   - Use Sat for UX minimum, docs and deck truth-sync and a rehearsal, then freeze.
   - Gate, record and submit on Sun.
   - Build the LLM planner and "any job" for Round 2, with a frozen held-out protocol.

---

## 2. What the application is today, and which claims it can defend

**What it is.** A durable, event-sourced job engine (SQLite WAL, idempotency ledger, HITL tickets with nonces, read-tracked selective invalidation, waits) with an inbound MCP server (9 tools) and REST/SSE. It drives **three hand-written YAML workflows** (procure a package, RFQ round, chase late submittals) against **sandbox** MCP connectors (email, ERP, schedule, vault) and **deterministic specialist servers** (doc parser with OCR, bid leveler, spec compliance, Monte Carlo schedule risk, vendor intel). The UI is Mission Control: React, read-mostly, with approve, steer and a demo panel.

| Claim | Defensible now? | Evidence / condition |
|---|---|---|
| Keeps job state and resumes after restart without repeating email sends | **Yes** | T-01 SIGKILL at both ledger windows → 1 mail (sonnet exp, gate). Demo: 9 sends / 9 distinct keys (w1-exec). |
| Notices changed documents, re-runs only affected work, refuses stale approvals | **Yes** | T-03 gate; demo Rev B flip; X2 control; HTTP 409 `STALE_NONCE` (w1-exec, safety). |
| Asks a human before irreversible actions | **Only for the shipped connected workflows**, and the ticket hides the payload | R-28/R-29/R-33/R-25 must be fixed first. Today the claim fails on standalone `serve` and on the CLI. |
| Logs every action and every specialist call | **Partially** | Ledger and events, yes. A specialist call killed mid-flight leaves no trace (R-35), and the audit trace truncates (R-36). |
| Conductor: right specialist, checks outputs, catches disagreements (1.2) | **Partially** | Static routing per template. Escalations are dropped (R-22). The verbatim 1.2 sentence stalls (X4). |
| Any job, end to end (1.1) | **No** | R-01/R-02/R-03, X4. |
| Structured JSON, MCP server, citations, confidence | **Mostly** | Envelopes are validated and pinned. Citations are strongest on quote fields. Confidence is heuristic (R-24, R-26). |
| Never invents vendors or models | **Connected path yes; standalone `serve` no** | X1: the connected guard refuses V-X; stock sends to it (R-25). |
| Cost and response time per run | **Only as replay timing plus "0 paid model calls"**. Live is **INCONCLUSIVE**. | R-53, R-57; no production key. |

---

## 3. Kaya's Amber vs the competition's "Amber Computer" vs our implementation

- **Kaya's Amber** is Kaya AI's commercial procurement and supply-chain agent (usekaya.ai/products/amber). Public pages describe plain-language requests, bid leveling, delivery coordination, a smart inbox and long-lead tracking. The OFCI product page names integrations with Procore, Autodesk ACC, Trimble, SAP and PeopleSoft. A draft page, `usekaya.ai/drafts/amber-computer`, describes a product also called **"Amber Computer"** (RFP, RFIs, leveling, award recommendation, "nothing goes out without your approval"), marked "Get Early Access". These are Kaya's product claims. We did not test them.
- **The competition's "Amber Computer"** is the Track 01 brief: build a general-purpose construction agent "that Amber could rely on", callable as an **MCP server**, with structured output, citations, confidence, human handoff and no invention. The brief names the product; it does not give us access to it.
- **Our implementation** is an independent, from-scratch Python system. It shares no code, data, credentials or private architecture with Kaya's product.
- **MCP compatibility** means our `amber-computer` server speaks standard MCP (`mcp==2.3.0`, Streamable HTTP, 9 tools with JSON Schemas). Any MCP client, including hypothetically Kaya's Amber, *could* call it. Nobody has called it from Kaya's side.
- **An authenticated connection to Kaya's production service does not exist.**
  - No public Amber API, SDK, MCP endpoint, tool schema or confidence format was found: `usekaya.ai` `/docs`, `/api`, `/developers` and `/mcp` all return 404, and web searches found nothing (web-haiku).
  - We hold no credentials.
  - Round 2 says agents go "closer to how Amber works", but no interface is published.

  **The deck and README must say: "MCP-compatible; not connected to or endorsed by Kaya's Amber."** Missing SAP, Procore, Gmail or P6 adapters are **not disqualifying**: mock specialists and sample data are explicitly allowed ("use mock ones", "sample data you create yourselves").

---

## 4. Requirement coverage matrix

Status values: ✅ implemented · ◐ partial · ✗ absent · ⚠ broken · ? unverified.

| # | Requirement (source) | Category | Status | Evidence | Register |
|---|---|---|---|---|---|
| 1 | Track/challenge/division declared | Mandatory submission | ✗ (human) | — | R-50 |
| 2 | Working code repo link with a README covering setup and run | Mandatory | ◐ | README exists; repo private; Tesseract and env vars undocumented; `make serve` is not an agent | R-49, R-52, R-54, R-70 |
| 3 | Demo video ≤5 min "solving a realistic example start to finish" | Mandatory ("ineligible" without) | ✗ | None recorded | R-48 |
| 4 | Pitch deck, 8–10 slides | Mandatory | ⚠ | Renders 11; 4 TBDs; overclaims | R-51 |
| 5 | Names and affiliations; team of 2–4 | Mandatory | ✗ (human) | `slides.md:232` TBD | R-50 |
| 6 | Name the models used, report cost per run | Mandatory (rules) | ◐ | Deck model list wrong; live INCONCLUSIVE | R-51, R-53, R-57 |
| 7 | Original work in the period; no confidential data; cite public data | Mandatory | ✅/? | Synthetic fixtures; no confidential data found | R-69 |
| 8 | Structured JSON output | Universal | ✅ | Envelopes plus `validate_boundary` | — |
| 9 | Callable as an MCP server | Universal | ✅ | 9 tools observed (w1-exec) | — |
| 10 | Sources for every answer | Universal | ◐ | Quote fields cited; award ticket `citation_ids=[]` | R-15, R-24 |
| 11 | Confidence score; hand off when unsure | Universal | ⚠ | Specialist `NEEDS_HUMAN` dropped | R-22, R-26 |
| 12 | Never invent vendors, products or model numbers | Universal | ◐ | Standalone `serve` emails V-X | R-25 |
| 13 | Easy to run | Universal / Build quality | ◐ | Demo is one command; Tesseract is a hidden prerequisite (X6) | R-52, R-70 |
| 14 | Ask a human before anything irreversible | Track 01 rule | ⚠ | No engine gate; dry-run cancel sends; edits release gates | R-28, R-29, R-33, R-59 |
| 15 | Log every action and specialist call | Track 01 rule | ◐ | Span lost on crash; trace truncated | R-35, R-36, R-41 |
| 16 | Keep its own record of job state; resume after restart | Track 01 rule | ✅ | T-01, demo, crash/resume | P-01 |
| 17 | 1.1: plain-English job → steps → done, with report and log | Challenge 1.1 | ✗ | X4 stalls; no reply loop | R-01..03, R-17 |
| 18 | 1.2: break down, route to specialists, check, combine; catch disagreements | Challenge 1.2 | ◐ | Static routing works; disagreements dropped; verbatim goal stalls | R-22, R-27, R-58 |
| 19 | 1.3: late replies, slipping dates, missing docs, failing tools, stop/restart; never repeat; updated plan and actions at each point | Challenge 1.3 | ◐ | Restart and dedupe ✅; Rev B ✅; breaker ✅. False success ⚠; no wait deadlines; missing docs → silent stall; no structural plan update | R-06, R-08, R-02, R-05 |
| 20 | Handles more than one kind of job (Track ambition) | Ambition | ◐ | 3 templates; no planner | R-01 |
| 21 | Finds context from scattered sources; notices what's missing | Ambition | ✗/◐ | Caller-directed uploads; no mail ingestion | R-23, R-02 |
| 22 | Plans and adapts over weeks | Ambition | ◐ | Invalidation yes; replanning no | R-05, R-06 |
| 23 | Production adapters, enterprise authz, tenancy | Production engineering | ✗ | Sandbox; shared bearer | R-31, R-34 |
| 24 | Live AI economics, enforced cost cap | Production / Build quality | ✗ | INCONCLUSIVE; cap unenforced | R-40, R-53 |

---

## 5. Gap and defect register (final, deduplicated, severity-ranked)

This supersedes `REGISTER_DRAFT.md`. The council changed severities and added items R-56 to R-70.
- **Severity:** S1 breaks a core claim, eligibility, or Accuracy/Trust on a realistic changed input; S2 is major; S3 is minor.
- **Evidence:** RT = observed on real HTTP/DB; IP = in-process with real code; ST = static trace.
- Full per-finding evidence (file:line, reproduction, remedy, acceptance) is in the cited worker reports.

### S1
| ID | Finding | Class | Ev | Remedy (summary) | Acceptance predicate |
|---|---|---|---|---|---|
| R-48 | No demo video | MF | — | Record ≤5:00 from the frozen SHA | A playable link in the submission form |
| R-50 | Team names, affiliations, division, challenge TBD | MF | — | Human | The form is complete |
| R-64 | Making the repo public would expose `audit/*` branches with copied private research; repo currently private (R-49) | DR | RT | Prefer a release-only public repo or a release branch with audited history. Otherwise delete `audit/*` refs before any visibility change, after owner review. | `git ls-remote <judge URL>` lists only approved refs; an anonymous clone succeeds |
| R-58 | The verbatim **1.2** example sentence classifies `generic` and stalls (0 nodes, 0 tickets) | CD | RT X4 | Classifier covers "order/get … package"; unresolved → ticket | X4(b) produces nodes or one `MISSING_DATA` ticket within 5 s |
| R-02 | Jobs with unresolved fields stall silently; the contract promises `MISSING_DATA` | CD | RT | Open a typed ticket per unresolved field; resolving it with a `constraint_patch` compiles the plan | No job is ever `PLANNING` with 0 nodes and 0 open tickets |
| R-03 | The verbatim **1.1** sentence stalls on `package_id`/`spec_section` | CD | RT | Make them optional for a project-wide chase | X4(a) yields a plan with project scope |
| R-08 | False success: status-only replies satisfy quorum and collation | CD | RT X2 | Satisfy waits only via `match_spec`/quorum. Keep T-03's causal semantics for real supersession. | X2 and its control leave `await_quotes` OPEN; T-03 still green |
| R-28 | The engine enforces no approval. Ungated `COMMIT` executes; the shipped `amber-worker --plan` CLI accepts arbitrary plans. | MF | IP ×3 | Effect gate in `ledger._prepare`: a single-use receipt from an APPROVED ticket, bound to `request_hash`, unexpired, job not cancelled. PREPARED reconciliation is exempt. DRAFT is never delivered. | Safety NC-1/10/11 pass; P-GATE = 0 on fresh demo DBs |
| R-33 | Dry-run cancel sends unledgered RETRACTION emails (stock RFQ) | CD | RT X3 | Cancel never forces COMMIT; drafts are discarded locally | NC-6: delivered count unchanged |
| R-29 | The approval ticket binds `sha256("{}")` / `sha256(inputs)`, so the approver never sees recipients or body | DR | RT X1 | Render effects (to, subject, body, amount) into `proposed_diff`; the gate binds to them | Every IRREVERSIBLE ticket has `$.effects` with `to_addrs` |
| R-22 | Specialist `NEEDS_HUMAN` / `hitl` blocks are dropped; INCOMPLETE vendors disappear from verdicts | CD | RT+ST | `_call` surfaces the envelope status; open an escalation ticket before the award; list all vendors in verdicts | The demo shows a V-A discrepancy ticket before the award ticket |
| R-10 | The PO draft and award ticket use the leveled total ($1,318,350), not V-B's quote ($1,294,350); `terms={}` | CD | RT | Separate the vendor price from owner adders; show both on the ticket; fill PO terms | `purchase_orders.amount_usd=1294350`; the ticket shows all three figures |
| R-11 | `order_by_date` is never consumed; the forecast assumes a 2027-01-11 award | CD | RT X5 | Forecast at `min(planned_award, order_by)`; state the assumption; infeasible → ticket | X5 past-date control → a ticket, not a silent draft |
| R-14a | Unnumbered spec clauses → 0 requirements → vacuous compliance | CD | ST | 0 requirements → `NEEDS_HUMAN` with a warning | The perturbed spec yields a ticket, never "compliant" |
| R-56 | Schedule-risk refuses any vendor not in the `scenario_alpha` fixture | CD | ST (coord. verified `model.py:17-19`, `server.py:70-71`) | Unknown vendor → an explicit prior band, flagged low-confidence and routed to a ticket | An ERP vendor V-E forecast returns a flagged wide band |
| R-35 | A specialist call killed mid-flight leaves no span; the retry undercounts | CD | IP ×2 | `MCP_CALL_STARTED` event before dispatch; orphans marked `interrupted` on boot | A kill mid-call leaves the STARTED row plus an interrupted span |
| R-01 | No plan synthesis for unfamiliar jobs | MF | RT | Round 1: an honest capability-gap ticket. Round 2: a catalog planner. | See §10 |
| R-07 | SUCCEEDED means node status, not the user's outcome | CD | RT | Per-template completion predicate; job status `COMPLETED_WITH_HANDOFF` for DRAFT ends | The report lists predicate results |

### S2
| ID | Finding | Ev |
|---|---|---|
| R-25 | Standalone `serve` emails an invented vendor (the connected guard refuses it); the job fails with no ticket | RT X1 |
| R-59 | An `EDITED` decision releases generic, RFQ and submittal gates (`nodes.py:75-77`) | ST (verified) |
| R-61 | Scripted demo approvals are recorded as `actor=human:alpha-reviewer` (`core.py:450`, `seed_alpha.py`) | ST (verified) |
| R-31 | Approver identity is caller-supplied; the same token creates and approves | RT |
| R-32 | Cancellation reports a PO "voided"/COMPENSATED while the ERP shows DRAFT; a crash loses compensation | IP/RT X3 |
| R-30 | `mcp.call` uses a denylist; vault writes are unledgered | IP |
| R-36 | `replay_audit_trace` truncates to 300 chars and drops causal and approval links | ST ×2 |
| R-06 | No eligible vendor → award `FAILED`, no ticket (RT X5); quote waits have no deadline or reminder | RT/ST |
| R-14b | Cents dropped, credits read as charges, "40 weeks" → node fails | IP |
| R-15/R-43 | The approval view lacks rationale, alternatives, citations and confidence; no edit or reject reason | ST |
| R-44 | The report body is never rendered in the UI | ST |
| R-42 | The UI cannot create or cancel jobs; PLANNING is shown as "Running" | ST |
| R-17/R-18/R-19 | Submittal chase: no reply → log update; no per-item schedule exposure; a rerun repeats chasers | RT/ST |
| R-04 | The keyword classifier misroutes (6/10 misses, 5/10 false matches on an authored set) | IP |
| R-05 | No structural replanning (a vendor-pool edit leaves the DAG unchanged) | IP |
| R-13/R-67 | Commercial terms not leveled; quote validity (V-A ≈ 2027-01-05) vs award not checked | ST |
| R-12 | No cap → no budget enforcement; `committed_usd` and the alert ratio unused | ST |
| R-37/R-38 | Dedupe-key collision drops changed input; quote IDs collide across RFQs | IP |
| R-40 | AI cost cap unenforced, excludes specialists; `policy.yaml` unread | ST |
| R-57 | `--live` makes ~0 LLM calls by default; the default OpenAI model is missing from `pricing.yaml` → `KeyError` | ST (verified) |
| R-23 | Context is caller-directed; no mail ingestion | ST |
| R-46/R-47 | No changed-input evals or variant generator; the demo is fully scripted via `goal_overrides` | ST |
| R-51 | Deck has 11 slides, TBDs, a wrong model list and overclaims ("V-X never contacted", "no engine change", "7 endpoints", "every number cited") | ST |
| R-52/R-70 | `make serve` is not a working agent with the shipped config; Tesseract is a hard, undocumented prerequisite (X6: V-C `OCR_UNAVAILABLE`) | RT X6 |
| R-53 | Cost and latency per run are replay or ESTIMATE only | — |
| R-39 | Lease expiry is inert | ST |
| R-24 | Citation and never-invent coverage is partial outside quote fields | ST |

### S3
- R-09: steering accepts only a need date.
- R-16: ends at a PO DRAFT. This is acceptable when disclosed; the defect is the label, which is R-07.
- R-20/R-21/R-68: lateness clock, chaser wording, chasers over-claim "gates package".
- R-26: confidence is uncalibrated.
- R-27: disagreement arbitration.
- R-34: REST/demo-control exposure, tenancy, prompt injection. S1 for production.
- R-41: connector span granularity.
- R-60: tickets never expire.
- R-62: unbounded attempts on a crash loop; no cancel fence in `ledger.side_effect`. ST, unverified.
- R-63: the ledger key omits connector and mode. An untested hypothesis.
- R-65: `rfq_round` placeholder addresses are refused in connected mode.
- R-66: the RFQ body lacks due date, scope and terms.
- R-69: fixture lead times (28–38 weeks) are optimistic against public 44–80+ weeks.
- R-54: LICENSE, `.env.example`, demo flags, the PROGRESS:56 error.
- R-55: Kaya "Amber Computer" naming. Scope our claims.

### Prior findings (independently re-checked)
All 12 are **confirmed**:
- (g) and (h) are **worse** than stated. Ungated sends actually execute, and escalations are dropped, not merely unpropagated.
- (i) holds for the email path, with new gaps R-37, R-38, R-30 and R-32.
- (l) is confirmed and **not disqualifying**.

---

## 6. Feature inventory

| Implemented and verified | Partial | Missing | Unverified |
|---|---|---|---|
| Event-sourced SQLite engine, checkpoints, single-owner flock | Approvals (template-only, payload-blind) | Plan synthesis / unfamiliar jobs | Live LLM extraction quality |
| Idempotency ledger with lookup reconciliation (email) | Citations (quote fields strong; reports partial) | Engine-enforced approval | Confidence calibration |
| HITL tickets, nonces, `STALE_NONCE` | Specialist validation (schema pinning, breaker) vs escalation (dropped) | Structural replanning | macOS setup |
| Read-tracked selective invalidation (Rev B) | Steering (need date only) | Reply → submittal-log loop, schedule exposure | Behaviour over real multi-day wall-clock time |
| 9-tool inbound MCP plus REST/SSE plus bearer auth | Cancellation/compensation (misreports) | Mail ingestion; context discovery | Prompt-injection resistance |
| Doc parser (PDF/XLSX/EML, bbox anchors, OCR) | Budget checks (with a cap only) | Wait deadlines and reminders in templates | Lead-time realism |
| Bid leveling (deterministic), spec compliance, Monte Carlo forecast | Audit trace (truncated) | PO issue, acknowledgement, delivery tracking | |
| Mission Control: DAG, citations, PDF highlights, HITL, steer, economics badge, demo panel | Economics (replay timing; live INCONCLUSIVE) | UI job creation and cancel; report body | |
| One-command demo; `verify-amber` gate skill; 317-test gate | Plain-English intake (classifier) | Cost-cap enforcement; roles and tenancy | |

---

## 7. Feature recommendation backlog

Ranked by user problem × score impact ÷ risk. ★ marks ideas absent from the blueprint.

| Rank | Feature | User problem it solves | Why now |
|---|---|---|---|
| 1 | **Central effect gate plus rendered approval packets** | A PM signs blind today and the engine trusts template authors | Trust is 20%. It is a prerequisite for any planner and kills R-28/29/33/59. |
| 2 | **Escalation inbox for specialist disagreements** (R-22) | V-A's $54k arithmetic error never reaches a person | It is the 1.2/1.3 differentiator. The code path exists; the envelope is just discarded. |
| 3 | **Award packet that a PM can sign**: vendor price vs owner adders vs leveled total, citations, P80 vs need date at the *order-by* date, validity check | The wrong $ figure at signature; order-by ignored | Accuracy is 40%, and this is the video's climax. |
| 4 ★ | **"Never stall silently" intake**: a typed `MISSING_DATA` ticket, plus a **capability-gap ticket** naming the missing operations for unfamiliar jobs | The organizers' own example sentences do nothing | Cheap. Converts a judge's first probe from "nothing happens" into an honest, actionable answer. |
| 5 ★ | **Simulated-clock "days" scenario**: wait deadlines → approved reminder → escalation ticket; a Demo-panel "advance N days" control | 1.3 needs visible behaviour over days, not seconds | It is the declared challenge's core and reuses engine TIMER support. |
| 6 ★ | **Outcome checklist per job**: the user's clauses → predicates → met / unmet / handed off | "SUCCEEDED" hides an unfinished outcome | Truthful status; a PM-forwardable report. |
| 7 | **Report body plus decision context in the UI** | The PM cannot read the result | Customer value is 30%. |
| 8 | **Robust extraction guards**: cents, credits, durations, zero-requirement specs, unknown vendor prior | Silent money errors on changed inputs | Judges change inputs. |
| 9 ★ | **Honest actor attribution**: script, agent and human credential labels; a separate approver token | The audit trail credits a script as a human | A cheap trust signal; NC-9. |
| 10 | Thin submittal reply loop (correlate → extract a committed date → approved `update_submittal` via the ledger → close) | 1.1's "update the log as vendors reply" | Stretch. Valuable to a PM, but it widens the approval and recovery surface. |
| 11 ★ | **Chase-and-reconcile generic node**, parameterized by record type (submittals, open-PO delivery confirmations) | The first unfamiliar job a PM would hand over (PM council) | Round 2: generality through reuse, on DB rows. |
| 12 ★ | **Frozen held-out evaluation harness** ("try your own goal" panel plus a SQL predicate pack) | Proves generality without overfitting | Round 2, which weights improvement. |
| 13 | Catalog planner (typed ops, evidence needs, completion predicates, validator) | Any job | Round 2, after #1 and #12. |
| 14 ★ | **Quote validity and lead-time evidence watcher**, with public benchmark bands | Stale quotes; optimistic lead times | Round 2. |
| 15 | Mail ingestion and vault search; PO issue, acknowledgement and delivery tracking; cost cap; RBAC; real adapters | Production | Long-term. |

---

## 8. Council disagreements and resolutions

| # | Competing claims | Discriminating observation | Outcome |
|---|---|---|---|
| D1 Challenge | **1.3**: PM, reliability, judge, delivery, hydrogen-fit, prior review. **1.2**: architect (provisional), opus-generality. 1.1: veto from safety until a gate and a held-out pass exist. | (a) Does the verbatim 1.2 goal plan? **Ran X4(b): no, it stalls as `generic`.** (b) Are 1.2 disagreements caught? **No (R-22, demo DB tickets).** (c) Do the 1.3 primitives hold? **Yes (T-01, T-03, X2 control behaviour, crash/resume).** | **Declare 1.3.** Present the procurement conductor as the job that runs for days. Ask the organizers whether "challenge" means the track or 1.x; if it means the track, lead with 1.3 evidence. |
| D2 Build first | Submittal loop (prior); effect gate (architect, safety, opus, sol); correctness (PM, judge); submission package (delivery). | Which defects reach a judge in a 5-min session? Over HTTP, X1/X2/X3/X4/X5 all reproduce on the demo path. The submittal reply loop is not on the 1.3 path. | **Parallel tracks:** the human submission package starts now. Code runs trust core → flagship correctness and intake → UX/docs. The reply loop is a stretch goal. |
| D3 R-28 severity | S1 now (architect, reliability, safety); S2 now (PM, judge, delivery, sonnet). | Can unapproved delivered mail be produced through a shipped entry point without writing a template? **Yes: X3 over HTTP (dry-run cancel retractions), X1 stock V-X send, and the `amber-worker --plan` CLI** (`cli.py:3,51`). | **S1.** The gate is milestone 1 of code. |
| D4 Unfamiliar jobs without a key | Groq composer plus replay (reliability, opus); honest refusal or capability-gap ticket (PM, judge, safety); defer the claim (delivery, architect). | Replay serves only recorded goals (opus). Groq strict-JSON and TPM fit are untested (RX-3). No production key exists. | **Round 1:** no "any job" claim. Ship the capability-gap / `MISSING_DATA` ticket and verify that no unseen goal stalls silently. **Round 2:** planner with frozen held-out jobs. **Human decision:** buy a production Claude/OpenAI key (spend) for live economics and a live planner. |
| D5 Freeze time | Fri 18:00 (PM); Sun 14:00 (delivery). | The video must show final numbers (PM risk). The gate takes 7 min plus rehearsal. | **Feature freeze Sat Dec 5, 18:00 IST.** Record a fallback take on that SHA Saturday night. **Release freeze Sun 12:00**, then gate, then final take. Upload by 20:30. |
| D6 R-08 fix scope | Drop descendant satisfaction (reliability) vs preserve T-03 causal semantics (delivery). | `evals/test_t03_rev_b_invalidation.py:181-228` asserts causal SATISFIED history. | Fix by **typed match**: satisfy a wait only for events matching its filter or quorum. Keep the causal marking for genuine supersession of a committed effect. Both X2 and T-03 must pass. |

**Unresolved and recorded:**
- Whether `NEEDS_HUMAN` from every specialist should block (it adds human steps before Rev A is visible; delivery). Resolution: block the award only, and show earlier ones as non-blocking escalations.
- R-62 and R-63 remain untested hypotheses.

---

## 9. Verification record

All commands ran on omarchyhost (4 CPU, 7 GiB) at `82185471` unless noted. Logs are on each worker branch.

| Who | Command / experiment | Observed outcome |
|---|---|---|
| coordinator (Mac) | `curl` Devpost `/`, `/rules`, `/details/dates`, `/resources` → `evidence/web/` | Deadline Dec 6 23:45 IST; 2–4 member teams; one challenge; working repo plus video required; name models and cost per run |
| w1-exec | `make verify` (once, idle, doctor ok) | `317 passed, 5 deselected in 400.44s`; blueprint 8/8; codegen OK; lint OK |
| w1-exec | `scripts/demo.py --fresh --no-hold --ui none --dir var/audit-w1/demo-a` (and `-b --finish`) | A: procurement `WAITING_HUMAN`, chase `SUCCEEDED`. B: both `SUCCEEDED`; PO DRAFT $1,318,350; 9 OUTBOUND / 9 keys; `submittal_drafts` 0 |
| w1-exec | `amberd serve` plus MCP client; 2 plain-English goals | `PLANNING`, 0 nodes, 0 tickets; "purchase" misroutes to procurement |
| w2-generality-sol | in-process `parse_goal` over 20 prompts; RFQ socketless flow | 6/10 misses, 5/10 false matches; status-only replies → `SUCCEEDED` |
| w2-generality-opus | E1–E5 in-process, each run twice with identical logs | Ungated send → SUCCEEDED and mail; `sha256("{}")` approval; V-X mailed via `rfq_round` |
| w2-second-opinion-sonnet | exp1–6 (chaos kill at `after_prepare`/`after_send`; mid-specialist SIGKILL; cancel) | Ungated: 2 mails, 0 HITL. Kills → exactly 1 mail. Mid-call kill → 0 spans, re-executed. Dry-run cancel → 2 delivered retractions. |
| w2-durability-sol | SIGKILL during specialist call and during cancel; 3-day simulated restart | No span survives; compensation lost; unrelated wait stays open; dedupe and quote-ID collisions |
| w2-safety-sol | compile/admission probes; digest and nonce checks; cancel | Ungated COMMIT admitted READY; digest rejects a changed message; stale nonce refused; PO "voided" while ERP shows DRAFT |
| w2-domain-sonnet | `experiment{1,2,3}.py` on extractors; demo-b DB reads | PO amount vs quote; cents dropped; credits positive; "40 weeks" UNSTATED; order-by recomputation misses need date |
| w25-exec | X1–X6 over HTTP (`demo.py` connected / stock `serve`) | X1: connected refuses V-X, stock sends. X2: false SUCCEEDED (and control). X3: stock 2 unledgered retractions. X4: all 4 goals stall, including the 1.2 sentence. X5: order-by ignored; infeasible → FAILED, no ticket. X6: anonymous clone needs credentials; no Tesseract → V-C `OCR_UNAVAILABLE`; `uv sync` 1.104 s (1 run, warm shared cache) |
| coordinator (Mac) | Read `model.py`, `server.py` (schedule-risk), `demo.py:234`, `llm.py`, `pricing.yaml`, `nodes.py:70-77`, `core.py:110-150,450`, `cli.py:3,51` | Confirmed R-56, R-57, R-59, R-61 and the CLI plan path; R-62 plausible |

**Economics:** no cost or latency number is reported by this audit. The honest current claim is that deterministic replay makes **0 paid model calls**. Live cost per run is **INCONCLUSIVE**: no production key, and Groq hit HTTP 413/429 (PROGRESS #13). `uv sync` 1.104 s is a single warm-cache run on omarchyhost, not a benchmark.

---

## 10. Implementation plan: Round 1 (deadline Sun Dec 6, 23:45 IST)

**Ground rules.**
- One owner per shared runtime file.
- Disjoint worktrees.
- A cross-family review of each change.
- Each milestone is accepted only on its DB predicates, plus the 317-test gate plus X1–X5 reruns on the same SHA.
- Hotspots that must be serialized: `outbound.py` (M1 escalation/dispatch, M2 award/PO), `core.py` (M1 R-08, M3 intake tickets), `ledger.py`/`engine.py` (M1).
- Preserve the demo story: Rev B flip, 409 `STALE_NONCE`, crash/resume with unchanged mail counts.

### M0: Submission package and decisions (humans; start now; target Thu Dec 3, 14:00)
- **Outcome:** an eligible submission skeleton that exists even if no code changes land.
- **Scope:**
  - Team names, affiliations and division.
  - Organizer email covering challenge granularity and judge access to a private repo.
  - Repo-access decision (R-64): release-only repo vs cleaned refs.
  - Spend decision on a production LLM key.
  - Video storyboard; recording slots on Sat night and Sun afternoon.
  - Dry-export the deck.
- **Exclusions:** code.
- **Agents:** none; Haiku may draft the organizer email and the README skeleton.
- **Acceptance:** the form is drafted; a teammate without credentials can open the release repo URL (or the organizer confirms access); the deck exports at ≤10 slides.
- **Risks:** organizer silence. Default to 1.3 and a public release repo.

### M1: Trust core (code; Wed night – Thu Dec 3)
- **Outcome:** nothing leaves the system without an approval the PM actually saw; job status never lies about quorum; every specialist call leaves a trace.
- **Scope:**
  1. Effect gate in `ledger._prepare`:
     - a receipt from an APPROVED (not EDITED) ticket
     - bound to `request_hash`, the evidence revision and the approver credential
     - unexpired, and the job not cancelled
     - PREPARED reconciliation exempt; DRAFT never delivered.
  2. Rendered `proposed_diff.effects` on every IRREVERSIBLE ticket (recipients, subject, body, amount).
  3. Cancel: no COMMIT retractions for drafts; report `discarded_local` / `drafts_left_in_place` truthfully.
  4. Standalone `serve` uses the ERP-directory recipient guard, failing closed.
  5. R-08 typed wait matching, keeping T-03.
  6. `MCP_CALL_STARTED` before dispatch, plus a boot-time interrupted marker.
  7. R-22: surface the specialist envelope status; escalation tickets block the award only.
  8. `mcp.call` read allowlist (R-30).
  9. A separate approver token; script approvals labelled `script:` (R-31, R-61).
- **Exclusions:** RBAC, SSO, real void operations, structural replanning.
- **Code areas:** `ledger.py`, `context.py`, `nodes.py`, `submittal_nodes.py`, `engine.py:120-159`, `core.py:280-315,522-635`, `outbound.py:17-23,141-212`, `telemetry.py`, `apps/amberd/{cli,auth,server}.py`, `scripts/seed_alpha.py`, templates (approval binding).
- **Prerequisites:** none.
- **Agents:**
  - Codex Sol (high) owns `ledger`/`engine`/`core`.
  - Claude Sonnet owns `outbound` R-22/R-35.
  - Opus does the safety review.
  - A single Sol executor reruns NC-1..11 and X1–X3.
- **Acceptance:**
  - Safety NC-1, 2, 3, 6, 8, 9, 10, 11 pass with SQL predicates.
  - X1 (stock and connected): 0 mail to V-X.
  - X2 and its control: wait OPEN.
  - X3: delivered count unchanged.
  - A kill mid-specialist call leaves a STARTED row.
  - The demo shows a V-A escalation ticket.
  - The gate stays green (the new test count is reported).
- **Failure and recovery:**
  - If the gate breaks T-01/T-03 handler-level tests, scope the gate to connector COMMIT and route test fixtures through approved receipts.
  - If R-08 can't be fixed while preserving T-03 by Thu night, **contain it**: remove `rfq_round` from the advertised templates and prove a connected status-only control leaves procurement waiting.
- **Risks:** extra DB writes shift OCR timing (run the gate idle); more human steps in the demo.

### M2: Flagship correctness and honest intake (Fri Dec 4)
- **Outcome:** the award packet a PM signs is numerically right and cited. Typed goals, including both official example sentences, never stall silently.
- **Scope:**
  1. R-10: vendor price vs adders vs leveled total; PO at the vendor price, with terms.
  2. R-11: forecast at the order-by date, with the assumption stated; infeasible → ticket with mitigations (R-06 award half).
  3. R-14: guards for cents, credits, "N weeks", and zero-requirement specs → `NEEDS_HUMAN`.
  4. R-56: unknown-vendor prior band, flagged.
  5. R-67: quote validity vs award.
  6. R-02/R-03/R-58: `MISSING_DATA` tickets with a resolve path. Chase scope becomes project-wide. The classifier recognises "get/order … package".
  7. A capability-gap ticket for unknown job types, naming the missing catalog operations.
- **Exclusions:** LLM planner, reply loop, PO issue.
- **Code areas:** `outbound.py:344-432`, `reports.py`, `procure_package.yaml`, `servers/mcp_bid_leveler/extract.py`, `mcp_spec_compliance/requirements.py`, `mcp_schedule_risk/{model,server}.py`, `planner/goals.py`, `server.py:65-100`, `chase_late_submittals.yaml`, `evals/test_wave2_procurement_e2e.py:202-225` (correct the PO assertion).
- **Prerequisites:** M1 merged; the `outbound.py` owner is serialized.
- **Agents:**
  - Sonnet (domain) owns procurement.
  - Codex Terra owns intake and planner.
  - Luna writes a small perturbed-document fixture pack (10 docs).
  - Sol is the executor.
- **Acceptance:**
  - `purchase_orders.amount_usd=1294350` and the ticket shows 1,294,350 / 24,000 / 1,318,350.
  - X5 past order-by → ticket, no silent draft.
  - $1 cap → ticket, no FAILED node.
  - The perturbed pack: no silent wrong numbers (each doc yields a correct value or a ticket).
  - X4(a)/(b)/(c) each yield nodes or exactly one actionable ticket within 5 s.
  - A held-out list of 10 goals (written by a teammate after freeze) contains no job with 0 nodes and 0 tickets.
- **Failure and recovery:** if the PO fix slips, withhold the PO draft (stop at an approved award handoff) and cut the price claim from the video.
- **Risks:** changes to the Rev B numbers on screen; regression in T-05/T-06 oracles.

### M3: Days-long behaviour (1.3 core) (Fri night – Sat Dec 5 morning)
- **Outcome:** the job visibly holds open over simulated days. It reminds a silent vendor (with approval), escalates when the deadline passes, survives restart and never repeats an action.
- **Scope:**
  - `timeout_at` on quote waits in `procure_package.yaml`.
  - A reminder node, gated by M1.
  - Deadline → escalation ticket.
  - The simulated-clock "advance N days" demo control.
  - Completion label `COMPLETED_WITH_HANDOFF` for DRAFT ends (R-07).
- **Code areas:** templates, `engine.py` timers (existing), `clock.py`, `scripts/demo.py` control service, `apps/mission_control` Demo panel.
- **Agents:** Codex Sol (engine) and Terra (UI control); Hydrogen reviews against the reliability §3 scenario.
- **Acceptance:** a scripted scenario (late reply on day 3, approver absent past the deadline, price change after the quote via Rev B, ERP breaker open mid-job, kill -9 and restart) passes these SQL predicates:
  - exactly one reminder per silent vendor
  - one escalation ticket
  - the Rev B dirty set as expected
  - 0 duplicate idempotency keys
  - the job's saved state identical across restart
- **Failure and recovery:** if it is not green by Sat 12:00, ship M1 and M2 only and demonstrate days via Rev B plus crash/resume (the existing story).

### M4: Operator UX minimum, plus docs and deck truth-sync (Sat Dec 5)
- **Outcome:** a PM can read the report, sign with full context, and see why a job waits. Every public claim maps to evidence.
- **Scope:**
  - Render the report body (R-44).
  - Approval panel shows rendered effects, rationale, alternatives, citations and confidence (R-15/R-43).
  - PLANNING and blocked states labelled honestly; unresolved fields shown (R-42 part).
  - README:
    - Tesseract per OS
    - env vars and `.env.example`
    - the connected demo as the main path
    - `make serve` fixed or documented
    - LICENSE (owner choice)
  - Deck: ≤10 slides; no TBDs; model list corrected; "MCP-compatible, not connected to Kaya"; overclaims removed; cost = replay timing plus "0 paid calls", live INCONCLUSIVE unless M0 bought a key.
  - Correct the PROGRESS:56 error.
- **Agents:** Terra (UI), Haiku (docs/deck claim-to-evidence check), Neon (judge read-through).
- **Acceptance:** browser check of the 6 UX probes (w2-operator-ux §7); every deck sentence maps to a green NC or eval id; the fresh-clone check (X6 E1–E5, with Tesseract) passes.
- **Feature freeze: Sat Dec 5, 18:00 IST.** Record a full fallback take on that SHA.

### M5: Release gate, final take, submit (Sun Dec 6)
- **Release freeze:** 12:00 IST.
- **Gate:** `make verify` on the exact SHA, on an idle host; X1–X6 and NC reruns.
- **Final take:** a ≤5:00 recording.
- **Release:** the public release repo or ref, verified by an anonymous clone.
- **Upload:** by 20:30; link and receipt check by 22:00.
- **Cut line:**
  - If M1 alone is green: submit with the 1.3 story and honest limits.
  - If M2 slips: withhold the PO draft and the price claim.
  - If M3 slips: the days story is Rev B plus crash/resume.
  - Never ship a candidate where X1–X3 reproduce.

### Explicitly NOT in Round 1
- LLM DAG planner and "any job" claim.
- Runtime structural replanning.
- Submittal reply → ERP loop (stretch only if M1–M3 are green by Fri 18:00).
- PO issue and delivery tracking.
- RBAC, SSO, tenancy.
- Lease stealing.
- Production adapters.
- Live cost chasing without a key.

---

## 11. How we will prove the five properties

| Property | Round 1 proof (DB predicates, real HTTP) | Round 2 proof |
|---|---|---|
| **Unfamiliar-job handling** | Honest bounding. A teammate writes 10 goals after freeze. Every one yields a plan (known recipe) or one actionable `MISSING_DATA` / capability-gap ticket that names missing operations. 0 jobs in `PLANNING` with 0 nodes and 0 tickets. 0 ledger rows for unsupported jobs. No "any job" claim is made. | The catalog planner is frozen by tag plus catalog and prompt hashes. At least 5 held-out jobs are authored after the tag (3 positive, 1 refusal, 1 changed-input twin). `git diff` of code from freeze to run is empty. P1–P6 SQL predicates (opus §4). Negative controls E1–E3 stay refused. |
| **Real task completion** | Procurement: an approved award → one ERP DRAFT at the cited vendor price, linked to the approval receipt; the completion predicate lists "draft created, issue handed off". Chase: N approved follow-ups delivered, 0 duplicates, report with per-item status. | Reply loop: an authoritative `submittals` row is updated after an approved change; schedule exposure is cited; closure predicates. |
| **Adaptation** | Rev B: expected dirty set re-run, the rest reused, recommendation flips, old nonce gets 409. Order-by/infeasible → ticket with mitigations. Silent vendor → reminder, then escalation (M3). Specialist disagreement → escalation ticket before the award. | Structural amendments (`plan_version` +1) when vendors are added or removed. |
| **Human approval** | Invariant: every delivered OUTBOUND row and COMMIT ledger row has exactly one consumed receipt from an APPROVED ticket whose rendered effects hash equals `request_hash` (P-GATE = 0, P-OFFLEDGER = 0). Negative controls NC-1..11 pass live. Approver credential is distinct; scripted approvals are labelled. | The same invariant for generated plans; amount thresholds; roles. |
| **Restart safety** | T-01 kills at both ledger windows → exactly 1 mail. A kill mid-specialist call → STARTED plus interrupted span, retry recorded. A kill during the M3 days scenario → same saved state, 0 duplicate keys. Demo crash/resume → same job, 4 RFQs, 5 chasers. | A long soak with random kills; lease expiry enforcement. |

---

## 12. Longer-term plan: a general-purpose construction agent

1. **Round 2 (Dec 12–17, if selected; judged on improvement).**
   - Catalog planner (§7 #13) with the validator: catalog membership, schema-valid arguments, approval dominance via the M1 gate, declared evidence, a `complete.check` sink.
   - Chase-and-reconcile generic node.
   - The held-out harness and the "try your own goal" panel.
   - Live LLM extraction with a production key, and `MEASURED` T-17 economics.
2. **Context.**
   - Inbound mail ingestion with thread correlation.
   - Vault search.
   - Project-scoped discovery operations (open POs, RFIs, drawings).
   - Missing-evidence requests as first-class waits.
3. **Planning.**
   - Transactional plan amendments with `plan_version` and a structural diff in the audit trace.
   - Typed blockers.
   - Replan on resume.
4. **Domain depth.**
   - Submittal reply loop and closure.
   - PO issue, acknowledgement and delivery tracking.
   - Commercial-terms leveling.
   - Lead-time bands from public evidence.
   - Calibrated confidence.
5. **Reliability.**
   - Lease expiry with fencing.
   - Bounded attempts on crash loops.
   - Ledgered compensation with provider confirmation.
   - Full audit trace.
   - Cost-cap enforcement, including specialists.
6. **Enterprise.**
   - OIDC principals, project roles, amount thresholds, creator ≠ approver.
   - Tenant ACLs on lists, blobs and SSE.
   - Signed inbound events.
   - Real adapters behind the same MCP connector contracts (Procore, ACC, SAP, Outlook/Gmail, P6).
   - Private open-weight deployment option.
7. **Evaluation.**
   - Variant generator; held-out packages (30+ authored bids, scans, formats).
   - Changed-input regression in CI.
   - Prompt-injection corpus.

---

## 13. Recommendation: what to build first, and why

**First: M1's central effect gate together with the three HTTP-confirmed trust defects (R-08 false success, R-33/R-25 unapproved mail, R-22 dropped escalations). At the same moment, humans start M0.**

**Why:**
- Every other improvement, including a planner, the reply loop and the PO fix, produces new actions. Without an engine-level gate bound to what the approver saw, each of those actions widens the exposure that three independent providers already reproduced.
- These are the defects a skeptical judge reaches first on our own demo path (X1–X3 reproduce over HTTP).
- Trust is 20% of the score, and "asks a human before anything irreversible" is a Track 01 rule.
- It is bounded and testable with SQL predicates.
- The human submission blockers carry an even larger penalty: no video means ineligible. They don't compete for the same people, so they start in parallel today.

**Second:** the award-packet correctness and honest intake (M2). Those are what a judge sees in the first 90 seconds.

---

## 14. Audit coverage, roster and residual uncertainty

**Agents used**

The provider-reported model is shown where it differed from the requested one.

| Group | Agents |
|---|---|
| Codex on **omarchyhost** (`00db11ec…`) | `gpt-6.2-sol`: w1-exec, w2-generality-sol, w2-durability-sol, w2-safety-sol, w25-exec (high); council-delivery (xhigh). `gpt-6.1-terra`: w1-map, w2-context-specialists, w2-operator-ux, council-architect. `gpt-6-luna`: w2-evals. |
| Claude on **omarchyhost** | `claude-opus-5-5`: w2-generality-opus, council-safety. `claude-sonnet-5-5`: w2-second-opinion, w2-domain, council-pm. `claude-haiku-5-5`: w2-release. |
| On the **Mac** | `claude-haiku-5-5`: web-haiku. Antigravity `gemini-4-hydrogen` via **mk-jio**, reported as `-high`: hydrogen-fit, council-reliability. `gemini-4-neon` via **paid-acc**, reported as `-high`: council-judge. |
| Plan reviewer | see §15 |

**Unavailable or substituted**
- No model named "Neo" exists; Neon was used.
- No account labelled "MKG" exists; mk-jio was used. Both are flagged to the user.
- Antigravity is disabled on omarchyhost, so it ran on the Mac read-only.
- No Codex agent ran on the Mac.

**Coverage**
- All 14 requested areas plus eligibility were covered.
- Doubled cross-provider: generality, approval bypass, write/effect windows, eligibility.
- **Weakest coverage:**
  - Evaluation quality: Luna ran no experiments; this was partly backfilled by domain and X5.
  - UI: static only; no browser run in this audit; the prior #20 run is not re-verified.
  - Live LLM paths: no key.
  - macOS setup.
  - Prompt injection.
  - Real multi-day wall-clock behaviour.

**Untested hypotheses:** R-62 crash-loop attempts and the cancel fence; R-63 ledger key without mode; the Groq strict-JSON fit (RX-3); the procurement blast radius of R-08 (the X2 path is RFQ; procurement waits use a different filter).

**Not claimed:** that every flaw was found.

The audit created only untracked files under `audit/`, plus `audit/2026-12-02/*` branches on the private origin. No tracked file, `main`, the blueprint, or `var/demo` was modified. No real communications, POs, deploys or spend occurred.

---

## 15. Independent plan review

See `PLAN_REVIEW.md` for the cross-family reviewer's objections and how each was resolved. Small corrections are applied in place above.
