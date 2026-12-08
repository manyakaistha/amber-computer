# Amber Computer runtime audit · w1-exec · 2026-12-02

All commands ran from `/home/manya/amber-computer`. In commands below, `W=audit/2026-12-02-council/workers/w1-exec` and `V=var/audit-w1`.

## 0. Checkout and prior research

- Ran `hostname`, `whoami`, `pwd`, `git rev-parse HEAD`, `git branch --show-current`, `git status --short | head -30`, `git status --porcelain --untracked-files=no`, `git rev-parse origin/main`, and `git log --oneline origin/main..HEAD`.
- `omarchyhost`, `manya`, `main` at `82185471c92ea1f53f9057bdf0f4b59c9d9041bd`, matching expected HEAD and the local `origin/main` ref. No tracked changes or local-only commits relative to that ref. The initial status was `?? reports/` and `?? research_notes/`. No checkout or fetch was required.
- Ran `du -sb -- 'reports/Amber Track 01 gap review.md' 'research_notes/Amber Track 01 gap review/'` (15,902 and 30,264 bytes). Both directories existed and were untracked.
- Ran `cp -- 'reports/Amber Track 01 gap review.md' "$W/prior/"` and `cp -r -- 'research_notes/Amber Track 01 gap review/' "$W/prior/"`, then `cmp -- 'reports/Amber Track 01 gap review.md' "$W/prior/Amber Track 01 gap review.md"` and `diff -qr -- 'research_notes/Amber Track 01 gap review/' "$W/prior/Amber Track 01 gap review/"`. Both comparisons exited 0 with no differences. The folder contained `official.md`, `fit.md` and `proof.md`.

## 1. Host and preflight

- Ran `nproc`, `free -g`, `df -h .`, `uptime`, `uv --version`, `python3 --version`, `node --version`, `npm --version` and `tesseract --version | head -1`. Observed 4 CPUs, 7 GiB RAM (4 GiB available), 15 GiB swap, 345 GiB disk available of 446 GiB, and initial load 0.11 / 0.11 / 0.16. uv 0.13.7, Python 3.14.8, Node v26.12.0, npm 11.19.1, Tesseract 5.5.3. The gate selects Python 3.13 by default (`scripts/verify.sh:13–21`).
- Ran `uv sync --all-packages 2>&1 | tee "$W/logs/sync.log"`. Output was `Resolved 91 packages in 8ms` and `Checked 87 packages in 5ms`.
- Ran `uv run python .claude/skills/verify-amber/scripts/doctor.py --json > "$W/logs/doctor.json"`. It reported `"ok": true`, `"failed": []`, zero stray processes, clean EOL check, and `load1=0.16 load5=0.12 on 4 CPUs (4% of capacity)`. Git WARN listed untracked `audit/`, `reports/`, and `research_notes/`. No preflight contention.

## 2. Gate

- Ran once with pipefail: `make verify 2>&1 | tee audit/2026-12-02-council/workers/w1-exec/logs/gate.log`. Exit 0.
- Exact final pytest line: `================ 317 passed, 5 deselected in 400.44s (0:06:40) =================`.
- `== verify: ALL GREEN (/home/manya/amber-computer)`. Blueprint verifier 8/8, codegen matched, lint checked 166 runtime files. Pytest selected all 317 non-live tests from 322 collected on Linux with Python 3.13.18. Counts match the baseline in `PROGRESS.md:59,61`. Dedicated OCR tests completed in the gate with no timeout, so no rerun.
- One full non-live gate run on this checkout and host, including sandbox end-to-end cases and real local OCR. The duration is the pytest wall time printed by that command. No performance comparison was made. Live tests were deselected and are UNVERIFIED here. Pipeline stages and marker selection are in `scripts/verify.sh:15–30`.

## 3. Real demo path

Both commands used pipefail. `ss -ltnp` before each found no listeners on 18700, 15173 or 18710. Both target directories were absent before their respective `--fresh` runs. Evidence is in `logs/ports-before-demo-*.log`, `logs/demo-*.log` and `logs/demo-*-db.txt`.

```sh
uv run --all-packages python scripts/demo.py --fresh --no-hold --ui none --dir var/audit-w1/demo-a --amberd-port 18700 --demo-port 18710 --ui-port 15173 2>&1 | tee "$W/logs/demo-a.log"
bash "$W/inspect-db.sh" var/audit-w1/demo-a > "$W/logs/demo-a-db.txt"
uv run --all-packages python scripts/demo.py --fresh --no-hold --ui none --dir var/audit-w1/demo-b --amberd-port 18700 --demo-port 18710 --ui-port 15173 --finish 2>&1 | tee "$W/logs/demo-b.log"
bash "$W/inspect-db.sh" var/audit-w1/demo-b > "$W/logs/demo-b-db.txt"
```

The inspection script calls `sqlite3 -batch -bail -readonly -header -column` against the run databases. Counts below use `jobs.job_id`, `json_extract(jobs.goal_spec,'$.job_type')`, `jobs.status` and `dag_nodes.status`. The terminal success literal is `SUCCEEDED` (`packages/amber_harness/src/amber_harness/events.py:179–193`, `packages/amber_schemas/src/amber_schemas/contracts/harness.sql:18–27`).

### Demo A

- Exit 0. Stdout: `job #1: Rev B landed, recommendation flipped, award ticket OPEN for the presenter` and `job #2 job_01M8TPDGZKMNZJKZTHHE6R3YRF: late-submittal chase SUCCEEDED`.
- Job #1 `job_01M8TPD18YBB911F95QYD1RWG3`, `procure_package`, **WAITING_HUMAN**, nonterminal. 27 nodes: 25 SUCCEEDED, `hitl_award` WAITING, `po_draft` PENDING. Open `waits.wait_kind=HITL` on the V-B Rev B award. Five external EVENT waits satisfied.
- Job #2 `job_01M8TPDGZKMNZJKZTHHE6R3YRF`, `chase_late_submittals`, **SUCCEEDED**, terminal. All 9 nodes SUCCEEDED, both waits SATISFIED.
- `hitl_requests.trigger_type` is `IRREVERSIBLE_ACTION` for all four rows. Job #1 `status`: RFQs APPROVED, V-C Rev A SUPERSEDED, V-B Rev B OPEN. Job #2: 5 submittal follow-ups APPROVED.
- `idempotency_ledger`: Job #1 4 and Job #2 5 `connector=email`, `action=send_email`, `mode=COMMIT`, `status=COMMITTED`. Nine rows total. `event_log.dedupe_key`: 30 non-null, 30 distinct.
- `purchase_orders`: zero rows, drafts and issues. `po_approvals`, `po_voids`, `erp_idempotency` and `submittal_drafts` empty. `submittals`: 40 rows, all 40 have `last_activity_at`.

### Demo B, with `--finish`

- Exit 0. Stdout: `job #1: Rev B landed, recommendation flipped, award ticket approved` and `job #2 job_01M8TPEMEAPNYK9MVP56543WD4: late-submittal chase SUCCEEDED`.
- Job #1 `job_01M8TPE4PAPAXPDV9WT4D8P5HB`, `procure_package`, **SUCCEEDED**, terminal. All 27 nodes SUCCEEDED, including `hitl_award` and `po_draft`. No open waits.
- Job #2 `job_01M8TPEMEAPNYK9MVP56543WD4`, `chase_late_submittals`, **SUCCEEDED**, terminal. All 9 nodes SUCCEEDED, both waits SATISFIED.
- `hitl_requests.trigger_type` is `IRREVERSIBLE_ACTION` for all four rows. Job #1 `status`: RFQs APPROVED, V-C Rev A SUPERSEDED, V-B Rev B APPROVED. Job #2: 5 submittal follow-ups APPROVED.
- `idempotency_ledger`: same grouping of nine committed email sends as A, plus Job #1 `connector=erp`, `action=create_po_draft`, `mode=DRAFT`, `status=COMMITTED`. Ten rows total. `event_log.dedupe_key`: 33 non-null, 33 distinct.
- `purchase_orders`: one `po_number=PO-DC02-000123`, `status=DRAFT`, `vendor_id=V-B`, `erp_item_id=EQ-26-2300-002`, `budget_code=26-2300-002`, `amount_usd=1318350`, `issued_at=NULL`. Zero rows qualifying as issues. One `po_approvals` row, linked by `po_number` and `hitl_approval_id` to the approved Rev B ticket. `purchase_orders.idempotency_key` equals the draft's `idempotency_ledger.idem_key`. Zero `po_voids`, `erp_idempotency` and `submittal_drafts` rows. All 40 `submittals` rows, including `last_activity_at`, matched A byte-for-byte in the ordered query output.

### Both demos

- `mail_messages.direction='OUTBOUND'`: 9 per run, all 9 `idempotency_key` values distinct and non-null. Duplicate-key query returned zero rows each. The four RFQ recipients were `rfq@northline-electrical-supply.sandbox.invalid`, `rfq@meridian-power-systems.sandbox.invalid`, `rfq@cobalt-switchgear-co.sandbox.invalid` and `rfq@ridgeway-electric-mfg.sandbox.invalid`. The five follow-ups went to Northline again and the `architect`, `engineer`, `gc` and `owner` addresses at `project-alpha-data-center-phase-2.sandbox.invalid`. Every `message_id`, `to_addrs`, `subject` and key is in each DB log.
- Per-job node and wait rows, ticket IDs and titles, full ledger rows and all submittal rows are in `logs/demo-a-db.txt` and `logs/demo-b-db.txt`. Table-list and submittal-row comparisons used `diff -u` over the corresponding `sed` slices of the logs. Both produced no differences.
- Observed table lists in A and B:

| Database | Tables |
|---|---|
| `harness.db` | `artifacts`, `checkpoints`, `citations`, `dag_edges`, `dag_nodes`, `entities`, `entity_aliases`, `event_log`, `hitl_requests`, `idempotency_ledger`, `jobs`, `node_reads`, `sqlite_sequence`, `telemetry_spans`, `waits` |
| `mail.db` | `mail_inbound`, `mail_messages`, `sqlite_sequence` |
| `erp.db` | `budget_lines`, `equipment_items`, `erp_idempotency`, `erp_meta`, `po_approvals`, `po_voids`, `project_parties`, `purchase_orders`, `quotes`, `rfq_invitations`, `rfq_packages`, `submittal_drafts`, `submittals`, `vendors` |
| `schedule.db` | `package_tasks`, `proposal_keys`, `sched_meta`, `sched_relationships`, `sched_tasks`, `schedule_proposals` |
| `vault.db` | `artifacts`, `sqlite_sequence`, `vault_meta` |

- `scripts/demo.py:229–254,264–297` selects deterministic replay, launches the fixture endpoints, drives the jobs, and checks ports after teardown. `scripts/seed_alpha.py:129–146` leaves the award open by default, awaits terminal success with `--finish`, and separately approves and awaits the chase.
- `config/templates/procure_package.yaml:99–106` makes the approved award a prerequisite of the final PO draft. `packages/amber_harness/src/amber_harness/outbound.py:424–432` uses ledger mode DRAFT. `servers/mcp_erp/src/mcp_erp/store.py:218–255` writes the draft and its approval, using `purchase_orders.idempotency_key` directly.
- `config/templates/chase_late_submittals.yaml:27–50` ends at the report after sending follow-ups. `packages/amber_harness/src/amber_harness/submittal_nodes.py:111–150` sends approved mail and reports counts, party names and selected IDs. Reply processing, reply-driven updates and per-submittal risk were outside the observed terminal demo result. Seed rows are defined in `servers/mcp_erp/src/mcp_erp/seed.py:102–118,138–143`.

## 4. Inbound MCP

- `ss -ltnp` found port 18701 free. Ran `python3 "$W/run-probe.py" 18701 2>&1 | tee "$W/logs/probe-mcp.log"`. It used a generated local `AMBER_TOKEN` and started `uv run --all-packages amberd serve --db var/audit-w1/probe/harness.db --mail-db var/audit-w1/probe/mail.db --port 18701`. It invoked `uv run --all-packages python "$W/probe.py" 18701`, passing `Authorization: Bearer <generated>` through the MCP SDK's Streamable HTTP client to `http://127.0.0.1:18701/mcp`.
- The first `list_tools` call returned but rendering failed with `AttributeError: 'Tool' object has no attribute 'inputSchema'`. The runner stopped its server. Verified zero jobs with `sqlite3 -readonly var/audit-w1/probe/harness.db 'SELECT count(*) FROM jobs;'` and a free port. Corrected the worker client to the installed SDK's snake_case attributes and restarted the same isolated probe on the same port and DBs. The retry exited 0. First-attempt logs are preserved.
- Inbound bearer authentication is configured by `AMBER_TOKEN` (`apps/amberd/src/amberd/cli.py:79–96`, `apps/amberd/src/amberd/auth.py:19–46`). Server log: `amberd HTTP auth enabled: static bearer token required`. The runner removed inherited `AMBER_*` settings before adding its local token. It used repository default config with no outbound endpoints enabled. `list_capabilities` advertised `chase_late_submittals` and `rfq_round`, with `SPECIALISTS_OFFLINE`. The default config disables endpoints, so the CLI drops `procure_package` (`config/servers.yaml:1–13`, `apps/amberd/src/amberd/cli.py:34–62`).

Nine names from `list_tools`. Required fields are on the left of the slash and optional fields are on the right. Full unabridged JSON Schemas are one line per tool in `logs/probe-mcp.log`.

| Tool | Required fields / optional fields |
|---|---|
| `create_procurement_job` | `goal_text:string, client_request_id:string` / `project_ref:string, goal_overrides:GoalSpec, max_usd:number, dry_run:boolean` |
| `get_job_state` | `job_id:string` / `include:enum[], events_since_seq:integer` |
| `submit_external_event` | `event_kind:enum, dedupe_key:string, payload:object` / `job_id:string, artifact_refs:string[], occurred_at:date-time` |
| `resolve_hitl_approval` | `hitl_id:string, decision_nonce:string, decision:enum, resolved_by:string` / `option_id:string, constraint_patch:object, comment:string` |
| `steer_job` | `job_id:string, instruction:string, requested_by:string` / `confirm:boolean` |
| `get_verified_report` | `job_id:string, report_kind:enum` / `format:enum` |
| `replay_audit_trace` | `job_id:string` / `from_seq:integer, to_seq:integer, as_of_seq:integer, limit:integer` |
| `cancel_job` | `job_id:string, reason:string, requested_by:string` / none |
| `list_capabilities` | none / none |

The job-intent fields are `create_procurement_job.goal_text` and `steer_job.instruction` (`apps/amberd/src/amberd/server.py:66–97,163–166,201–216`). Each received both exact requested texts. The required creation IDs were `audit-w1-goal-1` and `audit-w1-goal-2`. Steering used the corresponding newly created `job_id` and `requested_by="audit-w1"`. All optional fields were omitted, including `goal_overrides` and `confirm` (false by default).

| Probe | Exact creation classification and resulting state |
|---|---|
| (i) Delivery confirmations | `job_01M8TPG3A0KZNN9V1DVFKQTH8B`, envelope `OK`, `created:true`, `job_type:"procure_package"`, `unresolved_fields:["job_type"]`. The word “purchase” matched the local procurement classifier (`packages/amber_harness/src/amber_harness/planner/goals.py:44–54`). No corresponding template was loaded in this standalone configuration. |
| (ii) Late submittals | `job_01M8TPG3E0Y2QWXMMR66QN7BGN`, envelope `OK`, `created:true`, `job_type:"chase_late_submittals"`, `unresolved_fields:["package_id","spec_section"]`. These fields are required by the template (`config/templates/chase_late_submittals.yaml:5–7`, `packages/amber_harness/src/amber_harness/templates.py:74–78`). |

- Both steering calls returned envelope `OK` and exactly this result: `{"parsed_actions":[{"action":"ADD_NOTE","args":{"question":"Specify one need date in YYYY-MM-DD form or clarify the requested action."}}],"applied":false}`. The fallback returns before any write (`packages/amber_harness/src/amber_harness/planner/steering.py:19–42`).
- After steering, both `get_job_state` calls returned `status:"PLANNING"`, `plan_version:0`, `node_counts:{}`, `waiting_on:[]`, `open_hitl:[]`. `bash "$W/inspect-db.sh" var/audit-w1/probe > "$W/logs/probe-db.txt"` confirmed two nonterminal jobs and zero nodes, waits, tickets, ledger rows or outbound mail. Neither open-PO confirmations nor the literal submittal workflow ran. Full requests and MCP responses are in `logs/probe-mcp.log`.

## 5. Cleanup and claim checks

- Both demos printed `teardown complete; ports free: {'amberd': True, 'demo-control': True}`. The probe runner sent SIGTERM to its own process group and logged the wait status. `ss -ltnp` after cleanup showed no listeners on any ports observed in these demos or the probe. Evidence is in `logs/ports-after.log`. The runtime DBs and service logs are under `var/audit-w1/`.
- `git diff --exit-code HEAD --` and `git diff --cached --exit-code HEAD --` returned 0. The shared checkout stayed on `main` with the existing untracked research and the untracked audit directory. Handoff uses a temporary index and a commit parented at the requested HEAD, pushed to `refs/heads/audit/2026-12-02/w1-exec`.
- `README.md:26–38` agrees with the observed Rev B flip and the effect of `--finish`. `PROGRESS.md:56` says the default no-hold run “finished both jobs.” Its runner exited successfully, but the DB shows default procurement is still `WAITING_HUMAN` until Rev B approval. `PROGRESS.md:24,35,46,59,61` matches the observed PO draft, five chase emails, absent submittal log updates, and gate counts.
- The advertised `GoalSpec.unresolved_fields` text says each missing field becomes a `MISSING_DATA` HITL before planning (`packages/amber_schemas/src/amber_schemas/contracts/tools.schema.json:142`). Both probe jobs had unresolved fields and zero HITL tickets. The handler persists the spec and submits a plan only when compilation returns one (`apps/amberd/src/amberd/server.py:71–96`).
- UNVERIFIED here: browser UI, live-provider behavior, and the two verbatim prompts against a connector-enabled or live-model deployment. The standalone result and the fixture demo outcomes are separate observations.
