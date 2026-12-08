# Amber production and long-running work roadmap

Amber should keep a construction job moving across delays, revisions, outages, and restarts, while keeping a person in control of consequential actions. A release is ready for a customer pilot when an operator can deploy it, sign in, connect authorized systems, complete a supported job, recover interrupted work, and restore its records without losing unresolved effects.

This roadmap extends the [enterprise roadmap](../enterprise-roadmap/README.md). Existing modules count as delivered code, not automatically as verified product outcomes. Release evidence must identify the source revision, configuration, inputs, command, observed records, and remaining limits. No ranking or production guarantee follows from a feature checklist.

## Definition of done

The release candidate must satisfy these observable gates:

1. Production startup refuses missing identity, unsafe authentication, simulated clocks, evaluation fixtures, unconfigured required services, and malformed operational limits before accepting jobs.
2. An administrator provisions a fresh installation without writing a secret into source, logs, a browser bundle, or a world-readable file.
3. A browser operator signs in at runtime. The server derives identity, project access, permissions, and audit attribution from the credential.
4. Unauthenticated clients cannot list jobs, inspect evidence, approve work, or access MCP tools. Cross-project and cross-company requests remain denied.
5. Readiness becomes unhealthy when the scheduler stops, storage fails, free space is below the configured minimum, or a required service is unavailable. Public probes reveal no customer records.
6. A first-class connected demonstration covers delayed evidence, a reminder, escalation, a revised quote, stale-approval invalidation, an outage, a real process stop and restart, and a final draft-order handoff. Its exported records prove the expected effects and identify all simulation and scripted approval.
7. Cancellation, retries, receipt expiry, unknown external outcomes, and changed instructions preserve the ledger and require new approval when the approved packet changes.
8. Backup, restore, migration, and rollback preserve pending approvals, receipts, waits, blobs, identities, and unresolved external effects. A restored installation completes a concrete job without repeating a confirmed action.
9. A container release runs without root, preserves state outside the image, uses one active owner per SQLite store, serves the browser and APIs under one origin, and shuts down child processes cleanly.
10. A release command and CI exercise source generation, invariants, behavior, frontend compilation, configuration validation, and the supported deployment path. Live acceptance is reported separately.

## Delivery sequence

| Phase | Deliverable | Acceptance evidence | State |
|---|---|---|---|
| P0 | Baseline and decision log | Pre-change production behavior recorded; existing connected run and recovery checks identified | Done: `.audit/production-baseline.json` |
| P1 | Strict production profile and bootstrap | Invalid configuration exits before bind; generated files are private; no default administrator secret | Delivered; see [record](IMPLEMENTATION.md) |
| P2 | Runtime browser authentication | Sign-in checks the real identity API; logout removes the credential; browser build contains no credential | Delivered; Chromium flow verified in the container |
| P3 | Health, operations, and graceful lifecycle | Scheduler, disk, DB, and configured-service faults change readiness; shutdown awaits cancelled work | Delivered; graceful container stop verified |
| P4 | Deployable release | Nonroot container, persistent state, same-origin ingress, configuration preflight, documented TLS and secrets | Delivered; configured ingress verified with synthetic input |
| P5 | Connected reliability demonstration | Reproducible step records and final provider/ledger checks across simulated days and process restart | Delivered: in-flight and parked kills, stale approval, duplicate email |
| P6 | Release verification | CI and local release commands fail on unsafe settings or broken behavior | Delivered: `scripts/qualify_release.py` verified; CI workflow written, not yet run |
| P7 | Customer acceptance | Actual mailbox, approver, system of record, notification channel, and model run pass the acceptance protocol | NOT VERIFIED: requires customer credentials and authorized accounts |

P1 through P6 are implementation work in this repository. P7 requires actual provider access and explicit real-world test recipients. An unattended code change cannot establish provider permissions, legal retention requirements, or business authorization.

## Complete product backlog

### Durable execution and recovery

- Persist job goals, deadlines, budgets, context, active plan, waits, approvals, effects, and explicit completion criteria.
- Recover the original job and actor context after process death. Keep the logical action key stable across retries and restarts.
- Test process death before provider dispatch, after acceptance, before ledger commit, and during reconciliation.
- Persist ambiguous effects as unresolved. Require provider evidence or an attributable operator decision before any retry.
- Preserve receipts and their expiry across restart. An expired or superseded approval cannot release an action.
- Invalidate affected outputs, approvals, and downstream steps after source revisions. Preserve unaffected work.
- Detect lost wakeups, duplicate events, out-of-order events, stale replies, empty results, and delayed provider visibility.
- Support safe cancellation, truthful partial outcomes, compensation proposals, and an explicit recovery runbook.
- Keep one active database owner. Add distributed storage and fencing only after a separate migration design and failure test.

### Planning and judgment

- Discover context through an authorized capability catalog. Show missing information and unsupported capabilities before execution.
- Make plans explain their required systems, reads, writes, waits, limits, completion evidence, and approval gates.
- Validate generated plans against tool schemas, authority, available services, budget, node limits, and allowed effects.
- Replan when evidence changes, without altering effects already dispatched or silently reusing an old approval.
- Support bounded loops, deadline-aware reminders, business calendars, approver delegation, and ownership escalation.
- Compare conflicting specialist conclusions against their evidence. A disagreement remains visible until resolved.
- Evaluate unfamiliar goals on withheld scenarios without changing prompts, templates, or recordings after seeing the cases.
- Publish abstention, handoff, failed-job, and human-intervention results alongside successful outcomes.

### Construction outcomes

- Chase submittals through verified replies, approved log updates, schedule exposure, and unresolved commitments.
- Prepare and distribute approved RFQs. Preserve communication history and attachment versions.
- Extract representative PDF, scanned PDF, spreadsheet, and email quote formats with source anchors and uncertainty.
- Compare scope, exclusions, terms, validity, taxes, owner adders, lead times, schedule exposure, and commercial limits.
- Separate vendor price from leveled comparison cost. Enforce budget and date constraints before approval.
- Distinguish drafted, issued, acknowledged, partially delivered, delivered, cancelled, and handed-off orders.
- Gate issue, amendment, cancellation, and record updates separately against the exact proposed packet.
- Track supplier acknowledgments, quantity changes, shortages, partial deliveries, and unresolved discrepancies.

### Identity and application security

- Require authenticated users, project roles, tenant isolation, attributable approvals, revocable credentials, and project mandates.
- Keep secrets encrypted in the credential vault. Support key rotation, revocation, token refresh, and ownership transfer.
- Support API keys for service access and verified OIDC for company sign-in. Qualify SAML and provisioning separately.
- Refuse open or legacy authentication in production. Apply browser origin and host checks, request limits, and security headers.
- Never compile credentials into the frontend. Keep browser sessions scoped to the tab unless an approved session design replaces them.
- Treat emails and documents as untrusted data. Restrict tool authority independently of instructions inside source content.
- Apply file limits, MIME checks, quarantine, approved outbound destinations, and explicit uncertain-send handling.
- Review browser automation and remote MCP destinations for SSRF, permissions, credential disclosure, and write ambiguity.

### Operator workspace

- Provide runtime sign-in, project selection, plain-language intake, plan review, and an exception queue.
- Show the exact recipients, attachments, commercial totals, actions, and supporting evidence before approval.
- Explain why a job is waiting, who owns the next action, when it will wake, and what remains unfinished.
- Show live connection health, quarantined events, failed ingest, unresolved external effects, and reconciliation evidence.
- Preserve ownership and escalation assignments. Notify the responsible person through a verified channel.
- Provide searchable evidence, source viewers, accessible keyboard interaction, audit export, and completion reports.
- Test loading, offline, authorization failure, empty, stale, retry, and recovery states with the real backend.

### Integrations and operations

- Pin MCP contracts and propagate trace identity. Authenticate configured remote endpoints without storing credentials in YAML.
- Connect customer mail, ERP, schedule, document, and notification systems using confirmed provider contracts.
- Persist inbox cursors, deduplicate replies, correlate jobs, preserve raw messages, and quarantine ambiguous matches.
- Declare source freshness, last successful synchronization, recovery actions, and provider-specific delivery limits.
- Enforce model and project budgets, invocation limits, rate limits, retries, timeouts, and concurrency ceilings.
- Record unavailable prices honestly. Measure live usage separately from replay and subscription-imputed costs.
- Monitor scheduler state, storage, stalled jobs, failed nodes, unresolved effects, overdue decisions, and integration health.
- Back up every state store and blob directory. Encrypt backup storage and manage signing and encryption keys separately.
- Test restore to a fresh installation. Define customer-specific recovery time, data loss tolerance, retention, and deletion.
- Supply deployment, TLS, DNS, secret injection, updates, rollback, incident response, and support instructions.

## Release and evidence policy

Use `VERIFIED`, `NOT VERIFIED`, or `INCONCLUSIVE` for each acceptance gate. Record exact commands and inspect resulting state. Passing a synthetic test verifies that scenario and its connector contract. It does not prove an external service has identical delivery semantics.

The [implementation record](IMPLEMENTATION.md) will list completed changes, commands, and open acceptance work. The append-only decision trail is `.audit/production-readiness.tsv`. The frozen implementation blueprint remains unchanged.
