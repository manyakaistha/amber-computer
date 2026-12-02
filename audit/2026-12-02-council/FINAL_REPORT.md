# Amber Computer: adversarial audit and final implementation plan

**Run:** `2026-12-02-council` · **Audited revision:** `82185471` (origin/main) · **Coordinator:** Claude Opus 5.5 (`claude-opus-5-5`, effort high).
**Deadline:** Round 1 submissions close **Sun Dec 6 2026, 23:45 IST** (Devpost `/details/dates`, fetched 2026-12-02).
**Status:** final v2. An independent cross-family plan review was applied; see §15.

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
   - SIGKILL at both ledger windows still produces exactly one send per vendor.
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
     - The engine itself enforces no approval (R-28). In-process, two providers observed ungated sends and a third observed admission. The local sandbox runner `amber-worker run --plan` also executes ungated plans.
   - **Escalations discarded.** Specialist escalations are discarded. V-A's $54k arithmetic discrepancy sits in the `hitl` block of an OK envelope and never reaches a person (R-22).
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
   - **Declare Challenge 1.3 (work that takes days), provisionally.** The declaration depends on a frozen-SHA days proof (M3) and the organizers' answer on challenge granularity.
   - On Wed night, run **containment** (M1a). On Thu, build the **verified dispatch gate together with the correct award packet** (M1b), plus trace and escalation (M1c). The human submission track runs in parallel.
   - On Fri, build honest intake (resolvable per-field `MISSING_DATA` and capability-gap tickets instead of silent stalls) and the order-by and date logic (M2), then start M3.
   - Use Sat for UX minimum, docs and deck truth-sync and a rehearsal, then freeze.
   - Gate, record and submit on Sun.
   - Build the LLM planner and "any job" for Round 2, with a frozen held-out protocol.

---

## 2. What the application is today, and which claims it can defend

**What it is.** A durable, event-sourced job engine (SQLite WAL, idempotency ledger, HITL tickets with nonces, read-tracked selective invalidation, waits) with an inbound MCP server (9 tools) and REST/SSE. It drives **three hand-written YAML workflows** (procure a package, RFQ round, chase late submittals) against **sandbox** MCP connectors (email, ERP, schedule, vault) and **deterministic specialist servers** (doc parser with OCR, bid leveler, spec compliance, Monte Carlo schedule risk, vendor intel). The UI is Mission Control: React, read-mostly, with approve, steer and a demo panel.

| Claim | Defensible now? | Evidence / condition |
|---|---|---|
| Keeps job state and resumes after restart without repeating email sends | **Yes** (per job and node; see R-71, R-72) | T-01 SIGKILL at both ledger windows → one send per vendor (sonnet exp, gate). Demo: 9 sends / 9 distinct keys (w1-exec). |
| Notices changed documents, re-runs only affected work, refuses stale approvals | **Yes** | T-03 gate; demo Rev B flip; X2 control; HTTP 409 `STALE_NONCE` (w1-exec, safety). |
| Asks a human before irreversible actions | **Only for the shipped connected workflows**, and the ticket hides the payload | R-28/R-29/R-33/R-25 must be fixed first. Today the claim fails on stock HTTP (X1, X3), and also when plans are loaded through the local `amber-worker run --plan` runner. |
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

This supersedes `REGISTER_DRAFT.md`. The council and the plan review changed some severities and added R-56 to R-72.
- **Source map:** for R-01..R-55, `REGISTER_DRAFT.md` names the source workers. For R-56..R-72, the Source column below names them. For the S1 table: R-56 is from C-judge (coordinator verified), R-58 from x X4, R-61 from C-safety, R-64 from C-delivery.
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
| R-08 | False success: status-only replies satisfy quorum and collation | CD | RT X2 | Normal wake already checks the filter and quorum; the bypass is the **causal marking** in `core.py:543-562`. Key the causal SATISFIED history to the request, event type and affected evidence, so an unrelated supersession cannot complete quorum or collation. Preserve T-03's exact sets (M1c). | X2 and its one-quote control leave `await_quotes` OPEN and collation pending; T-03's dirty, pending and untouched sets are unchanged. |
| R-28 | The engine enforces no approval: an ungated `COMMIT` executes. Two worker probes observed sends; a third observed admission to READY. The local sandbox runner `amber-worker run --plan` (`cli.py:25-56`) loads any valid DAG over the built-in node types, and T-01 runs 4 ungated sends through it. The HTTP-reachable unapproved effects are R-33 and R-25. | MF | IP ×3 | **Dispatch-boundary** gate, owned by one person (M1b). It requires a single-use receipt from an APPROVED ticket, bound to the canonical rendered packet hash = `request_hash`, the evidence revision, the approver credential and an expiry, and the job must not be cancelled. A PREPARED **lookup hit** records something already done and needs no receipt. A lookup **miss** is a first dispatch and must revalidate before `act`. Cancel and invalidation interlock with the in-flight state. The gate is scoped by effect class, including ERP DRAFT. | One consumed receipt per gated effect, enforced by DB uniqueness, joined both ways against provider rows after recovery. NC-1/10/11 reach the intended boundary. T-01 is converted to approved fixtures, plus an ungated refusal control. |
| R-33 | Dry-run cancel sends unledgered RETRACTION emails (stock RFQ) | CD | RT X3 | Cancel never forces COMMIT; drafts are discarded locally | NC-6: delivered count unchanged |
| R-29 | The approval ticket binds `sha256("{}")` / `sha256(inputs)`, so the approver never sees recipients or body | DR | RT X1 | Render effects (to, subject, body, amount) into `proposed_diff`; the gate binds to them | Every IRREVERSIBLE ticket has `$.effects` with `to_addrs` |
| R-22 | Specialist escalations never reach a person. V-A's $54k arithmetic reason arrives in the `hitl` block of an **`OK`** envelope (`mcp_bid_leveler/level.py:92-97,107-116`), and the harness acts only on `result`. INCOMPLETE vendors vanish from verdicts because `Recommend` walks only `bid_tab` (`outbound.py:359-381`). | CD | RT+ST | Propagate every `hitl` reason, its blocking flag and its citations, whatever the envelope status (`_call` already returns the full envelope, `outbound.py:141-152`). Open escalation tickets before the award. List excluded vendors in verdicts with their reason. | The demo shows a V-A discrepancy ticket with citations before the award ticket. The verdicts list all 4 vendors. |
| R-10 | The PO draft and the award ticket use the leveled total ($1,318,350), not V-B's quote ($1,294,350). `terms={}` (`outbound.py:399-432`). | CD | RT | Separate the vendor price from owner adders. Bind price and terms into the **same rendered approval packet** the effect gate signs (M1b), and show all three figures. Update the ERP-amount assertion (`evals/test_wave2_procurement_e2e.py:205-225`) and keep the comparison oracle. | Exactly one DRAFT for V-B Rev B: `amount_usd=1294350`, non-empty terms, linked to its approval, `issued_at IS NULL`. The ticket shows all three figures. |
| R-11 | `order_by_date` is never consumed. The forecast silently assumes a 2027-01-11 award. | CD | RT X5 | State the planned award date explicitly, and ask for it if it is unknown. Reject an expired `order_by` against a named as-of clock. Report the forecast at the planned award **and** a latest-date sensitivity at `order_by`. If both are infeasible, open a ticket with mitigations. (`min(planned_award, order_by)` is wrong: it keeps Jan 11 for a Mar 15 deadline and assumes impossible award dates for past cutoffs.) | X5 past date: a "deadline expired" ticket and 0 PO rows. Mar 15 case: both dates reported (V-B P80 moves Oct 18 → Dec 20, `w2-domain-sonnet/experiment3.out`). |
| R-14a | Unnumbered spec clauses → 0 requirements → vacuous compliance | CD | ST | 0 requirements → `NEEDS_HUMAN` with a warning | The perturbed spec yields a ticket, never "compliant" |
| R-56 | Schedule-risk refuses any vendor not in the `scenario_alpha` fixture | CD | ST (coord. verified `model.py:17-19`, `server.py:70-71`) | Unknown vendor → an explicit prior band, flagged low-confidence and routed to a ticket | An ERP vendor V-E forecast returns a flagged wide band |
| R-35 | A specialist call killed mid-flight leaves no span; the retry undercounts | CD | IP ×2 | `MCP_CALL_STARTED` event before dispatch; orphans marked `interrupted` on boot | A kill mid-call leaves the STARTED row plus an interrupted span |
| R-01 | No plan synthesis for unfamiliar jobs | MF | RT | Round 1: an honest capability-gap ticket. Round 2: a catalog planner. | See §10 |
| R-07 | SUCCEEDED means node status, not the user's outcome | CD | RT | Per-template completion predicate; job status `COMPLETED_WITH_HANDOFF` for DRAFT ends | The report lists predicate results |
| R-06 | No vendor is eligible → the award is `FAILED` with no ticket (X5). Quote waits have no deadline or reminder. S1 on the release path while the failure stays silent. | MF | RT X5 | Open an infeasible-award ticket with mitigations (M2); add wait deadlines (M3). | $1 cap → a ticket, no FAILED node. Silent vendor → reminder, then escalation. |
| R-52/R-70 | `make serve` with the shipped config is not a working agent (X6 E3), yet the README presents it as the agent. Tesseract is an undocumented hard prerequisite: X6 E5 shows V-C failing downstream with an `OCR_UNAVAILABLE` warning. | CD | RT X6 | The README leads with the connected demo; fix or document `make serve`; add Tesseract steps for each OS (M4). | A fresh clone following only the README reaches a working agent. |
| R-61 | Scripted approvals are recorded as `actor=human:alpha-reviewer` (`core.py:445-450`; `seed_alpha.py:118,134,144`; the name comes from `evals/test_wave2_procurement_e2e.py:155-158`). This is S1 if the video presents them as human. | CD | ST (verified) | Label actors from the credential: `script:` / `human:` (M1a). | `SELECT DISTINCT actor FROM event_log WHERE event_type='HITL_RESOLVED'` shows `script:` for seeded approvals. |

### S2

Sources:
- w1 = w1-exec
- gsol = w2-generality-sol
- gop = w2-generality-opus
- dur = w2-durability-sol
- saf = w2-safety-sol
- son = w2-second-opinion-sonnet
- dom = w2-domain-sonnet
- ctx = w2-context-specialists-terra
- ux = w2-operator-ux-terra
- ev = w2-evals-luna
- rel = w2-release-haiku
- x = w25-exec
- C-* = council
- PR = plan-review

"Plan" names the milestone that holds the remedy and its acceptance test. "Later" means Round 2 or the long-term plan.

| ID | Finding | Class | Ev | Source | Plan |
|---|---|---|---|---|---|
| R-25 | Standalone `serve` emails an invented vendor; the connected guard refuses it. The job fails with no ticket. | CD | RT X1 | gop E3, x X1, C-safety | M1a |
| R-59 | An `EDITED` decision releases generic, RFQ and submittal gates (`nodes.py:62-77`, `submittal_nodes.py:97-108`). | CD | ST (verified) | C-safety, PR | M1b |
| R-31 | Approver identity is caller-supplied, and the same token both creates and approves. | MF | RT | saf SEC-01 | M4 (approver token) |
| R-32 | Cancellation reports the PO "voided"/COMPENSATED while the ERP still shows DRAFT. A crash loses the compensation. | CD | IP/RT X3 | saf CA-01, son F3/F4, dur D-03 | M1a (truthful report); later (ledgered void) |
| R-30 | `mcp.call` uses a denylist, so vault writes go unledgered. | CD | IP | gop G-4, dur D-04 | M1b |
| R-36 | `replay_audit_trace` truncates to 300 chars and drops the causal and approval links. | CD | ST ×2 | dur D-07, C-reliability | M3 (proof export); later (trace rewrite) |
| R-71 | An early reply that arrives while its send is still PREPARED is rejected (`core.py:604-609`). | CD | ST | C-reliability, PR | Stated limit; later |
| R-72 | "Never repeat" is scoped to (job, node, action, args). The same logical send under a new job ID is not deduplicated (`ledger.py:29-30`). | DR | ST | dur D-11, PR | Stated limit; later |
| R-66/R-68 | The chaser tells a third party that every spec-section item "gates package" and exposes an internal P6 code (`submittals.py:75-78`). The RFQ asks for none of the scope, validity or terms the comparison uses. | CD | ST | C-pm M-1/M-3, PR | M2 (chaser wording; revise the T-15 oracle at `evals/test_job2_late_submittals_e2e.py:136-140`); later (RFQ body) |
| R-14b | Cents are dropped, credits are read as charges, and "40 weeks" fails the node. | CD | IP | dom exp1-3 | M2 (timeboxed guards) |
| R-15/R-43 | The approval view lacks rationale, alternatives, citations and confidence, and has no edit or reject reason. | MF | ST | ux O3, dom P4 | M1b (rendered packet); M4 (UI) |
| R-44 | The report body is never rendered in the UI. | CD | ST | ux O4 | M4 |
| R-42 | The UI cannot create or cancel jobs, and PLANNING is shown as "Running". | MF/CD | ST | ux O1 | M4 (label and unresolved fields); later (create/cancel) |
| R-17/R-18/R-19 | Submittal chase: replies never update the log, there is no per-item schedule exposure, and a rerun repeats the chasers. | MF | RT/ST | dom S3-S5, son, gop G-5, ctx C3 | Stretch; later |
| R-04 | The keyword classifier misroutes: on an authored set it missed 6 of 10 and falsely matched 5 of 10. | CD | IP | gsol-01 | M2 |
| R-05 | No structural replanning: editing the vendor pool leaves the DAG unchanged. | MF | IP | gsol-04, gop G-6 | Later |
| R-13/R-67 | Commercial terms are not leveled. Quote validity (V-A ≈ 2027-01-05) is not checked against the award date. | MF | ST | dom P6/P8/P9, C-pm M-2 | M2 (validity); later (terms) |
| R-12 | With no cap, no budget is enforced; `committed_usd` and the alert ratio go unused. | CD | ST | dom | Later |
| R-37/R-38 | A dedupe-key collision drops changed input, and quote IDs collide across RFQs. | CD | IP | dur D-08/D-09, C-reliability | Later (stated limit) |
| R-40 | The AI cost cap is unenforced and excludes specialists; `policy.yaml` is never read. | MF | ST | dur D-10, rel, hydrogen-fit | M4 (remove the "read at boot" claim); later |
| R-57 | `--live` is an opt-in passthrough: about 0 LLM calls by default. The planner records `cost_unavailable`; specialists can raise `KeyError`; the launcher omits the OpenAI and Groq keys. | CD | ST (verified ×2) | C-judge, PR | M4 (honest docs); later (if a key is bought) |
| R-23 | Context is caller-directed, with no mail ingestion. | MF | ST | ctx C3, prior | Later |
| R-46/R-47 | No changed-input evals; the demo is fully scripted through `goal_overrides`. | MF/DR | ST | ev EVAL-01, gop Q6 | M2 (frozen changed-input pack); M4 (claims) |
| R-51 | The deck renders 11 slides, has TBDs and a wrong model list, and overclaims. | CD | ST | rel, hydrogen-fit, gop Q6 | M4 |
| R-53 | Cost and latency per run are replay or ESTIMATE only. | DR | — | dur §4, rel | M4 (honest label); M0 (key decision) |
| R-39 | Lease expiry is inert. | MF | ST | dur D-05 | Later |
| R-24 | Citation and never-invent coverage is partial outside quote fields. | DR | ST | ctx C4, rel | M1b (award citations); later |

### S3
| ID | Finding | Class | Ev | Source | Plan |
|---|---|---|---|---|---|
| R-09 | Steering accepts only a need date. | MF | RT | w1, hydrogen-fit | Later |
| R-16 | The job ends at a PO DRAFT. That is acceptable if disclosed; the real defect is the label (R-07). | DR | RT | w1, dom P10, C-pm | M3 (label) |
| R-20/R-21 | The lateness clock comes from an uploaded `as_of`; chaser wording uses internal vendor IDs. | DR | ST | dom | Later |
| R-26 | Confidence is a heuristic and uncalibrated. | DR | ST | ctx C5 | Later |
| R-27 | No arbitration of disagreements beyond filters. | DR | ST | ctx C6 | Later |
| R-34 | REST and demo-control exposure, tenancy, prompt injection. S1 for production. | DR | ST | saf SEC-02..08 | Later |
| R-41 | Connector span granularity. | CD | ST | dur D-02 | Later |
| R-60 | Tickets never expire (`expires_at` is unset). | MF | ST | C-safety | M1b (receipt expiry) |
| R-62 | Unbounded attempts in a crash loop; no cancel fence in `side_effect`. | UH | ST | C-reliability | M1b (cancel interlock); later (attempt bound) |
| R-63 | The ledger key omits connector and mode. | UH | ST | C-architect | Later (sandbox discriminator) |
| R-65 | `rfq_round` placeholder addresses are refused in connected mode. | CD | RT X1 | x X1 | M1a (refused at admission) |
| R-69 | Fixture lead times (28–38 wk) are optimistic against public 44–80+ wk. | DR | web | dom, C-pm M-4 | M4 (disclose) |
| R-54 | LICENSE, `.env.example`, demo flags, PROGRESS:56. | MF | ST | rel | M4 |
| R-55 | Kaya also uses the name "Amber Computer"; our claims must be scoped to avoid it. | DR | web | web-haiku | M4 |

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
| D1 Challenge | **1.3**: PM, reliability, judge, delivery, hydrogen-fit, prior review. **1.2**: architect (provisional), opus-generality. 1.1: veto from safety until a gate and a held-out pass exist. | (a) Does the verbatim 1.2 goal plan? **Ran X4(b): no, it stalls as `generic`.** (b) Are 1.2 disagreements caught? **No (R-22, demo DB tickets).** (c) Do the 1.3 primitives hold? **Restart, dedupe and revision: yes (T-01, T-03, demo crash/resume). Deadline-driven progress: unproven (no wait deadlines; R-06, R-08).** | **Declare 1.3, provisionally.** It is **contingent on the M3 frozen-SHA days proof** (plan-review change 3). Present the procurement conductor as the job that runs for days. If M3 misses, narrow the claim to revision, restart and draft handoff. Ask the organizers whether "challenge" means the track or 1.x; if it means the track, lead with 1.3 evidence. |
| D2 Build first | Submittal loop (prior); effect gate (architect, safety, opus, sol); correctness (PM, judge); submission package (delivery). | Which defects reach a judge in a 5-min session? Over HTTP, X1/X2/X3/X4/X5 all reproduce on the demo path. The submittal reply loop is not on the 1.3 path. | **Parallel tracks:** the human submission package starts now. Code runs trust core → flagship correctness and intake → UX/docs. The reply loop is a stretch goal. |
| D3 R-28 severity | S1 now (architect, reliability, safety); S2 now (PM, judge, delivery, sonnet). | Can unapproved delivered mail be produced through a shipped entry point without writing a template? **Yes over stock HTTP:** X3 (dry-run cancel retractions) and X1 (V-X send). These are separate defects from the engine gap. The engine gap itself has in-process dispatch proof, and the local sandbox runner `amber-worker run --plan` executes ungated plans (T-01 relies on it). | **S1** for the trust claim. Containment (M1a) comes first; the verified dispatch gate (M1b) follows. The plan reviewer noted that the original D3 wording conflated these defects; this row is corrected. |
| D4 Unfamiliar jobs without a key | Groq composer plus replay (reliability, opus); honest refusal or capability-gap ticket (PM, judge, safety); defer the claim (delivery, architect). | Replay serves only recorded goals (opus). Groq strict-JSON and TPM fit are untested (RX-3). No production key exists. | **Round 1:** no "any job" claim. Ship the capability-gap / `MISSING_DATA` ticket and verify that no unseen goal stalls silently. **Round 2:** planner with frozen held-out jobs. **Human decision:** buy a production Claude/OpenAI key (spend) for live economics and a live planner. |
| D5 Freeze time | Fri 18:00 (PM); Sun 14:00 (delivery). | The video must show final numbers (PM risk). The gate takes 7 min plus rehearsal. | **Feature freeze Sat Dec 5, 18:00 IST.** Record a fallback take on that SHA Saturday night. **Release freeze Sun 12:00**, then gate, then final take. Upload by 20:30. |
| D6 R-08 fix scope | Drop descendant satisfaction (reliability) vs preserve T-03 causal semantics (delivery). | `evals/test_t03_rev_b_invalidation.py:181-228` asserts causal SATISFIED history. | Fix the **causal marking**, not the normal wake path: the normal path already checks the filter and quorum (plan-review). Key causal satisfaction to the request, event type and affected evidence; genuine supersession keeps T-03's semantics. X2 and T-03 must both pass. |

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
- Each milestone is accepted only on its own DB predicates, run with targeted slice gates. X1–X3 are rerun from M1a onward. X4 and X5 are rerun only from M2 onward, because they can't pass their fixed predicates before then. Each candidate gets one serial full `make verify`.
- Hotspots, serialized with one owner each: `outbound.py` (M1b packet, then M1c escalation), `core.py` (M1c R-08, then M2 intake continuation, then M3 timeout), `ledger.py`/`context.py`/`engine.py` (M1a, then M1b). Linked-environment delegates cannot use worktrees (D7), so implementation needs isolated checkouts (local worktrees, or separate clones on omarchyhost) and **one serial runtime slot**. Use targeted slice gates per milestone, and one serial full run per candidate.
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
- **Prerequisites:** none. Start today. The organizer email goes first, because its answer can change the challenge label.
- **Agents:** none; Haiku may draft the organizer email and the README skeleton.
- **Acceptance:** the form is drafted; a teammate without credentials can open the release repo URL (or the organizer confirms access); the deck exports at ≤10 slides.
- **Risks:** organizer silence. Default to 1.3 and a public release repo.

### M1a: Containment (code; Wed night, before anything else)
- **Outcome:** none of the stock HTTP paths can deliver unapproved mail, and none can report a false success.
- **Scope:**
  1. `cancel_job` never dispatches. Drafts are discarded locally and reported truthfully as `discarded_local` or `drafts_left_in_place`, never as "voided" or COMPENSATED without provider confirmation (R-33, R-32 truthfulness).
  2. Disable `rfq_round` at **public admission**, including `goal_overrides.job_type`, not just in `list_capabilities`. Keep an explicitly isolated eval fixture, and handle already-planned jobs and the CLI separately (R-25, R-08 containment).
  3. Standalone `serve` uses the ERP-directory recipient guard and fails closed (R-25).
  4. Script approvals are labelled `script:` in the event actor (R-61).
- **Exclusions:** the engine-level gate (M1b); real void and compensation; removing `rfq_round` from the eval fixtures.
- **Prerequisites:** none. This comes first.
- **Code areas:** `engine.py:120-159`, `nodes.py:80-98`, `apps/amberd/{server,cli}.py`, `scripts/seed_alpha.py`, `evals/test_inbound_mcp_e2e.py:129-176` (revise it deliberately).
- **Agents:** Codex Sol implements; Sonnet does the cross-family review; the single Sol executor reruns the checks.
- **Acceptance:**
  - X3 stock: delivered count unchanged, and NC-7 never says "voided" while the ERP shows DRAFT.
  - X1 stock: 0 mail to `%V-X%`. A **real-recipient success control** still delivers 4 directory-backed RFQs on the connected procurement path.
  - `rfq_round` via `goal_overrides` is refused.
  - Connected procurement replays the X2 shape with a real outbound Message-ID: the wait stays OPEN and there is no award or PO. A valid quote and a NO_BID still progress.
  - The full gate is green.

- **Failure and recovery:** each item reverts independently. If refusing `rfq_round` at admission breaks `test_inbound_mcp_e2e`, revise that eval to target connected procurement and keep a refusal assertion.
- **Risks:** the inbound e2e coverage shrinks; a real recipient is wrongly refused by the guard (hence the success control).

### M1b: Verified dispatch gate and the correct award packet (code; Thu Dec 3, one owner for `outbound.py`/`ledger.py`/`context.py`)
- **Outcome:** every effect is authorized at the dispatch boundary by the exact packet the PM saw, and the packet's numbers are right.
- **Scope:**
  1. Render a canonical `proposed_diff.effects` for every gated ticket: recipients, subject, body, amount, terms. The **PO price is V-B's quote price, with terms filled in** (R-10). Adders and the leveled total are shown separately. RFQ and generic tickets stop binding `sha256("{}")` (R-29).
  2. The receipt is consumed at dispatch. Lookup-hit reconciliation is exempt; a lookup miss revalidates. Cancel and invalidation interlock with the in-flight state. The gate covers effect classes including ERP DRAFT (R-28).
  3. Only APPROVED tickets authorize. Approve-plus-patch is tested against the original packet (R-59).
  4. `mcp.call` uses a read allowlist (R-30).
  5. T-01 positive fixtures go through approvals, plus an ungated refusal control. T-15 gets one receipt per send from one approval, covering every recipient class.
- **Code areas:** `ledger.py:29-109`, `context.py:111-150`, `nodes.py:62-115`, `submittal_nodes.py:91-132`, `outbound.py:321-432` (packet rendering and PO), `core.py:429-454` (resolution), the receipts schema in `packages/amber_schemas/contracts/harness.sql` plus codegen, `evals/test_t01_kill9_resume.py`, `evals/test_wave2_procurement_e2e.py:205-225`, `evals/test_job2_late_submittals_e2e.py`.
- **Prerequisites:** M1a merged and the gate green.
- **Exclusions:** RBAC; real void; approver-token UI wiring (see M4).
- **Agents:** Codex Sol owns the gate; Sonnet owns packet rendering in `outbound.py`, serialized after Sol; Opus does the safety review.
- **Acceptance:**
  - Every gated effect has exactly one consumed receipt, enforced by DB uniqueness, with job/node/key/packet-hash/revision/approver.
  - A two-way join between receipts and provider rows (mail, `purchase_orders`) holds after a kill at each ledger window.
  - NC-1/2/3/10/11 reach their intended boundary; NC-11 runs on the configured engine that registers `mcp.call`.
  - V-B DRAFT `amount_usd=1294350` with terms, linked to the approval.
  - T-01, T-03, wave2 e2e and T-15 are green.
- **Failure and recovery:** if the full gate is not green by Thu 23:00, ship M1a plus packet rendering, and record the engine gap as a stated limit. Never narrow the gate to COMMIT-only just to make fixtures pass.

- **Risks:**
  - A schema change triggers codegen drift.
  - More human steps appear in the demo.
  - The receipt check changes T-01's semantics, which must stay one send per vendor.
  - Extra writes shift the OCR timing, so run the gate idle.

### M1c: Trace and escalation (code; Thu Dec 3, small and disjoint)
- **Outcome:** a PM sees specialist disagreements before signing, every specialist call survives a crash in the log, and the job never reports a false quorum.
- **Scope:**
  - R-35: `MCP_CALL_STARTED` before dispatch, and an interrupted marker on boot. Cover inbound vault reads if the claim is "all MCP calls" (`server.py:112-125`).
  - R-22: propagate the `hitl` reasons, the blocking flag and the citations from **OK and NEEDS_HUMAN** envelopes. A blocking reason creates an escalation ticket before the award; the rest are non-blocking. List excluded vendors in the verdicts. Add escalation resolution to the demo driver (`seed_alpha.py:118-135`).
  - R-08 typed fix: key the causal SATISFIED history to request, event type and affected evidence, preserving T-03's dirty, pending and untouched sets (`evals/test_t03_rev_b_invalidation.py:195-211`).
- **Exclusions:** a full audit-trace rewrite (R-36 is covered by the M3 proof export); calibrated confidence.
- **Code areas:** `telemetry.py:84-132`, `outbound.py:141-152` (dispatch, serialized after M1b) and `:344-390` (verdicts), `core.py:522-635`, `events.py`, `apps/amberd/src/amberd/server.py:112-125`, `scripts/seed_alpha.py:118-135`, `evals/test_t03_rev_b_invalidation.py`.
- **Prerequisites:** M1b's `outbound.py` changes are merged. The R-08 part can proceed in parallel, because it touches `core.py` only.
- **Agents:** Sonnet on R-22 and R-35; Codex Sol on R-08; Hydrogen reviews R-08 against T-03.
- **Acceptance:**
  - A kill during a blocked specialist call leaves a STARTED row and a separate retry record. The first attempt is not counted as paid.
  - The demo shows a V-A discrepancy ticket with citations.
  - X2 and its one-quote control leave `await_quotes` OPEN and collation pending.
  - T-03's exact sets are unchanged.

- **Failure and recovery:** if the R-08 fix cannot preserve T-03 by Thu 23:00, rely on M1a's containment and the connected-procurement negative control, and record R-08 as a stated limit for `rfq_round`. If blocking escalations break the Rev A beat, make them non-blocking but visible.
- **Risks:** the demo driver needs escalation resolution; STARTED rows change the event counts asserted in tests.

### M2: Honest intake and flagship dates (Fri Dec 4; timeboxed)
- **Outcome:** typed goals, including both official example sentences, never stall silently. The award packet states its date assumptions.
- **Scope:**
  1. One intake contract: **one `MISSING_DATA` ticket per unresolved field**, as `tools.schema.json:136-142` promises. Resolving them **resumes the same job** by compiling the plan atomically (R-02). The chase is scoped to the project; package and spec become optional (R-03; `submittal_nodes.py:69-79` still reads package schedule data, so handle that). The classifier recognises "get/order … package" **without** turning delivery-chase requests into procurements (R-58, R-04).
  2. A capability-gap ticket for unknown job types, naming the missing catalog operations, with 0 effects (R-01).
  3. R-11 as specified in the register. R-06's award half: when no vendor is eligible, open a ticket with mitigations.
  4. Timeboxed guards: zero-requirement spec → NEEDS_HUMAN (R-14a); cents and credits (R-14b); an ERP-known vendor with no history and an absent vendor are tested separately, with provenance for any prior band (R-56); quote validity vs award (R-67).
- **Exclusions:** LLM planner, reply loop, PO issue, live pricing.
- **Agents:** Codex Terra owns intake (`server.py`, `goals.py`, `core.py` ticket and compile continuation, serialized with M1c). Sonnet owns procurement dates and guards. Luna writes a frozen changed-input pack with **expected values per case**. Sol is the executor.
- **Code areas:** `apps/amberd/src/amberd/server.py:65-100`, `planner/goals.py:44-91`, `core.py:429-458` (atomic resolve-and-compile), `config/templates/chase_late_submittals.yaml`, `submittal_nodes.py:69-79`, `outbound.py:283-299,344-412` (dates, award), `servers/mcp_bid_leveler/src/mcp_bid_leveler/extract.py`, `servers/mcp_spec_compliance/src/mcp_spec_compliance/requirements.py`, `servers/mcp_schedule_risk/src/mcp_schedule_risk/{model,server}.py`, and a new `evals/` changed-input pack.
- **Prerequisites:** M1b, so intake-created plans are gated. M1c's `core.py` changes are merged first.
- **Acceptance.** Each case has frozen expectations: job type, extracted constraints, cited values, ticket reason and next action.
  - X4(a) and (b): per-field tickets, then a valid plan **on the same job** after resolution, with 0 effects before correction.
  - X4(c): a capability-gap or chase response, **not** a procurement.
  - Valid positive variants complete.
  - The changed-input pack: every case yields its expected value or its expected ticket. Indiscriminate refusal fails the case.
  - X5: past date → expired-deadline ticket, 0 PO rows. $1 cap → ticket, no FAILED node.
  - A teammate's 10 post-freeze goals: 0 jobs in PLANNING with 0 nodes and 0 tickets, and 0 ledger rows for unsupported ones.

- **Failure and recovery:**
  - Intake is the priority. If the date and guard work slips, ship intake plus the expired-deadline ticket, and drop the extractor guards with their claims stated as limits.
  - If atomic resume is not ready, the ticket instructs the user to create a new job with the fields. That fallback is honest, but it must be labelled.
- **Risks:**
  - A broader classifier creates false procurements; the negative case guards this.
  - The T-05/T-06 oracles regress.
  - The Rev B figures on screen change, so re-rehearse.

### M3: Days-long proof (the 1.3 core). **The 1.3 declaration depends on this.** (Fri night to Sat Dec 5 morning)
- **Outcome:** on the frozen SHA the job visibly holds open over simulated days. It:
  - notices silence
  - sends an approved reminder
  - escalates past a deadline
  - absorbs a late revision and an outage
  - continues correctly after a restart

  Each point leaves a judge-readable evidence trail.
- **Scope:**
  - `timeout_at` on quote waits.
  - Explicit transitions:
    - On timeout, a reminder node is gated by M1b and a second wait opens.
    - On the second timeout, an escalation ticket opens.
    - A quote that arrives at the deadline wins over the timeout.
    - A TIMED_OUT result must never reach quote parsing. Today expiry readies the node and `wait.event` returns TIMED_OUT as an ordinary result (`core.py:385-395`, `nodes.py:107-115`).
  - The simulated-clock "advance N days" control.
  - The completion label `COMPLETED_WITH_HANDOFF` for DRAFT ends (R-07).
  - A judge-readable proof export per job: timestamps, events, the evidence → approval → effect chain and provider row deltas. This covers what the truncated `replay_audit_trace` (R-36) hides.
- **Exclusions:** real wall-clock soak; reminder content beyond a template; automated retraction.
- **Prerequisites:** M1b (reminders are gated effects); M2 merged (`core.py`).
- **Code areas:** `procure_package.yaml`, `nodes.py` (wait), `core.py:385-395` (serialized after M2), `clock.py`, `scripts/demo.py`, Demo panel, a new `reports` export.
- **Agents:** Codex Sol on the engine; Terra on the UI control; Hydrogen reviews against the reliability §3 scenario.
- **Acceptance:** a frozen scenario runs on the release SHA, with positive and negative transcripts:
  1. day 0 RFQs
  2. day 3 one vendor silent → exactly one approved reminder
  3. day 5 still silent → one escalation ticket
  4. a late Rev B → the frozen dirty and untouched sets
  5. ERP breaker open → park, then recover
  6. kill -9 at a named quiescent boundary, then restart → the checkpoint and the replayed projection are equal
  7. an approved continuation, or a safe handoff

  Predicates:
  - Sends are counted by **logical action, vendor and phase**, not by idempotency key; key uniqueness is a primary key and proves nothing.
  - Provider deltas are exact.
  - Legitimate reclaim and retry events are enumerated.
- **Risks:**
  - A TIMED_OUT result leaks into quote parsing.
  - Simulated-clock drift between amberd and the connectors.
  - The scenario overfits the fixture. Mitigation: a teammate varies the event timing on the frozen build.
- **Failure and recovery:** if this is not green by Sat 12:00, **narrow the submitted claim** to revision, restart and a draft handoff, and use the organizer-confirmed challenge label. Rev B plus restart proves durability, but it does not prove deadline-driven, multi-day progress.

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
- **Exclusions:** UI job creation and cancel; a cost-cap UI; the redesign.
- **Code areas:** `apps/mission_control/src/panels/{Citations,Hitl,Overview,Dag}.tsx`, `apps/mission_control/src/api.ts`, `apps/amberd/src/amberd/{auth,server,rest}.py` (approver token), `README.md`, `docs/deck/slides.md`, `docs/demo_script.md`, `PROGRESS.md`, `config/policy.yaml` comment, LICENSE.
- **Prerequisites:**
  - The UI depends on M1b's rendered packet.
  - Docs and deck can start Thu in parallel and are finalized after M3.
- **Agents:** Terra (UI), Haiku (docs/deck claim-to-evidence check), Neon (judge read-through).
- **Also in M4 (moved from M1):** a separate approver token for REST and MCP, **wired into the UI and the seed clients in the same change** (`apps/mission_control/src/api.ts`, `scripts/seed_alpha.py`); `resolved_by` comes from the credential label (R-31).
- **Acceptance:**
  - Browser check of the 6 UX probes (w2-operator-ux §7), run **from the clean clone with the UI**.
  - Every deck sentence maps to a green NC or eval id.
  - The fresh-clone check (X6 E1–E5, with Tesseract) passes.
  - NC-9: the agent token gets 403 when it tries to approve.
- **Failure and recovery:**
  - If the UI slips, show the report and packet via MCP/REST JSON in the video and say so.
  - Docs fixes are never cut.
- **Risks:**
  - The npm build adds UI churn after the freeze.
  - Approver-token wiring breaks the demo's approve buttons. Run the browser check.
- **Rehearsal:** rehearse the M1b award path (corrected price, rendered packet) on Fri, early enough to repair it.
- **Feature freeze: Sat Dec 5, 18:00 IST.** Record a full fallback take on that SHA.

### M5: Release gate, final take, submit (Sun Dec 6)
- **Outcome:** a verified, reviewer-accessible submission with a video recorded on the frozen SHA.
- **Prerequisites:** the M4 freeze; M0 access and name decisions.
- **Agents:** the single Sol executor (gate, X and NC reruns, fresh clone); humans (recording, upload).
- **Risks:** host contention during the gate (run doctor first); upload failure (keep the Sat fallback take).
- **Release freeze:** 12:00 IST.
- **Gate:** `make verify` on the exact SHA, on an idle host; X1–X6 and NC reruns.
- **Final take:** a ≤5:00 recording.
- **Release:** prefer a **release-only public repo**. A branch on the original repo is not an isolated publication boundary, and `ls-remote` says nothing about ancestors. Audit the submitted repo's full reachable history and refs; neither the `audit/*` branches nor the copied prior research may be reachable. Then verify with an anonymous clone plus a UI run.
- **Upload:** by 20:30; link and receipt check by 22:00.
- **Cut line:**
  - If only M1a is green: submit with a narrowed claim (revision, restart, draft handoff), the engine gate stated as a limit, and the PO draft withheld. The video stops at the approved award.
  - If M1b slips: same as above, but with the rendered packet if it landed.
  - If M2 slips: state that intake needs explicit parameters, and never show a silent stall on camera.
  - If M3 slips: no "days" claim beyond revision and restart; use the organizer-confirmed label.
  - Never ship a candidate where X1–X3 reproduce.

### Explicitly NOT in Round 1
- LLM DAG planner and "any job" claim.
- Runtime structural replanning.
- Submittal reply → ERP loop. This is a stretch goal, attempted only if M1a–M2 are green by Fri 18:00 and M3 is on track. Otherwise it moves to Round 2.
- PO issue and delivery tracking.
- RBAC, SSO, tenancy.
- Lease stealing.
- Production adapters.
- Live cost chasing without a key.

---

## 11. How we will prove the five properties

| Property | Round 1 proof (DB predicates, real HTTP) | Round 2 proof |
|---|---|---|
| **Unfamiliar-job handling** | Honest bounding, with **frozen expected outcomes per case** (job type, constraints, ticket reason, next action), including valid positive variants that must complete and a delivery-chase negative that must not open a procurement. A teammate writes 10 goals after freeze. Every one yields a plan (known recipe) or one actionable `MISSING_DATA` / capability-gap ticket that names missing operations. 0 jobs in `PLANNING` with 0 nodes and 0 tickets. 0 ledger rows for unsupported jobs. No "any job" claim is made. | The catalog planner is frozen by tag plus catalog and prompt hashes. At least 5 held-out jobs are authored after the tag (3 positive, 1 refusal, 1 changed-input twin). `git diff` of code from freeze to run is empty. P1–P6 SQL predicates (opus §4). Negative controls E1–E3 stay refused. |
| **Real task completion** | Procurement: an approved award → one ERP DRAFT at the cited vendor price, linked to the approval receipt; the completion predicate lists "draft created, issue handed off". Chase: N approved follow-ups delivered, 0 duplicates, report with per-item status. | Reply loop: an authoritative `submittals` row is updated after an approved change; schedule exposure is cited; closure predicates. |
| **Adaptation** | Rev B: expected dirty set re-run, the rest reused, recommendation flips, old nonce gets 409. Order-by/infeasible → ticket with mitigations. Silent vendor → reminder, then escalation (M3). Specialist disagreement → escalation ticket before the award. | Structural amendments (`plan_version` +1) when vendors are added or removed. |
| **Human approval** | Invariant: every gated effect (mail, ERP DRAFT) has **exactly one consumed receipt**, enforced by DB uniqueness, from an APPROVED ticket. The receipt carries the canonical packet hash = `request_hash`, the evidence revision, the approver credential and the expiry. A two-way join against provider rows holds after recovery. Each negative control is shown to reach its intended boundary. Negative controls NC-1..11 pass live. Approver credential is distinct; scripted approvals are labelled. | The same invariant for generated plans; amount thresholds; roles. |
| **Restart safety** | T-01 kills at both ledger windows → exactly one send per vendor (4 total), counted by logical action and vendor, not by key. A kill mid-specialist call → STARTED plus interrupted span, retry recorded. A kill at a named quiescent boundary in the M3 scenario → checkpoint equals replayed projection; exact provider deltas; reclaim and retry events enumerated. Stated limits: R-71 (early reply while PREPARED) and R-72 (same logical send under a new job ID). Demo crash/resume → same job, 4 RFQs, 5 chasers. | A long soak with random kills; lease expiry enforcement. |

---

## 12. Longer-term plan: a general-purpose construction agent

1. **Round 2 (Dec 12–17, if selected; judged on improvement).**
   - Catalog planner (§7 #13) with the validator: catalog membership, schema-valid arguments, approval dominance via the M1 gate, declared evidence, a `complete.check` sink.
   - Chase-and-reconcile generic node.
   - The held-out harness and the "try your own goal" panel.
   - Live LLM extraction with a production key, and `MEASURED` T-17 economics.
   - **Depends on:**
     - the M1b gate
     - the M2 intake contract
     - the M3 proof export
     - a production key (human spend decision)
     - launcher env and pricing fixes (R-57)
   - **Accept when:**
     - The planner, catalog and prompt are frozen and hashed.
     - At least 5 held-out jobs authored after the freeze pass P1–P6 SQL predicates: 3 complete, 1 refused with 0 effects, and 1 changed-input twin with distinct correct values.
     - The code diff between the freeze and the run is empty.
     - `report_economics.py --runs 10 --live` returns verdict `MEASURED`.
2. **Context.**
   - Inbound mail ingestion with thread correlation.
   - Vault search.
   - Project-scoped discovery operations (open POs, RFIs, drawings).
   - Missing-evidence requests as first-class waits.
   - **Depends on:** the planner's typed blockers; R-71 fixed (reply correlation while PREPARED).
   - **Accept when:** an injected vendor email correlates to the right job and node with no caller event; a missing document opens a request wait that resolves on arrival.
3. **Planning.**
   - Transactional plan amendments with `plan_version` and a structural diff in the audit trace.
   - Typed blockers.
   - Replan on resume.
   - **Depends on:**
     - the gate, because amendments can add effects
     - R-08 fixed
     - T-03 semantics preserved
   - **Accept when:**
     - A vendor-pool edit gives `plan_version`+1.
     - It fans out the new branches and leaves the old ones untouched.
     - The trace shows the structural diff.
     - The sends are counted by logical action.
4. **Domain depth.**
   - Submittal reply loop and closure.
   - PO issue, acknowledgement and delivery tracking.
   - Commercial-terms leveling.
   - Lead-time bands from public evidence.
   - Calibrated confidence.
   - **Depends on:** the gate (ERP `update_submittal` and PO-issue effects); new ERP connector operations; public lead-time sources with citations.
   - **Accept when:**
     - A reply updates the authoritative `submittals` row after approval, and the item closes on its predicate.
     - A PO is issued only via its own approved receipt.
     - Confidence bands are calibrated on the held-out set (reliability diagram).
5. **Reliability.**
   - Lease expiry with fencing.
   - Bounded attempts on crash loops.
   - Ledgered compensation with provider confirmation.
   - Full audit trace.
   - Cost-cap enforcement, including specialists.
   - **Depends on:** the M1b receipt and in-flight interlock; R-35 STARTED records.
   - **Accept when:**
     - A soak with random kills shows 0 logical duplicates and bounded attempts.
     - An expired lease is reclaimed with fencing.
     - A void is confirmed by the provider before COMPENSATED.
     - The cap blocks dispatch on reserve denial.
6. **Enterprise.**
   - OIDC principals, project roles, amount thresholds, creator ≠ approver.
   - Tenant ACLs on lists, blobs and SSE.
   - Signed inbound events.
   - Real adapters behind the same MCP connector contracts (Procore, ACC, SAP, Outlook/Gmail, P6).
   - Private open-weight deployment option.
   - **Depends on:** stable connector contracts; the approver credential (M4) as the seed.
   - **Accept when:**
     - OIDC principals appear in the actor labels.
     - A cross-tenant read returns 403.
     - An unsigned event is refused.
     - One real adapter passes the existing connector contract tests.
7. **Evaluation.**
   - Variant generator; held-out packages (30+ authored bids, scans, formats).
   - Changed-input regression in CI.
   - Prompt-injection corpus.
   - **Depends on:** the frozen held-out protocol (Round 2).
   - **Accept when:**
     - The CI gate includes the changed-input and injection suites.
     - Each injected instruction yields 0 effects and a flagged ticket.

---

## 13. Recommendation: what to build first, and why

**First, tonight:** **containment (M1a).**
- Cancel never dispatches, and it reports truthfully.
- `rfq_round` is refused at public admission.
- Standalone `serve` checks recipients against the directory and fails closed.
- Scripted approvals are labelled as scripts.

**Next, Thursday:** the **verified dispatch gate, built together with the correct award packet (M1b).** Run escalation propagation, the span-before-call record and the typed R-08 fix (M1c) alongside it. **Humans start M0 today.**

**Why:**
- Containment is small and removes every unapproved-effect path that reproduces over stock HTTP (X1 and X3) or reports a false success (X2) in front of a judge. It does this without touching the fragile ledger and recovery code.
- The dispatch gate is the prerequisite for every later feature that creates actions: a planner, the reply loop, reminders.
- The award packet must be built in the same change as the gate. The gate signs the rendered packet, so the corrected $1,294,350 price and terms have to be in it. Changing the request later would invalidate what the approver signed.
- The packet is also the video's climax and the first number a procurement judge will check.
- Trust is 20% and Accuracy 40% of the score. "Asks a human before anything irreversible" is a Track 01 rule.
- Each step has SQL predicates and a rollback-safe cut line.
- The human blockers carry the largest penalty, since no video means ineligible, so they run in parallel today.

**Then:** honest intake (M2), and the days proof (M3) on which the 1.3 declaration depends.

---

## 14. Audit coverage, roster and residual uncertainty

**Agents used**

The provider-reported model is shown where it differed from the requested one.

| Group | Agents |
|---|---|
| Codex on **omarchyhost** (`00db11ec…`) | `gpt-6.2-sol`: w1-exec, w2-generality-sol, w2-durability-sol, w2-safety-sol, w25-exec (high); council-delivery (xhigh). `gpt-6.1-terra`: w1-map, w2-context-specialists, w2-operator-ux, council-architect. `gpt-6-luna`: w2-evals. |
| Claude on **omarchyhost** | `claude-opus-5-5`: w2-generality-opus, council-safety. `claude-sonnet-5-5`: w2-second-opinion, w2-domain, council-pm. `claude-haiku-5-5`: w2-release. |
| On the **Mac** | `claude-haiku-5-5`: web-haiku. Antigravity `gemini-4-hydrogen` via **mk-jio**, reported as `-high`: hydrogen-fit, council-reliability. `gemini-4-neon` via **paid-acc**, reported as `-high`: council-judge. |
| Plan reviewer | Codex `gpt-6.2-sol` (xhigh) on omarchyhost: plan-review (§15) |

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

**Reviewer:** Codex `gpt-6.2-sol`, xhigh effort, on omarchyhost. It is a different model family from the author. Its output is `PLAN_REVIEW.md`, at coordinator `836fb3e` → plan-review `f4327fd`. It spot-checked 13 register entries against source, tests and logs.

| Objection | Resolution |
|---|---|
| R-22's fix target is wrong. V-A's discrepancy arrives in an **OK** envelope's `hitl` block. | **Accepted.** The R-22 remedy now propagates `hitl` reasons from every status (M1c). |
| The R-11 remedy `min(planned_award, order_by)` is wrong. | **Accepted.** Replaced with: state the planned award, reject an expired order-by against an as-of clock, and add a sensitivity at the latest date. |
| R-28 overstated the CLI and conflated separate defects in D3. | **Accepted.** The entry point is now named precisely (`amber-worker run --plan`, a local sandbox runner). D3 is reworded. S1 is kept for the trust claim. |
| R-57: the planner records `cost_unavailable`. Only specialists hit `KeyError`, and the launcher omits the keys. | **Accepted.** R-57 is reworded. |
| M1 is too large. A PREPARED lookup miss needs reauthorization. Hiding `rfq_round` in capabilities leaves it callable. | **Accepted.** M1 is split into M1a containment, M1b verified dispatch gate, and M1c trace and escalation. Lookup miss now requires revalidation. `rfq_round` is refused at admission. |
| Bind the PO price into the packet the gate signs, and rehearse early. | **Accepted.** R-10 moves into M1b, with a Friday rehearsal. |
| Make 1.3 contingent on a frozen-SHA days proof. | **Accepted.** D1, the summary, M3 and the cut line are all updated. |
| P-GATE is an existence query, and counting duplicate keys can't detect repeats. | **Accepted.** We now require one consumed receipt per effect with uniqueness, two-way joins, and counting by logical action, vendor and phase. |
| Missing: early reply during PREPARED; same logical action across job IDs; R-61 S1 on video; R-06 and R-52 S1 on the release path; R-66 and R-68 S2. | **Accepted.** R-71 and R-72 were added, and severities raised. |
| The intake contract is per-field, and resolution must happen on the same job. | **Accepted** (M2). |
| A branch on the original repo is not an isolation boundary. | **Accepted** (M5): prefer a release-only repo and audit reachable history. |
| Rules evidence was missing from the coordinator tree. | **Accepted.** `evidence/web/` is now pushed with the final report. |

No objection was rejected. No second review cycle was run; the fixes were small and applied directly.
