# Consolidated gap and defect register (DRAFT v1 for the Wave 3 council)

Revision audited: `82185471` (origin/main). Coordinator: Claude Opus 5.5. The source reports are on branches `audit/2026-12-02/<worker>`, at `audit/2026-12-02-council/workers/<worker>/REPORT.md`.

**Severity, in hackathon terms.**
- **S1** breaks a core competition claim, eligibility, or Accuracy/Trust on a realistic changed input.
- **S2** is a major gap.
- **S3** is minor.

**Classes.**
- **CD**: confirmed defect.
- **MF**: missing feature.
- **DR**: design risk.
- **UH**: untested hypothesis.

**Evidence levels.**
- **RT**: observed on a real runtime path (amberd/demo/HTTP DB rows).
- **IP**: in-process experiment with real harness code on a temp DB.
- **ST**: static trace only.

**Pending runtime discriminators** (w25-exec): X1 invented vendor over HTTP, X2 false RFQ success over HTTP, X3 dry-run cancel emails, X4 plain-English stall in connected mode, X5 past `order_by` and infeasible award, X6 fresh clone without Tesseract.

## A. Generality, planning, completion
| ID | Sev | Class | Ev | Finding | Sources |
|---|---|---|---|---|---|
| R-01 | S1 | MF | RT | No plan synthesis. The planner only classifies into 3 templates or `generic`. A `generic` or unknown job gets no plan (`server.py:73-75`, `planner/goals.py:44-91`). | w1-exec probe, sol-01, opus G-3, prior |
| R-02 | S1 | CD | RT | Jobs with unresolved fields sit in PLANNING with 0 nodes and **0 tickets**, but `tools.schema.json:142` promises a MISSING_DATA HITL. The UI labels them "Running". | w1-exec, sol-02, terra C2, opus G-8, ux O1 |
| R-03 | S1 | CD | RT (standalone) | The Challenge 1.1 example text, used verbatim, stalls: `chase_late_submittals.yaml:5-7` requires `package_id` and `spec_section` for a project-wide chase, yet the ERP select does not filter by them. | w1-exec, sol-03, domain |
| R-04 | S2 | CD | IP | The keyword classifier misroutes. On 20 authored prompts it missed 6/10 template intents and false-matched 5/10 others ("purchase order" → procurement). A router cannot override a local match. | sol-01 probe.log, w1-exec |
| R-05 | S2 | MF | IP | No structural replanning. A HITL edit grew `vendor_pool` from 2 to 4, but the DAG, quorum and `plan_version` stayed unchanged. Fan-out happens at compile time only. | sol-04, opus G-6 |
| R-06 | S2 | MF | ST/IP | No recovery when no vendor is eligible (the award fails with no ticket). Quote waits have no deadline or reminder, although the engine supports TIMER/timeout. | sol-05, durability D-06, domain P5 |
| R-07 | S1 | CD | RT | Job SUCCEEDED is just node status, not the user's outcome. In the demo, the chase SUCCEEDED with 0 log updates. | sol-06, w1-exec demo DB |
| R-08 | S1 | CD | IP | **False success.** Two `status_only` events replying to an RFQ, carrying a revised unrelated artifact, marked `await_quotes`/`collate_quotes` SATISFIED with no output, and the job SUCCEEDED (`core.py:543-562`). | sol-07 (X2 pending) |
| R-09 | S3 | CD | RT | Steering parses only a single ISO need date. Anything else returns `ADD_NOTE` with `applied:false`. | w1-exec, hydrogen |

## B. Procurement correctness
| ID | Sev | Class | Ev | Finding | Sources |
|---|---|---|---|---|---|
| R-10 | S1 | CD | RT | The **PO draft amount is wrong**: $1,318,350 is the leveled total. It includes the owner's $24k rigging allowance for scope V-B excluded; V-B's quote is $1,294,350. PO `terms={}`. | domain P1 (demo-b DB) |
| R-11 | S1 | CD | ST+calc | `order_by_date` is parsed and never consumed. The forecast assumes an award on 2027-01-11. With an order placed on 2027-03-15, every vendor's P80 misses the 2027-12-01 need date. | domain P2, sol-06, opus G-10 (X5 pending) |
| R-12 | S2 | CD | ST | Budget: with no cap given, nothing is enforced. `committed_usd` is never incremented and `budget_alert_ratio` is unused. | domain |
| R-13 | S2 | MF | ST | Commercial terms are not leveled: validity (V-A's quote expires before the award), escalation, tax, payment, alternates, spares. | domain P6/P8/P9 |
| R-14 | S1 | CD | IP | Deterministic extractors break on changed inputs:
- cents dropped silently
- credits read as positive
- "USD 1.2M" ignored
- "40 weeks" → UNSTATED → the node fails
- unnumbered spec clauses → 0 requirements → vacuous compliance (inferred) | domain exp1-3, hydrogen |
| R-15 | S2 | MF | ST | The award ticket has `citation_ids=[]` and no evidence pack at the point of signing. | domain P4, ux O3 |
| R-16 | S2 | MF | RT | Procurement ends at a PO DRAFT. There is no issue, acknowledgement or delivery tracking, which "ordered by" implies. | w1-exec demo-b, domain P10 |

## C. Submittals
| ID | Sev | Class | Ev | Finding | Sources |
|---|---|---|---|---|---|
| R-17 | S1 | MF | RT+ST | No path from a vendor reply to a log update. Nothing polls `list_inbound`. `update_submittal` is unreachable or refused from the harness. The demo has 0 `submittal_drafts`. | domain S3, sonnet F6, opus G-5, terra C3 |
| R-18 | S1 | MF | ST | No per-item schedule exposure. `impact_on_successors` and `critical_path` exist but are unused. "Gates package" is a spec-section match. | domain S4 |
| R-19 | S2 | CD | RT | The log is untouched after a send, so a rerun repeats the same chasers with no escalation. | domain S5 |
| R-20 | S2 | DR | ST | Lateness uses the uploaded `as_of`, not the clock. "More than a week" in the goal is never parsed. | domain |
| R-21 | S3 | DR | ST | Follow-up text uses internal vendor IDs, with no project or sender identity. | domain |

## D. Specialists, context, provenance
| ID | Sev | Class | Ev | Finding | Sources |
|---|---|---|---|---|---|
| R-22 | S1 | CD | RT+ST | Specialist `NEEDS_HUMAN` / `hitl` blocks are **dropped**: `outbound.py:17-23,200-212` reads only `result`. V-A's $54k arithmetic delta, incomplete scope and low confidence open no ticket. Every demo ticket is `IRREVERSIBLE_ACTION`. | terra C1, domain P3, hydrogen |
| R-23 | S2 | MF | ST | Context discovery is caller-directed. Named uploads only; no inbound mail ingestion; the vault is not searched. | terra C3, prior |
| R-24 | S2 | DR | ST | Citation and never-invent coverage is partial. "Every number cited" is enforced for quote fields only. | terra C4, haiku |
| R-25 | S1 | CD | IP | **An invented vendor was contacted.** `rfq_round` with a caller-supplied `vendor_pool:["V-X"]` mailed `rfq+V-X@…`. The approval showed no recipients. This contradicts deck slide 5. | opus E3 (X1 pending) |
| R-26 | S3 | DR | ST | Confidence is a rule heuristic, not calibrated. Low confidence does not always route to a human. | terra C5 |
| R-27 | S2 | DR | ST | Cross-specialist disagreement is only partly reconciled (filters only). There is no arbitration or escalation. | terra C6, prior |

## E. Approvals and safety
| ID | Sev | Class | Ev | Finding | Sources |
|---|---|---|---|---|---|
| R-28 | S2 now / S1 with generated plans | MF | IP x3 providers | **No engine-enforced approval.** An ungated `email.send` compiled, was submitted and dispatched: 2 emails, 0 HITL, 2 COMMITTED (`core.py:67-90`, `context.py:111`, `ledger.py:70-109`). | sonnet F1, opus E1, safety AP-01 |
| R-29 | S2 | DR | IP | A generic `hitl.approval` binds `sha256("{}")`, so the approver never sees the payload. The submittal digest binding works. | opus E2, safety AP-04 |
| R-30 | S2 | CD | IP | The `mcp.call` guard is a denylist. `vault_put`/`vault_supersede` pass as unledgered writes and bypass dry-run classification. | opus G-4, durability D-04, sol |
| R-31 | S2 | MF | RT | Approver identity is caller-supplied. The same bearer creates and approves. No roles or thresholds. | safety SEC-01 |
| R-32 | S2 | CD | IP | Cancellation reports the PO voided and marks `COMPENSATED`, yet the ERP still shows DRAFT. The real connector refuses `void_po` COMMIT. A crash between the cancel transaction and compensation loses it, and re-cancelling skips it. Stock templates end at the PO, so the window is narrow. | safety CA-01, sonnet F3/F4, durability D-03 |
| R-33 | S2 | CD | IP | Cancelling a dry-run job sends real, unledgered RETRACTION emails. | sonnet F2 (X3 pending) |
| R-34 | S3 | DR | ST | REST/auth/demo-control exposure, no tenant ACL, untrusted event payloads and prompt-injection surface. Fine for a localhost hackathon; S1 for production. | safety SEC-02..08 |

## F. Durability and observability
| ID | Sev | Class | Ev | Finding | Sources |
|---|---|---|---|---|---|
| R-35 | S1 | CD | IP x2 providers | A **specialist call killed mid-flight leaves no span**. After restart the call re-executes (2 calls, 1 span), which undercounts cost. This breaks "logs every specialist it calls". | durability D-01, sonnet F5, prior |
| R-36 | S1 | CD | ST | `replay_audit_trace` truncates event data to 300 chars and drops causal sequence, plan version and action→approval links (`engine.py:200-224`). | durability D-07 |
| R-37 | S2 | CD | IP | An inbound dedupe-key collision silently drops a changed payload. | durability D-08 |
| R-38 | S2 | CD | IP | ERP quote IDs `Q-{vendor}-{rev}` collide across RFQs. | durability D-09 |
| R-39 | S2 | MF | ST | Lease expiry is inert at runtime (boot reclaim only). | durability D-05, architecture.md |
| R-40 | S2 | MF | ST | The AI cost cap is unenforced and excludes specialist usage. `policy.yaml` is unread although its comment says "read at boot". | durability D-10, haiku, hydrogen |
| R-41 | S3 | CD | ST | Connector telemetry coverage is incomplete (one aggregate span per ledger invocation). | durability D-02 |
| P-01 | + | — | IP/RT | POSITIVE: `send_email` survives SIGKILL at both ledger windows with exactly 1 message. Demo: 9 sends, 9 distinct keys. A stale nonce returns `STALE_NONCE`. Rev B selectively invalidates. | sonnet exp, w1-exec, safety |

## G. Operator experience
| ID | Sev | Class | Ev | Finding | Sources |
|---|---|---|---|---|---|
| R-42 | S1 (value) | MF | ST | The UI cannot create or cancel jobs; MCP only. PLANNING shows as Running. | ux O1 |
| R-43 | S1 (value) | MF | ST | The approval view lacks decision context: no rationale, alternatives, confidence or exact payload. No edit, no reject reason. | ux O3 |
| R-44 | S1 (value) | CD | ST | The report body is never rendered in the UI. | ux O4 |
| R-45 | S2 | MF | ST | Wait party and elapsed time, retries and per-job spend are not surfaced. | ux O2 |

## H. Evaluation
| ID | Sev | Class | Ev | Finding | Sources |
|---|---|---|---|---|---|
| R-46 | S2 | MF | ST | No variant generator and no changed-input evals. The oracle lint is lexical. | luna EVAL-01, prior |
| R-47 | S2 | DR | ST | The demo is scripted with full `goal_overrides`. "A plain-English goal became a typed plan" (`demo_script.md:47`) is falsifiable. | opus Q6 |

## I. Submission readiness
| ID | Sev | Class | Ev | Finding | Sources |
|---|---|---|---|---|---|
| R-48 | S1 BLOCKER | MF | ST | **No demo video**, and none was ever recorded. The rules make it mandatory. | hydrogen, haiku |
| R-49 | S1 potential | DR | RT | The **repo is PRIVATE**. The rules require only a "working repo" link. Judges probably cannot open it. | gh, haiku E0 |
| R-50 | S1 BLOCKER | MF | ST | Team names and affiliations are TBD. Team size 2–4 is a human check. | hydrogen, haiku |
| R-51 | S2 | CD | ST | The deck renders 11 slides (limit 8–10) with 4 `{{TBD}}`. The model list is wrong (defaults `gpt-5.4-mini`, `openai/gpt-oss-120b`). Overclaims: "V-X never contacted", "no engine change", "7 endpoints enabled", "every number cited". | haiku D1-D20, hydrogen, opus Q6 |
| R-52 | S2 | CD | ST | `make serve` with the shipped config is not a working agent: servers are `enabled:false` and `procure_package` is dropped (`cli.py:60-61`). | haiku |
| R-53 | S2 | DR | — | Cost and latency per run are ESTIMATE or replay only. Live is INCONCLUSIVE (no production key). | durability §4, haiku, PROGRESS |
| R-54 | S3 | MF | ST | Setup docs: Tesseract, env vars, `.env.example`, LICENSE, demo flags. PROGRESS:56 is wrong. | haiku |
| R-55 | S3 | DR | web | Kaya publishes a draft "Amber Computer" product page. Our claims must not imply endorsement or connection. | web-haiku |

## Prior claims (re-checked)
| Prior claim | Verdict |
|---|---|
| a) Unfamiliar-job planning missing | CONFIRMED (R-01) |
| b) Ends at PO draft | CONFIRMED (R-16), plus the amount is wrong (R-10) |
| c) `order_by_date` not enforced | CONFIRMED (R-11) |
| d) Chase ends after follow-ups | CONFIRMED (R-17, R-07) |
| e) Context caller-directed | CONFIRMED (R-23) |
| f) Revisions rerun rather than restructure | CONFIRMED (R-05) |
| g) No central approval | CONFIRMED, and worse: ungated sends are executed (R-28) |
| h) Disagreement and escalation incomplete | CONFIRMED, and worse: escalations are dropped (R-22) |
| i) State and dedup pass | CONFIRMED for email; new gaps R-37, R-38, R-30, R-32 |
| j) Span crash window | CONFIRMED x2 (R-35) |
| k) Economics inconclusive | CONFIRMED (R-53) |
| l) Production adapters and authz incomplete | CONFIRMED, not disqualifying (R-34, R-31) |

## Open disagreements for the council
1. **Which challenge to declare:**
   - 1.2: opus.
   - 1.3: hydrogen and the prior review.
   - 1.1: aspirational, conditional on a held-out pass (opus).
2. **What to build first, with about 4.5 days left:**
   - the submittal reply loop (prior review)
   - effect gate plus catalog planner (opus, sol)
   - correctness fixes on the flagship: PO amount, escalations, `order_by` (domain)
   - submission blockers first
3. **R-28 severity:** S1 now (safety-sol) or S2 now, S1 once plans are generated (sonnet).
4. **Proving unfamiliar jobs without a production key.** Replay serves only recorded goals. Groq strict JSON is untested (opus RX-3). Options:
   - a deterministic catalog planner
   - a Groq-backed planner
   - a human-in-the-loop "recipe pick" fallback
