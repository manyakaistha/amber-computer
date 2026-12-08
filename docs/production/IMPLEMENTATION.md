# Production implementation record

This record accompanies the [production roadmap](ROADMAP.md). It lists what was delivered, the command that verified each part, and what remains unverified. Repository delivery and live customer acceptance are recorded separately. The append-only decision trail is `.audit/production-readiness.tsv`.

## Starting point

The connected, deterministic procurement demonstration and the simulated-days checks worked on the audited checkout. A baseline captured a real defect: a server started with `AMBER_ENV=production` still answered an unauthenticated job-list request (`.audit/production-baseline.json`). There was no deployable image, no runtime browser sign-in, no operational readiness, and the demonstration only killed the daemon while work was parked.

## Delivered

| Area | Delivered change | Main files |
|---|---|---|
| Production admission | `serve` refuses missing identity, static-token auth, chaos injection, fixtures, simulated clocks and unconfigured required services, and never binds its port (`test_production_profile.py`, real process) | `apps/amberd/src/amberd/production.py`, `apps/amberd/src/amberd/rest.py` |
| Installation and credentials | `amberd bootstrap` writes private (0700/0600) state and a separate secrets directory. `add-user`, `issue-key`, `revoke-key` and `deactivate-user` manage expiring, revocable, project-scoped credentials (`test_production_lifecycle.py`). Service credentials rotate and are not forwarded on redirect (`test_service_credentials.py`) | `apps/amberd/src/amberd/cli.py`, `apps/amberd/src/amberd/identity/vault.py` |
| Browser identity | Mission Control signs in at runtime through the identity API. No credential is compiled into the bundle or written to browser storage; it lives in the tab's memory, so closing or refreshing the tab signs out | `apps/mission_control/src/SessionGate.tsx`, `apps/mission_control/src/api.ts` |
| Operations | Liveness and readiness probes for scheduler, storage, free space and required services. A real specialist outage turns readiness to 503 and recovery returns it to 200 (`test_production_profile.py`). Scheduler, storage and free-space faults are implemented but **not** exercised by a fault test. Scoped job diagnostics record incidents and acknowledgements without approving or retrying work (`test_job_supervision.py`) | `packages/amber_harness/src/amber_harness/supervision.py`, `apps/mission_control/src/panels/Reliability.tsx` |
| Lifecycle | The supervisor owns signals, stops child processes and waits for cancelled work. Shutdown is logged and exits 0 | `deploy/runtime.py`, `packages/amber_harness/src/amber_harness/engine.py` |
| Deployment | Nonroot (UID 10001) image with `tini`, persistent state outside the image, same-origin Nginx edge with security headers and a 9 MiB body limit, read-only preflight, and production MCP configuration. Local ERP and schedule servers, which seed synthetic data, are never started | `Dockerfile`, `deploy/`, `scripts/deploy_check.py` |
| Resilience demonstration | Simulated days with two real SIGKILLs: one **inside** a provider send before the ledger commit, one at a parked outage boundary. Also covers a stale-approval replay and duplicate email redelivery | `scripts/reliability_demo.py`, [scenario scope](../reliability-demo/README.md) |
| Release command | One command runs the fresh-environment verifier, frontend build, connected demonstration, and, with `--image`, the nonroot, refusal and configured-ingress container gates. It records source hashes, logs and verdicts | `scripts/qualify_release.py`, `scripts/verify_container.py`. A CI workflow is included in `.github/workflows/production.yml` but has **not run** on a hosted runner |

## Defects found by running the real path

Narrow tests passed while each of these failed in the real path:

1. **Configured container never became ready.** The supervisor probed each local specialist at `/`. MCP servers answer only on `/mcp`, so `/` returned 404. `urllib` raises that as an exception, and the probe treated it as unreachable. Fixed in `deploy/runtime.py`. Regression test: `evals/test_production_deployment.py::test_startup_wait_treats_any_non_5xx_reply_as_serving`. Now part of the release gate through `image_configured_ingress`.
2. **Container verifier sent an out-of-contract budget.** `max_usd: 0` violates the tool schema minimum of 0.05 and returned 422. The verifier now sends the minimum with `dry_run: true`.
3. **Stale test expectation.** `evals/test_inbound_mcp_e2e.py` still listed two job templates after `amend_po` was added in `6bc8d61`. It failed identically on a clean HEAD worktree; the expectation now matches the shipped templates.
4. **Earlier review findings.** These covered shutdown cleanup, key-rotation lockout, stale readiness after recovery, and upload and secret handling in the container. They were fixed and covered by `evals/test_production_lifecycle.py`, `evals/test_production_profile.py` and `evals/test_service_credentials.py`.

## Verification record

| Check | Command | Observed result | Verdict |
|---|---|---|---|
| Upgraded resilience run, rows inspected directly | `uv run --all-packages python scripts/reliability_demo.py --dir <new dir>` | 11 steps PASSED. `mail.db`: 5 outbound messages with 5 distinct idempotency keys. Ledger `remind:V-B` COMMITTED `via=reconcile`. One PO: `V-B 1294350 DRAFT`. All proof consistency checks 0 (6 receipts minted, 6 consumed) | VERIFIED |
| Configured container through ingress | `uv run --all-packages python scripts/verify_container.py --image amber-computer:rc-20261208 --out <new dir>` | Bootstrap, readiness, 401 without credentials, scoped session, dry-run job, 2 MB upload read back by SHA-256, Chromium sign-in flow, `docker stop` exit 0 with logged daemon shutdown | VERIFIED |
| Full release qualification | `uv run --all-packages python scripts/qualify_release.py --out <new dir> --image amber-computer:rc-20261208 --require-browser` | Source HEAD `34e511b` plus the uncommitted tree (manifest `6c3e9652b1f489af…`), image `sha256:73db39c40b20…`. Fresh workspace gate: blueprint checks, codegen, lint, **927 passed, 0 failed** (8 live tests deselected). Frontend build, 11-step connected run, UID 10001, unconfigured refusal exit 78, configured ingress PASSED with graceful stop | VERIFIED |

The evidence (`qualification.json`, `source-manifest.json`, every gate log, the scenario record, proof export and container acceptance) is retained in `.audit/release-qualification-20261208/`. It was scanned for the generated credentials before being kept. The run took about 19 minutes for pytest on one workstation.

## Not verified

- **Tests changed after the final gate.** Two test-only edits came after the qualification run: a chaos-injection refusal case and a 300 s demo timeout. Both files were rerun and passed (2 passed).
- **CI workflow.** `.github/workflows/production.yml` has not run on GitHub.
- **Scheduler, storage and free-space readiness faults.** Implemented, but no test induces them.

- **Live customer acceptance (roadmap P7).** No real mailbox, ERP, schedule system, notification channel, OIDC provider or TLS front end was exercised. Follow the [acceptance protocol](ACCEPTANCE.md).
- **Live model behavior.** Every verified run used deterministic extraction, replay fixtures or no model at all. The held-out adaptive-planning suite (`evals/test_e7_adaptive_planning.py`) runs eight frozen scenarios against committed replay answers. A live run of it requires the owner's model credentials (`test_live_held_out_run`).
- **Multi-host operation.** The design is one active SQLite owner per store. High availability needs a separate storage and fencing design.
- **Absent-approver delegation and post-approval price change in the connected runner.** Both are in the acceptance matrix; neither is in the connected demonstration yet.
