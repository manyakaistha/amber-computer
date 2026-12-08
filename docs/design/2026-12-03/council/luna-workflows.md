# Mission Control workflow audit

Scope: source audit of `main` at `c883175` plus read-only comparison with `origin/feat/e8-mission-control-ux`. No branch switch, application run, or rendered inspection was performed. Findings below are source/contract observations; visual hierarchy and actual runtime behavior remain unverified.

**Council correction:** Sol checked the paired E8 and rollup backend. Both contain the workspace routes. The first finding below is a cross-version compatibility risk, not missing route implementation on E8/#55. The older-main README also cannot establish the newer planner's entire capability. Use the same-revision contracts and [adjudicated plan](../PLAN.md), including the create-and-execute versus real approval-ticket distinction. Keep the P80, names-only attachment, prioritization, and freshness findings.

## Findings

### Compatibility risk — E8 UI cannot use the older main backend

**Evidence:** Feature `apps/mission_control/src/api.ts` lines 72–96 calls `/api/workspace/*`, `POST /api/jobs`, `/api/jobs/{id}/plan-review`, `/approval-packets`, `/timeline`, `/evidence/search`, `/completion`, and `/audit-export`. The current backend route table in `apps/amberd/src/amberd/rest.py` lines 581–600 exposes the existing job read/write endpoints only; none of those workspace routes are registered. The feature adds workspace tabs and creation flows in `apps/mission_control/src/App.tsx` lines 101–110 and 130–133.

**Impact:** On this backend, Next actions, onboarding, connection management, new job, plan review, search, and audit views cannot load or submit successfully. This is a hard integration blocker, not merely an empty-state polish issue. The existing MCP `create_procurement_job` tool is not equivalent to the proposed REST create contract (`apps/amberd/src/amberd/server.py` lines 126–161).

**Remedy:** Treat the feature as requiring a paired backend/API contract milestone. Publish route schemas, auth/project scoping, error semantics, idempotency behavior, and persistence sources before relying on these views. Until those endpoints exist, label the workspace as unavailable rather than making controls appear live.

**Acceptance:** Against the intended amberd build, every new route is registered and documented; each view distinguishes unsupported/unavailable from empty data; create/connect/action flows produce persisted records and return contract-conforming responses, with project authorization enforced server-side.

### P1 — New-job composer implies free-form planning and attachment support beyond the documented engine scope

**Evidence:** Feature `apps/mission_control/src/panels/Composer.tsx` lines 65–76 asks for a plain-language goal, accepts budget/deadline/approver and a file input, and offers “Create job and review plan.” Lines 72–75 explicitly say files are names only and not uploaded yet. Root `README.md` lines 53–57 states workflows come from shipped YAML templates, free-text goals are not compiled into a plan, and demo input is limited to `fixtures/rendered`; lines 111–112 describes catalog planning as bounded and off by default. The current MCP intake in `apps/amberd/src/amberd/server.py` lines 126–161 can open a capability-gap ticket when no supported plan exists.

**Impact:** The form invites an “any procurement / attach files / review a plan” mental model that the current product does not guarantee. Users may believe the selected file informed the job or that any goal can be executed, even where the engine only produces a capability-gap ticket.

**Remedy:** Make supported job types and actual admission behavior explicit before submit; explain that selected files are not ingested in this flow and provide the real supported upload route if one is available. After create, show whether Amber compiled a plan, needs missing fields, or cannot support the goal.

**Acceptance:** For supported and unsupported sample goals, the screen reports the backend outcome without implying a plan exists; no selected file is represented as attached until bytes and metadata have been accepted and associated with the job; all optional fields map to documented request fields.

### P1 — Procurement overview reports delivery compliance without reading schedule risk

**Evidence:** Current `apps/mission_control/src/panels/Overview.tsx` lines 73–76 labels the fact “Delivery risk P80” but renders `Meets need date` whenever a recommendation has a vendor. It does not read the `schedule_risk` node or compare its P80 date with the need date. `docs/architecture.md` line 300 says P80 is read from the schedule-risk node drawer or risk-register report and there is no fan chart.

**Impact:** A vendor recommendation is not proof its P80 meets the need date. The overview can present a decision-critical schedule claim as settled while the source evidence may show late delivery or missing schedule data.

**Remedy:** Derive the summary from the schedule-risk output and its need-date comparison; show the date and an explicit unknown/pending state when output is absent. Avoid asserting “meets” from vendor presence alone.

**Acceptance:** Fixtures covering on-time, late, unavailable, and pending risk produce corresponding summary states; displayed P80 and need date agree with the cited risk-register/node output.

### P2 — Job list, workspace entry, and first useful action are weakly prioritized

**Evidence:** On current `main`, `apps/mission_control/src/App.tsx` lines 31–40 defaults to the first returned job and lines 57–60 order tabs Workflow, Evidence, Decisions, Ledger, Economics. The executive summary puts the current decision first only when there is an actionable ticket (`apps/mission_control/src/panels/Overview.tsx` lines 67–70). The feature adds a Jobs/Workspace split with Workspace secondary to an existing job, and puts Next actions as a nested workspace tab (`origin/feat/e8-mission-control-ux:apps/mission_control/src/App.tsx` lines 37–45, 85–89, 101–110).

**Impact:** A first-time operator with no job lands on a blank job state; a returning operator with many jobs lands on whichever job the API returns first rather than the most actionable one. Creating work or finding overdue actions is hidden behind a second navigation layer.

**Remedy:** Define a single operator landing priority: actionable approvals/external waits first, then active jobs, then create/connect onboarding for empty state. Make the ordering explicit and stable instead of relying on API order; surface next action count at the top level.

**Acceptance:** With zero jobs, the primary CTA leads to a supported onboarding/create path; with mixed active/completed jobs, the most urgent actionable item is discoverable immediately; job ordering and urgency labels are explained and deterministic.

### P2 — Offline/reconnecting state is ambiguous in the current header

**Evidence:** Current `apps/mission_control/src/App.tsx` line 74 renders “Live” only when `data.live` and lines 78–82 show a reconnect banner only for request/list errors. `offline` is also derived from `data.dag && !data.live` at line 52, but that state is used in overview and decision disabling without a persistent header status. Feature branch adds an explicit “Offline, reconnecting” header state at `App.tsx` lines 90–92.

**Impact:** During stream loss before a request fails, the operator may see cached data without an obvious indication that it is stale, and may not understand why controls are disabled.

**Remedy:** Keep the feature branch’s explicit status indicator and include last-updated time / cached-data label so “not live” is distinguishable from loading and hard offline.

**Acceptance:** Simulate stream loss while REST remains available and complete outage; each state has a visible, accurate label, cached-data freshness, and appropriate write-control behavior.

## Branch comparison summary

`origin/feat/e8-mission-control-ux` adds workspace navigation, onboarding, new-job composition, next-actions/connections, plan review, timeline, evidence search, completion/audit, resilience helpers, and credential-field clearing. The credential clearing change is directionally sound (`Onboarding.tsx` lines 67–75). The same branch also provides the paired routes, as confirmed during council resolution. It increases the navigation surface substantially, so address task priority as part of its information architecture rather than adding more top-level tabs.

## Rendered findings status

**Not assessed.** Per planning-only scope, no browser/app was run. This audit does not claim visual rendering, responsive behavior, actual endpoint responses, or successful user-path behavior.
