# Amber workspace design plan

Owner brief: create a special hackathon interface that a new user can understand immediately. This delivery plans that work. It does not implement UI or certify functionality. [Issue #56](https://github.com/manyakaistha/amber-computer/issues/56) is the feedback and screenshot record.

## Product and design decision

The primary user is a construction operator supervising delegated procurement or submittal work. The judge sees the same interface. The primary job is to understand progress, inspect evidence, and make the next authorized decision.

Choose **Amber field desk**. Keep the existing charcoal identity and restrained amber. Borrow Adaption's inset navigation, precise menu families, tactile controls, and clear selected states. Use a quiet, readable task workspace. Make the evidence-backed recommendation changing after a revised quote the memorable moment.

The council considered a light instrument-lab layout and a graph-led command wall. The light option disconnects from the current identity. The command wall obscures the next decision and consumes small screens. The recommended option gives the task and its evidence the most space. See [Terra's comparison](council/terra-visual.md).

Use a single optional brand accent, such as a short liquid-metal Amber mark over a bounded gradient on the sample welcome panel. Keep decision content opaque and still. The app must remain complete without shaders, motion, network fonts, or backdrop filters. This is an operator application, so do not introduce a marketing landing page as a prerequisite to working.

## What the council established

The audit compared main `c883175`, E8 `c99579c`, and enterprise rollup `beb1bbf`. These are static findings. No app run, screenshot, contrast measurement, test, or performance run took place.

| ID | Priority | Evidence and user problem | Required change and acceptance |
| --- | --- | --- | --- |
| D01 | P0 | `panels/Overview.tsx:73-76` claims “Meets need date” from vendor presence. The summary can contradict decision evidence. | Use the selected vendor's persisted P80 forecast, need date, and basis. On-time, late, pending, and unavailable results must differ. Never infer schedule compliance from a recommendation. |
| D02 | P0 | E8 `Composer.tsx:65-76` selects file names without uploading bytes. | Implement the authorized upload/association path with #54 or visibly disable the control. Show “Attached” only after persistence to the intended job/project and successful evidence retrieval. |
| D03 | P0 | E8 `POST /api/jobs` can execute a supported plan immediately; Plan Review observes it. | Say what create does. Route actual plan-approval tickets to Decisions. Do not promise a preview-before-run barrier unless a separately persisted draft/approve protocol is implemented and verified. |
| D04 | P0 | E8 reconciliation reads include `UNKNOWN_OUTCOME` and `PREPARED`, but provider evidence is null and a resolution route is missing. | Show the exact unknown state and safe explanation. Never offer blind resend. Enable probe/resolve only after authorized server wiring and durable evidence exist. A lookup miss stays unknown. |
| D05 | P0 | E8 project header scopes create/connect, while GET lists cover all principal-visible projects. Selected-project filtering is pending in #54. | Server-filter jobs, evidence, inbox counts, and connections. Clear/abort old project requests and selections. A project picker must not create a false isolation claim. |
| D06 | P1 | E8 `App.tsx:67-73,101-134` stacks workspace navigation and nine job views. | Four global destinations and contextual job navigation. Every existing capability stays reachable, with its job/project context intact. |
| D07 | P1 | Main starts at the first API job or “No jobs to show yet.” E8 sample is behind technical onboarding. | Home leads with attention, active jobs, New job, and a labeled sample path. Explain zero jobs, zero attention, unsupported goals, and missing project/setup with useful actions. |
| D08 | P1 | Main header shows Live but lacks a persistent disconnected indicator; `useJob.ts` loads six resources in one `Promise.all`. | Separate initial loading, data freshness, SSE reconnecting, REST unavailable, and partial panel failures. Optional telemetry failure must not masquerade as no decisions. Preserve last known data with a timestamp and enforce freshness for writes. |
| D09 | P1 | E8 CLI mounts identity/vault but not Gmail/registry; completion accepted/delivered and owner/notification state are not backed by complete persisted paths. | Reuse connections and lifecycle code. Coordinate #54 wiring. Configured, connected, syncing, fixture, and unavailable states must be distinct. Keep unknown business outcomes explicit. |
| D10 | P1 | `Hitl.tsx` exposes technical test actions in history; approval details and current context need a single decision hierarchy. | Show the exact proposed effects, recipient, amount, terms, evidence/revision, and consequence before approval. Put stale-approval test actions under explicit demo controls only. Preserve nonce and receipt enforcement. |
| D11 | P2 | `styles.css` appends overriding layout rules and mixes compact 28–34px controls with small graph labels. | Consolidate tokens and component rules after baseline capture. Use readable body text, 44px primary touch areas, consistent spacing, and rendered contrast/zoom checks. Avoid adding another layer of overrides. |
| D12 | P2 | `Dag.tsx:96-105` assigns procurement phases to every workflow. | Use workflow-appropriate or neutral labels. A submittal job must describe its actual steps, waits, and completion criteria. Preserve technical graph inspection. |
| D13 | P2 | New navigation and local component state do not establish shareable job/view URLs. | Plan route-aware project/job/view/selection state with the existing stack. Support back/forward and reload into authorized context; invalid/deleted links recover predictably. Preserve drafts intentionally. |

P0 means a misleading or unsafe decision/action contract must be corrected before calling the redesigned path ready. P1 is core usability or integration. P2 is consistency and finish. Rendered defects remain hypotheses until observed.

Luna initially compared E8 UI with main's older route table. Sol checked the same revision and confirmed that E8 and #55 register the workspace routes. **Do not recreate those APIs.** Their remaining service, persistence, and scoping gaps are the actual work. Terra's “review a plan” proposal is adopted only for inspection and real server-issued approval tickets. The resolved source contracts are in [Sol's council resolution](council/sol-integration.md#council-resolution).

## Information architecture

Use four labeled global destinations: **Home**, **Jobs**, **Decisions**, and **Connections**. Put Settings, help, and demo controls in a lower utility group. Keep **New job** as an action. Default to labeled navigation, not a hover-only icon rail. A user may explicitly collapse it; keyboard users retain labels and accessible names.

Home is the workspace overview, not a KPI dashboard. Global Decisions is the cross-job inbox. Within a job, Decisions shows that job's requests. Keep a visible job title and breadcrumb so those scopes cannot be confused.

Within a job use **Summary**, **Workflow**, **Evidence**, **Decisions**, and **More**. More contains Plan, Timeline, Action history, Costs, and Completion/audit exports. Evidence includes search. Replace internal names such as HITL, ledger, and nonce with plain labels in normal use; retain their exact values in Technical details.

Desktop layout proposal:

```text
┌──────────────────┬───────────────────────────────────────────────────┐
│ Amber            │ Project selector    freshness/status     New job  │
│                  ├───────────────────────────────────────────────────┤
│ Home             │ Procure the electrical package                    │
│ Jobs             │ State + what Amber is doing + next expected event │
│ Decisions   [n]   │ Primary action and why it matters                 │
│ Connections      ├───────────────────────────────────────────────────┤
│                  │ Summary  Workflow  Evidence  Decisions  More      │
│                  │                                                   │
│                  │ Main task / proposal         Context inspector    │
│                  │ Sources and revisions        Amounts / dates      │
│ Settings / Help  │ Current meaningful changes   Relevant evidence    │
└──────────────────┴───────────────────────────────────────────────────┘
```

The inspector exists only when there is useful selection. Do not permanently reserve a blank column. At medium widths it opens as a sheet or stacks below content. At narrow widths use a labeled navigation toggle and full-width content; never hide decisions or approval consequences.

## Screen contracts

| Screen | What the user must understand | Main action and data dependency |
| --- | --- | --- |
| Home | What needs me, what is running, what is waiting, and what happened recently | Review next decision; New job or Try a sample job if empty. Counts derive from server records, not UI constants. |
| Jobs | Which jobs are active, blocked, waiting, complete, or unsupported | Open a job. Provide search and meaningful filters with deterministic ordering; show title, owner if known, status, next event, updated time. |
| Decisions | What is proposed, why, what will happen, and whether it is current | Review, then Approve/Reject when authorized. Show server actor; an editable display-name field cannot confer identity. |
| Job Summary | The business goal, current outcome, next action, amounts, dates, and freshness | Review the current proposal or inspect evidence. Keep vendor subtotal, allowances, leveled comparison total, PO funding cap, and model-spend budget distinct. |
| Workflow | Completed/current/waiting phases and what unblocks them | Inspect a step; graph is secondary disclosure. A wait is not an error or fake progress. Do not animate percent completion without a valid denominator. |
| Evidence | Which source/revision supports a claim and where it appears | Search/open a citation. Preserve authenticated PDF blob access, page/bbox coordinate handling, text-email anchors, back navigation, and selected source. |
| New job | Supported work, constraints, evidence accepted, and the actual create consequence | Create with a stable retry ID. Show missing fields/capability gaps on the created job. Unknown support must not look like successful planning. |
| Connections | Configured versus verified health, last successful check/sync, and affected work | Connect/check/reauthorize through real backend capabilities. Explain absent service wiring. Clear entered credentials; never echo them into screenshots or logs. |
| More views | Plan, changes, effects, cost basis, and proven business completion | Inspect/download. Drafted, sent/issued, accepted, and delivered are separate facts backed by receipts. Costs retain measured/imputed/unknown provenance. |

Onboarding offers a sample without demanding real-provider consent. It must still respect an authorized project when identity mode requires it. Use the shipped sandbox data through the real local app path. Label sample and mock-provider state consistently on Home, job detail, and evidence.

## Visual system

These values are design starting points, not contrast-tested tokens:

| Role | Starting value or rule |
| --- | --- |
| Canvas / task panel / raised panel | `#0b0d0f` / `#15181b` / `#1c2023` |
| Recessed field / outline | `#101315` / `#3b4244` |
| Main / supporting text | `#f2f1ec` / `#b9bdbd` |
| Brand / keyboard focus | `#e8b04b` / `#a8dff0` |
| Status | Semantic success/warning/error/inactive tokens with text and shape. Brand amber alone does not mean warning. |
| Type | Keep the local system sans as a robust base. Deliberately compare a locally bundled, licensed display face for task titles during the first visual slice. Do not add a network font dependency. |
| Scale | 15–16px body; 12–13px metadata; 28–36px task titles; tabular numbers for prices and dates. No tiny gray text for essential content. |
| Spacing | 4/8/12/16/24/32/48px; left-align reading content; right-align comparable numbers. |
| Shape | 12–16px task containers; smaller field/menu radii; capsules only for short segments and status. Avoid cards nested inside identical cards. |
| Controls | One filled main action per task area. Secondary, destructive, selected, focused, loading, and disabled appearances differ. Primary touch targets have 44px hit areas. |
| Motion | Prefer immediate navigation; brief 120–200ms local transitions only to explain state. No artificial wait or decorative progress. Respect reduced motion. These are targets, not measured timings. |

Adaption's app rail is opaque with inset shadows; it is not refractive glass. Adapt that material in charcoal. Hover, active route, focused control, pressed control, and disabled control must remain distinct. Use portal positioning and collision handling for anchored menus. Closing a menu restores focus to its trigger.

Choose native controls or a maintained accessible primitive when needed. The current app does not already depend on Radix/Base UI. Do not copy the reference app's whole framework or add several overlapping UI libraries. Record any new dependency, its license, supported React version, and the reason it is needed.

## Functional state model

| State | Required UI behavior | Evidence required during implementation |
| --- | --- | --- |
| Initial loading | Stable layout and named loading state, no fabricated counts | Delayed real endpoint response |
| Empty / unsupported | Explain absence and a valid next action | Zero jobs; no decisions; unsupported goal response |
| Partial failure | Show the affected panel and retry without erasing healthy work | Telemetry/citation failure while decisions remain available |
| SSE reconnecting / stale | Keep last successful data, show timestamp, refresh authoritative state on recovery | Disconnect only stream, then disconnect REST too |
| Permission denied | Explain role limitation and keep harmless read context | Viewer versus authorized reviewer against server auth |
| Decision sending | Prevent double submission; report only authoritative result | Repeated click, delayed response, request failure |
| Stale decision | Explain new evidence replaced it, disable obsolete approval, open current request | Revised quote while approval panel is open; HTTP 409 |
| Unknown effect | Say delivery is unknown; no auto-resend or success badge | Local adapter timeout after write, then reconciliation evidence |
| Project change | Abort/discard old requests, stream and selected artifact; rescope counts | Two authorized projects plus an unauthorized one |
| Upload pending/failure | Keep retry/recovery and actual accepted-file state | Real bytes, rejected type/size, failed association, later retrieval |
| Completion | Distinguish local draft from issued/accepted/delivered | Domain receipts and ledger history agree |
| Graphics unavailable | Same readable task and controls with a static mark | Reduced motion, WebGL failure, context loss, hidden tab |

## Delivery phases and ownership

Verify each phase before building on it. This table specifies future verification; none of these commands or paths was run in this planning task.

| Phase | Work | Owned files and dependency | Exit predicate and issue evidence |
| --- | --- | --- | --- |
| 0. Reconcile baseline | Refresh #32/#42/#54/#55; choose authorized matched frontend/backend; capture existing paths and a route/action inventory | Coordinator only: branch selection, shared contracts, progress records | Exact app SHA and release state recorded; baseline screenshots; existing capabilities mapped |
| 1. Define shell | Tokens, labeled rail, Home, job navigation, button/menu/dialog families; one complete sample job screen | Frontend shell worker: `App.tsx`, `styles.css`, new shell/components; coordinator owns dependency/lock changes | Home/job/empty/mobile usable; keyboard menu/focus path; issue before/after images; council critique resolved |
| 2. Repair truth | P80, amounts, freshness, truthful create/plan wording, partial loading, unknown-state rendering | State/summary worker: `Overview.tsx`, `useJob.ts`, `types.ts`, agreed `api.ts` changes | Required state scenarios agree with real local backend. No false on-time, attached, approved, sent, or complete claims |
| 3. Connect tasks | Job create/evidence ingestion, project filtering, connection health, decisions and authorized reconciliation | Separate backend owner after #54 release; separate job/decision UI worker. Serialize `rest.py`, `server.py`, `cli.py`, contracts and API adapter | Real local create → evidence → wait → decision → durable effect path; cross-project/permission/stale rejection proof |
| 4. Finish evidence | PDF/email citations, current revision, action history, completion/cost provenance, route restoration | Evidence worker: `Citations.tsx`, relevant `JobExtras.tsx` after explicit ownership split | Real citation opens correct source/location; back/reload works; exports and business outcome agree with durable records |
| 5. Brand and resilience | One optional accent, responsive/long content, reduced motion, no-WebGL fallback, failure recovery | Bounded worker with no shared-state writes; coordinator serializes integration | Before/after/state PNGs displayed in #56; keyboard/touch/zoom pass; effect cannot obscure or block approval |
| 6. Integrated handoff | Final connected rehearsal, scoped checks, coordinated full non-live gate, honest coverage record | Coordinator, one serial runtime slot | Exact final app SHA, commands, input, observed results, screenshots, remaining gaps, draft PR. No automatic merge |

Start with 2–3 bounded workers rather than one worker per screen. Each brief includes objective, authorized scope, paths, acceptance scenario, dependencies, limits, and no nested delegation. Workers write isolated worktrees and report compact results. The coordinator owns shared files, dependency versions, issue checkboxes, and integration. See [the complete handoff](handoff/VISHAL.md).

## Acceptance and screenshot scenarios

Use 1440×900 for a desktop baseline, 960×720 for a constrained window, and 390×844 for a narrow view. Also exercise 200% zoom and long job/vendor titles. These are chosen test viewports, not observed coverage.

1. Start from a clean local sandbox. A new observer can name the task, current state, and next action from the initial view within a five-second inspection. Record the observer's actual answer; do not manufacture a score.
2. With zero jobs, use New job or the labeled sample path. Exercise both a supported goal and a capability-gap response. Retry create after a response loss without creating duplicate work.
3. Inspect the current recommendation, selected vendor P80 versus need date, exact money breakdown, and cited source. Open the PDF at the correct highlight and return with context intact.
4. Receive revised evidence while a decision is open. Show the new recommendation and why it changed. Refuse the superseded approval. Approve only the current ticket; inspect the receipt and one intended local effect.
5. Simulate an ambiguous send through the local mock adapter. Observe UNKNOWN_OUTCOME, absence of auto-resend, and only the supported reconciliation behavior. Keep an unavailable action explicitly unavailable.
6. Interrupt the stream and then restart the local backend. Explain stale data and recovery. Resume from the event sequence without duplicating actions or losing the current job.
7. Change authorized projects and use viewer/reviewer roles. Check counts, list contents, URLs, evidence, and write permissions through server responses, including denied access.
8. Navigate with Tab/Enter/arrows/Escape, close overlays, restore focus, use touch, and reduce motion. Check no clipped primary action at narrow width or zoom.
9. Show a submittal workflow with its actual business states, then a completed procurement handoff. Draft, issued, accepted, and delivered labels must match evidence rather than a general SUCCEEDED status.

After every visual phase, publish actual PNGs in #56 using [the screenshot comment contract](handoff/SCREENSHOT_COMMENT.md). A local screenshot path or unrendered attachment link does not complete that requirement. Design mockups must be labeled as mockups and cannot substitute for connected app evidence.

During implementation, run affected non-live behavior checks and frontend typecheck/build. Use one coordinated final `scripts/verify.sh` on the actual integrated candidate. Follow current repository scripts if commands change. Preserve frozen blueprint files, deterministic calculations, and authorization checks. Do not weaken assertions to make a redesign pass.

## Cut line and remaining unknowns

Prioritize D01–D05, the understandable shell, and one complete revised-evidence/decision/recovery journey. Optional shaders, broad new integrations, and decorative dashboards follow that path. If a backend dependency remains held, publish the usable independent work and its limitation rather than inventing data or bypassing the hold.

Still unverified: rendered hierarchy and contrast, browser compatibility of effects, real attachment acceptance, full project selection, live provider behavior, exact final enterprise release state, and judge-accessible publication. The repository is private. Do not change visibility or send private screenshots to a public host. Live providers, real vendor communications, real POs, production writes, paid services, deployment, and merging require their existing owner gates.
