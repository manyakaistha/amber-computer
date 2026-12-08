# Amber Computer: current conclusions and implementation plan

Date: 2026-12-02. Source: published main `196d7218e8d25e7df70e9cbf6f4e337e56cbe2bd`.

This note updates the [original audit](../2026-12-02-council/FINAL_REPORT.md), which inspected `82185471`. The original report remains historical evidence. Its open-defect list does not describe current main. This phase changed audit artifacts only. It did not implement product features, send real communications, publish, merge, or change accounts.

## Executive verdict

Amber has a working, durable construction-workflow engine with evidence tracking, approvals bound to rendered effects, revision handling, and restart recovery. It is still a sandbox product prototype. It cannot currently connect a customer's Gmail account, handle arbitrary construction work, or carry procurement through PO issue, supplier acknowledgment, and delivery.

The defensible investment argument is that the difficult execution controls already exist and can support real adapters. The missing commercial proof is whether one customer's actual inbox can drive a useful job through an observable business outcome. Adding many integration logos would not answer that question.

The first competition change should correct the proof exporter described below. The first product capability should connect one scoped mailbox to durable, cited job evidence. Follow that with approved outbound mail and a complete submittal reply-and-update loop. Keep procurement fulfillment and broader adaptive planning as separate milestones.

## What changed since the original audit

| Historical finding | Current conclusion at the target revision | Evidence |
|---|---|---|
| Engine dispatch has no central approval gate | Superseded. Dispatch receipts now bind approval to effects. Fresh demo records join all ten committed effects to consumed receipts. Enterprise approver authority remains incomplete. | [ledger.py](source-196d721/packages/amber_harness/src/amber_harness/ledger.py), [receipts.py](source-196d721/packages/amber_harness/src/amber_harness/receipts.py), [DB summary](db-summary.json) |
| PO includes the owner's leveling allowance | Fixed on the observed demo path. The V-B Rev B PO is DRAFT for $1,294,350, with quote terms and no issue timestamp. | [DB summary](db-summary.json) |
| Submittals have no reply/update loop | Superseded. An optional loop correlates replies, extracts evidence, requests update approval, and updates sandbox ERP records. It requires `await_replies` and externally submitted events. | [template](source-196d721/config/templates/chase_late_submittals.yaml:54), [reply service scenario](source-196d721/evals/test_r1_reply_loop.py:143) |
| Planning only selects templates | Incomplete description now. An opt-in catalog planner can compose bounded plans. It is off by default and excludes waits, fan-out, and plan revision. Its existence does not prove unfamiliar-job performance. | [catalog planner](source-196d721/packages/amber_harness/src/amber_harness/planner/catalog_planner.py:1) |
| Order-by dates are ignored; intake silently stalls | Source and current progress record include corrective slices. This resumed run did not independently exercise every intake/date case. Keep those regressions in the release gate. | [current progress](source-196d721/PROGRESS.md), [date acceptance tests](source-196d721/evals/test_r1_dates_award.py) |
| No deadline-driven days proof | A fresh bounded scenario now passed, including a reminder, escalation, revision, outage, actual process kill, and restart. Its specialists are stubs. | [scenario](source-196d721/evals/test_r1_days_scenario.py:1), [result](targeted.log) |

## Competition fit and Kaya relationship

The current official schedule confirms **December 6, 2026, 23:45 IST** as the Round 1 deadline. Teams choose one challenge. The brief permits sample data and mock specialists. Those permissions support a bounded Challenge 1.3 submission; they do not establish production readiness or the broader ambition of an unfamiliar-job agent.

Sources: [official dates](https://kaya-ai-grand-challenge.devpost.com/details/dates), [official brief](https://kaya-ai-grand-challenge.devpost.com/), and the [earlier captured rules](../2026-12-02-council/evidence/web/p_rules.html.txt). Direct HTTP fetches returned 403 during this run; the connected web search service successfully reopened the official dates and brief.

Kaya's commercial Amber is Kaya's own procurement product. The competition asks entrants to build an agent Amber could use. Our implementation is independent. Its inbound MCP server provides a compatible tool interface; that does not authenticate it to Kaya's private service. No authenticated Kaya connection was established in this audit. Missing Gmail, SAP, or Procore adapters are product gaps, not automatically submission disqualifiers.

| Requirement or outcome | Category | Current status and limit |
|---|---|---|
| Working repository and setup instructions | Mandatory submission | README exists. Fresh archived-source demo ran with existing local dependencies. Anonymous clean-clone setup was not rerun. |
| Video up to five minutes, deck of 8–10 slides, team details | Mandatory submission | Current docs describe a submission story. Final playable video, judge access, and completed team information remain unverified here. |
| Structured output and inbound MCP | Universal technical requirement | Implemented. The fresh demo drives real local MCP services. |
| Citations, confidence, escalation | Universal trust requirements | Implemented in bounded paths. Confidence is not a calibrated authorization rule. Coverage for arbitrary input remains unverified. |
| Human approval before irreversible effects | Track rule | Receipt gate implemented and observed on positive paths. User identity, roles, and enterprise authorization need a separate boundary. |
| Durable state and action trail | Track rule | Implemented in tested paths. The proof export has confirmed reporting defects. |
| Delay, changed evidence, outage, restart | Chosen Challenge 1.3 | Fresh deterministic days scenario passed. Specialists are stubs; the default demo does not itself show delayed replies. |
| Unfamiliar jobs with structural adaptation | Broader Track 01 ambition / Challenge 1.1 | Partial planning mechanism. No fresh live held-out proof; no composed waits or structural revision. |
| Autonomous context gathering across company systems | Broader ambition | Partial local tools. Production mailbox ingestion and company adapters absent. |
| Live Gmail, Slack, ERP, Procore, P6 | Production engineering | Absent as authenticated production integrations. Sandbox equivalents and extension points exist. |
| Tenant isolation, role enforcement, token lifecycle | Production engineering | Absent or partial. Static bearer authentication does not supply these controls. |
| Job creation and connection setup in operator UI | Product usability | Missing from the reviewed Mission Control flow. The UI primarily supervises existing jobs. |
| Issued PO, supplier acceptance, receipt of goods | Business completion | Absent from procurement workflow. The ERP server deliberately provides no PO issue tool. |
| Measured live-model economics | Reporting requirement / production planning | INCONCLUSIVE. This run used deterministic replay and made no live-model measurement. |

## Current gaps and defects, ranked

Severity describes impact on the named claim, not a universal priority across competition and production work.

| ID | Severity / type / status | Finding, consequence, and remedy | Acceptance predicate |
|---|---|---|---|
| C-01 | S1 product gap, absent | No authenticated mailbox ingestion or Gmail adapter. The customer must supply events. Add scoped OAuth and durable ingestion. | A permitted real message reaches the correct job with raw source, citations, and restart-safe replay. |
| C-02 | S1 product gap, absent | Procurement stops at draft. Add separately authorized issue, acknowledgment, and delivery stages tied to the authoritative system. | No "ordered" or "delivered" result without the corresponding external evidence. |
| C-03 | S1 claim gap, partial | Catalog planning cannot wait or structurally revise. Add versioned plans over approved capabilities. | A frozen held-out job needs no template edit, adapts to a changed event, and cannot expand authority. |
| C-04 | S1 enterprise risk, absent | A shared bearer and unused policy file do not enforce tenant/project roles or action mandates. | Two tenants and project roles cannot read, approve, or dispatch across their boundaries, including indirect tool and artifact paths. |
| C-05 | S1 release proof gap, unverified | Final submission assets and judge setup have not been revalidated here. | Playable video, correct deck/team details, and clean judge setup all match the release SHA. |
| C-06 | S2 confirmed defect | Per-job proof export compares all provider rows with only that job's ledger. It reports five false orphan rows for each default-demo job. Scope ownership explicitly and distinguish unrelated, owned, and genuinely orphaned effects. | Two jobs sharing provider databases produce no false orphans; a deliberately unledgered effect is still detected. |
| C-07 | S2 confirmed defect | Proof export groups the five `chase` effects under vendor=null and phase=chase. It reports a repeat despite five different recipient sets. Use durable logical-action identity including party and phase. | Distinct chasers pass; duplicate actions with different idempotency keys fail. |
| C-08 | S2 format gap, partial | A procurement bid without a PDF or XLSX fails evaluation. A Gmail connection alone will not fix ordinary text quotes. | Representative attachments work first. A separately supported text quote has exact EMAIL_SPAN evidence or an explicit clarification ticket. |
| C-09 | S2 completion risk, partial | Completion labels follow successful nodes and ledger modes, not a general domain predicate. A successful chase is not proof every item is resolved. | The goal specifies evidence for closure, unresolved items, and an explicit handoff. Reports distinguish each outcome. |
| C-10 | S2 production design risk, unverified | Sandbox lookup semantics do not transfer to Gmail or arbitrary third-party MCP tools. A send timeout can mean accepted-but-unrecorded. | Ambiguous acceptance pauses for reconciliation. Neither retry nor a negative search silently resolves uncertainty. |
| C-11 | S2 product gap, absent | No live Slack, Jira, or Linear adapter or connection setup. | A durable job transition produces one traceable notification or ticket through an installed, scoped adapter. |
| C-12 | S2 proof gap, unverified | Hand-authored planner replay and deterministic runs do not establish live generality or economics. | Frozen post-build tasks and clean live runs include model configuration, outcomes, errors, usage, and cost availability. |

Primary source references: [quote handler](source-196d721/packages/amber_harness/src/amber_harness/outbound.py:320), [completion](source-196d721/packages/amber_harness/src/amber_harness/completion.py:1), [proof export](source-196d721/packages/amber_harness/src/amber_harness/proof_export.py:43), [auth](source-196d721/apps/amberd/src/amberd/auth.py:1), [policy](source-196d721/config/policy.yaml:1), [enterprise limits](source-196d721/docs/architecture.md:268), and [ERP server](source-196d721/servers/mcp_erp/src/mcp_erp/server.py:1).

Search scope for absent adapters included the target revision's connector SDK, email server, harness, application startup, server configuration, and architecture. A schema string mentioning Slack is not a working adapter. Unrelated external code or unpublished customer infrastructure was not inspected.

## How the connected product should work

The customer authorizes our Google OAuth application. The server stores an encrypted refresh credential associated with that customer, mailbox, and project. Gmail OAuth 2.0 is separate from authenticating an MCP client to our application. Request `gmail.readonly` for ingestion, then `gmail.send` when sending is introduced. Add broader scopes only for demonstrated needs. Google verification and restricted-scope requirements depend on deployment and data handling; a test-user demo does not establish public-launch clearance.

Use Gmail's initial synchronization and history-based incremental synchronization. Persist messages before advancing the cursor. Normalize MIME bodies and attachments, retain raw evidence, deduplicate by mailbox and provider message ID, and quarantine ambiguous job matches. An early reply must remain durable while its outbound record is reconciled. Recover an expired history cursor through a controlled resynchronization. A push notification is a wake-up signal, not the evidence record.

For sending, render the exact packet, validate the actor's authority, obtain the required approval, and prepare the local effect record before the provider call. Store provider IDs and correlation markers. An acceptance timeout enters an explicit unknown-outcome state. Reconciliation can use provider evidence, but a missing search result does not prove non-delivery. Local transaction logs and adapter wrappers cannot create provider-side idempotency.

References: [Google scopes](https://developers.google.com/workspace/gmail/api/auth/scopes), [Google synchronization](https://developers.google.com/workspace/gmail/api/guides/sync), and [Gmail send](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send).

The application needs its own Gmail credentials and authorization flow. A Gmail connector available to a development assistant does not connect the Amber application or grant it credentials. I can implement and verify the software after implementation is authorized. The account owner must perform account consent or provide secrets through the supported secure flow. Neither account access nor permission to send real mail was exercised in this planning phase.

Prefer supported APIs for Slack and business systems. An adapter should translate tool inputs, normalized events, evidence, authority, and provider-specific reconciliation. MCP supplies transport and discovery; it does not supply those semantics. Browser automation is a controlled fallback for a required vendor portal. It needs site-specific verification, logged-in scope, failure handling, and approval before committing a purchase. An API wrapper cannot guarantee safe replay of an arbitrary website click.

Use Gmail or Outlook first, Slack or Teams for supervision, and the customer's construction system of record for business updates. Procore, Autodesk ACC, SAP, NetSuite, Vista, and P6 are customer-dependent choices. Jira and Linear are useful when the customer wants those trackers; they should not displace the procurement system by default.

## Final implementation milestones

Each milestone depends on its predecessor's predicate. No feature implementation occurred during this audit.

### M0: submit a truthful, reproducible Challenge 1.3 entry

- Outcome: judges can run the bounded days workflow and understand its limits.
- Scope: fix C-06/C-07, freeze the release SHA, rerun the days and connected paths, record the video, and verify deck, team details, repository access, and setup. Exclude new production adapters and "any job" claims.
- Code areas: `proof_export.py`, its service-level verification, demo script, README, and deck. Preserve the frozen blueprint.
- Roles: one implementation owner for the exporter, a Luna evidence checker, a Terra operator reviewer, and one person for submission assets.
- Acceptance: two jobs sharing provider databases yield correct effect ownership and logical counts. The video shows delay, approval, changed evidence, outage, restart, and a PO draft handoff. The submitted SHA matches the verified code.
- Recovery and risks: preserve a known passing release while correcting proof reporting. If the release scenario fails, narrow claims to what was observed. Do not claim the stub-specialist days scenario is a live vendor run.

### M1: one real inbox produces durable job evidence

- Outcome: a project user connects a controlled mailbox and sees real replies attached to the correct job.
- Scope: minimal authenticated actor/project boundary, OAuth connection state, encrypted credential storage, initial/history sync, MIME and attachment ingestion, provenance, and quarantine. Exclude automatic send and general multitenancy rollout.
- Code areas: new Gmail adapter and inbox worker, connector SDK, inbound event API, recipient-directory interface, and Mission Control connection/intake flow.
- Prerequisites: choose the test project, mailbox owner, and authoritative vendor directory. Replace assumptions that the directory is always a local ERP SQLite file.
- Roles: integration engineer, security reviewer, Luna fault/replay reviewer, Terra operator reviewer.
- Acceptance: duplicate delivery and restart preserve one ingested message; citations lead to the raw source; unrelated or ambiguous threads are quarantined. Revoked credentials pause only that connection. Cross-project event injection is refused.
- Recovery and risks: commit the ingestion record before cursor progress, buffer unmatched early replies, handle cursor expiry, and separate untrusted message text from policy instructions. A syntactically matching From header alone does not establish sender authority.

### M2: a useful two-mailbox job closes its reply loop

- Outcome: Amber sends an approved request, receives a real reply, proposes an evidence-backed update, and applies it after approval.
- Scope: exact-packet sending and unknown-outcome reconciliation as one capability; connect M1 events to the existing submittal loop. Prove attachment-based quotes separately. Plain-text commercial quote interpretation is an explicit additional slice. Add Slack notifications after durable transitions. Exclude PO issue and autonomous spending.
- Code areas: ledger/provider outcome contract, Gmail sender, reply normalization, `submittal_replies.py`, `submittal_nodes.py`, quote parsing, and notification adapter.
- Prerequisites: M1 and an authorized approver role. Do not use a confidence threshold as permission.
- Roles: one ledger/integration owner, a domain reviewer, Luna failure reviewer, and Terra end-to-end reviewer.
- Acceptance: mailbox A requests an update from B; B replies with a dated submittal statement; Amber correlates it, cites the text, asks approval, updates the intended record, and reports unresolved items. Changed content or evidence requires new approval. A stranger's reply changes nothing.
- Recovery and risks: crash after provider acceptance must not cause a blind resend. Test duplicate replies, missing headers, same-subject unrelated threads, token revocation, partial batches, and a quote clarification rather than a bid. A two-mailbox ping-pong alone does not satisfy this milestone.

### M3: procurement reaches the requested business outcome

- Outcome: the requested package is ordered or delivered, with evidence for the precise goal.
- Scope: add the chosen ERP's PO issue adapter, separate issue approval, supplier acknowledgment, amendments, and delivery/exception tracking. Exclude autonomous legal commitments beyond an explicit mandate and unrelated ERP breadth.
- Code areas: connector contracts, ERP adapter, procurement stages, domain completion predicates, timers, and operator report.
- Prerequisites: M2 and a named system of record. Decide whether the initial contracted outcome is "issued," "accepted," or "delivered."
- Roles: construction procurement expert, connector engineer, authority reviewer, and recovery reviewer.
- Acceptance: a draft never counts as ordered. Supplier acknowledgment matches the issued version. Partial or damaged delivery remains open or explicitly handed off. Domain evidence determines completion.
- Recovery and risks: issue acceptance can be ambiguous, just like email. An amendment invalidates affected approvals. Missing acknowledgment or delivery opens a durable escalation. Do not claim that sending a PO PDF proves contract acceptance.

### M4: bounded unfamiliar work adapts without a new workflow

- Outcome: an authorized construction task outside shipped templates produces and revises an executable plan.
- Scope: typed waits, bounded loops/fan-out, explicit goal predicates, capability discovery, plan versions, and structural revision. Exclude unlimited tool discovery and arbitrary self-authorization.
- Code areas: catalog planner, validator, graph/version migration, completion checks, context discovery, and evidence invalidation.
- Prerequisites: M2's reliable event/effect boundary. Use M3 capabilities only where they are actually available and authorized.
- Roles: planner architect, independent judge, safety reviewer, and delivery reviewer.
- Acceptance: freeze builders, catalog, and prompts before an independent reviewer creates held-out tasks. Include one new job type, a missing capability, contradictory specialist outputs, a changed deadline, and restart during a revised plan. Require correct positive completion as well as safe refusal. No template or source edits are allowed during the evaluation.
- Recovery and risks: validate every plan and every dispatch against current authority. A model cannot grant itself new permissions. Cancelled or superseded nodes cannot act. Retain prior plan evidence and an actionable handoff when revision is impossible.

### M5: a customer can operate the service under enterprise controls

- Outcome: multiple projects and organizations can use their own connections with enforceable access and supportable operations.
- Scope: tenant isolation through API, storage, search, events, queues, and artifacts; role-based approval; secrets lifecycle; backups and restore; retention; audit export; model-call budgets; and customer-selected adapters. Exclude an unsupported promise to integrate every enterprise system.
- Code areas: application auth, storage/query boundaries, worker identity, policy service, deployment, connector administration, and observability.
- Prerequisites: design the project/credential boundary in M1. Complete enterprise controls before any multi-tenant production launch. This milestone's position does not authorize deploying earlier slices without their required controls.
- Roles: security engineer, platform engineer, integration owner, and customer administrator.
- Acceptance: two-tenant adversarial scenarios cannot leak or alter data across boundaries, including search and asynchronous events. Restore from backup preserves pending effects and approvals. Revocation and budget exhaustion stop new actions visibly.
- Recovery and risks: verify credential rotation, provider rate limits, dead-letter recovery, data deletion, and restore around uncertain effects. Select OAuth verification and deployment requirements for the actual customer model.

## Deadline plan and additional backlog

Before December 6 at 23:45 IST, prioritize M0. Run the artifact/setup work alongside the exporter correction, then freeze one verified SHA and leave time for recording and upload. Do not put Gmail, Slack, full generality, and enterprise multitenancy on the Round 1 critical path. A live mailbox demo is a separate product milestone unless it is already complete and verified before freeze.

After M0, start M1, then M2. Useful additions beyond the original blueprint are a connection health/reconciliation inbox, a quarantine queue for ambiguous messages, explicit business completion contracts, project-scoped action mandates, and a capability-gap report. These solve concrete operator problems before more adapters are added. Specialist disagreement should preserve competing claims and ask for the discriminating evidence. A numerical confidence score must not decide which commercial commitment is authorized.

## Council disagreements and resolution

| Competing claims | Discriminating evidence | Resolution |
|---|---|---|
| Mock systems make the project invalid vs sufficient | Official challenge permits mocks and sample data; production review asks for real customer outcomes. | Eligible scope and product readiness are separate judgments. |
| No reply loop vs a working one | Target source plus fresh service scenario and ERP records. | Optional sandbox reply loop exists and works in its tested scope. Live ingestion remains absent. |
| No general planner vs "any job" | Catalog grammar and default flag. | Bounded composition exists; unfamiliar live adaptation is unproven. |
| Local ledger means exactly-once Gmail vs uncertain acceptance | Sandbox connector can look up a unique key; Gmail API does not offer that same application transaction. | Require explicit uncertainty and reconciliation. Do not inherit sandbox claims. |
| Five chasers are duplicates vs distinct actions | Provider recipients and ledger joins. | Five distinct recipients. Exporter grouping is wrong. |
| Every provider row in another job is unledgered vs job ownership error | Compare provider references with the global committed ledger. | No orphan in this observed demo; per-job exporter comparison is wrong. |

The final Luna review repeated two stale historical claims about reply-loop absence and old authority defects. Those portions were rejected against current source and fresh records. Agent agreement was not treated as proof. Broader authority gaps remain supported by current auth and architecture.

## Verification record and limits

Remote reviewers ran on `omarchyhost`, environment `00db11ec-50f2-48eb-bb74-aff1b2a7d2f8`, through the native host delegation service. Models were `gpt-6-luna` and `gpt-6.1-terra`, with high reasoning for reviews. The preflight Luna used medium. Linked worktree delegation was rejected by the host. Reviews therefore ran sequentially, read-only, using `git show`/`git grep` at the exact target commit. They made no source edits or test runs. Preflight's suggestion that the target object was unavailable was corrected when the next Luna verified it existed.

The coordinator verified on the local Mac, using a fresh `git archive` of the target commit and the existing virtual environment. This was not a fresh dependency-install or anonymous-clone proof. Selected archived source files were compared byte-for-byte with the target git objects in [source checks](source-checks.json). The doctor followed the parent repository for git status and reported older local HEAD; it was used for host/dependency checks, not source identity.

Actual executions:

1. The [exact demo command and configuration](verification-config.json) ran `scripts/demo.py --finish --ui none --no-hold` with unique output and ports, once to completion. [Log](demo.log), [exit](demo-exit.json), and [DB summary](db-summary.json) show both jobs SUCCEEDED, nine sandbox mail rows, one V-B DRAFT PO at $1,294,350, and ten consumed receipts joined by key and request hash. Procurement reports COMPLETED_WITH_HANDOFF. Approvals were scripted. No live Gmail or UI was exercised.
2. One [targeted command](targeted-command.json) ran the submittal reply service scenario and the days/restart scenario. [Result](targeted.log): two passed. [DB evidence](targeted-db-summary.json) shows two approved submittal updates and no PO in the reply test. Its follow-on job legitimately adds more chasers. The days test has three mail effects and one DRAFT PO. The days worker uses stub specialists and an actual process kill at a quiescent outage boundary; it does not prove every crash window.
3. Proof exports on the default demo reproduced C-06/C-07. [Countercheck](proof-countercheck.json) verifies zero provider rows missing from the global committed ledger and five distinct chase recipient sets. Export JSON and Markdown remain under [proof](proof/).

An initial detached demo launch ended before producing results and was replaced by the tracked foreground run. Initial diagnostic queries used incorrect schema names and were corrected after PRAGMA inspection. These were verification setup mistakes, not observed product failures. No full release suite or live-model benchmark was run. Existing historical suite counts are not claimed as newly verified here.

Remaining uncertainty includes real mailbox permission flows, sender authentication, MIME variety, production provider failure semantics, live unfamiliar planning, complete tenant isolation, final submission assets, and fresh-clone reproducibility. This is a focused resumption and synthesis, not a claim to have found every flaw.

**Build first:** correct the proof exporter for the competition release, then build one scoped Gmail inbox-to-evidence path. That sequence protects the current trust claim and addresses the largest gap between the working engine and a customer-usable product.
