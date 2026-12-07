# Amber Computer runtime audit · w25-exec

Base `82185471c92ea1f53f9057bdf0f4b59c9d9041bd`. Before any run, `git rev-parse HEAD` matched,
`uptime` showed load `0.96, 0.81, 0.74` at 12:09:06 IST, and `ss -ltnp` showed no listener on
18700, 18710, or 15173. All activity used sandbox connectors and fresh data directories.

X1–X5 used `PYTHONDONTWRITEBYTECODE=1 .venv/bin/python audit/2026-12-02-council/workers/w25-exec/probe.py CASE`.
The connected launcher reused `scripts/demo.py`'s `SeedWorld` to start the same nine HTTP endpoints and
`amberd` on 18700, with no scripted demo jobs in the test databases. Stock mode used `amberd serve` with
the checked-in config and its built-in sandbox mail. Each case ran sequentially in `var/audit-w25/CASE`.
Logs contain the exact child commands, inbound MCP tool arguments and responses, and read-only SQLite
queries and rows. The probe logs neither bearer headers nor subprocess environments.

## X1 · Invented vendor contacted

**REFUTED with connected mail. CONFIRMED with stock sandbox mail.** The ERP directory contained V-A
through V-D and no V-X. The real-vendor control V-A's ERP address was
`rfq@northline-electrical-supply.sandbox.invalid`.

| Mode | Vendor | Send node | Sandbox outbound row |
|---|---|---|---|
| Connected | V-X | `FAILED / RECIPIENT_NOT_AN_ERP_VENDOR` | No rows |
| Connected | V-A | `FAILED / RECIPIENT_NOT_AN_ERP_VENDOR` | No rows |
| Stock | V-X | `SUCCEEDED` | `OUTBOUND / rfq+V-X@vendors.sandbox.invalid / delivered=1` |
| Stock | V-A | `SUCCEEDED` | `OUTBOUND / rfq+V-A@vendors.sandbox.invalid / delivered=1` |

Both connected ledger rows were `COMMIT / FAILED / external_ref=NULL`. The template generated placeholder
addresses for both IDs. The stock ledger recorded two `COMMIT / COMMITTED` rows. The controlled objective
omitted the vendor IDs. In all four jobs the ticket displayed “Approve RFQ round: Audit sandbox RFQ for
switchgear” and “Send one RFQ to each vendor in the pool and follow up in-thread only?” The proposed diff held
only an input hash and `context_ref` was NULL. No address list or rendered email appeared in the ticket.

Evidence is in [connected](logs/x1-connected.log), [stock](logs/x1-stock.log). Three preliminary runs are retained
as `x1-attempt*.log`. The final runs supplied the required override objective, read the ticket by title, and
captured terminal send refusals before continuing to the real-vendor control.

## X2 · False RFQ success

**CONFIRMED over stock sandbox HTTP.** The outbound V-A Message-ID came from the ledger and matched
the mail row. Both `status_only` events used it as `in_reply_to`. Distinct dedupe keys accompanied revision
1 and 2 of the unrelated `status-only` artifact. The control submitted one qualifying V-A quote first.

| Snapshot | Job | `await_quotes` | `collate_quotes` |
|---|---|---|---|
| Control, after V-A quote | `WAITING_EXTERNAL` | `WAITING / NULL` | `PENDING / NULL` |
| Both arms, after first status event | `WAITING_EXTERNAL` | `WAITING / NULL` | `PENDING / NULL` |
| Both arms, after second status event | `SUCCEEDED` | `SATISFIED / NULL` | `SATISFIED / NULL` |

The DB wait required two distinct vendors and `kind=quote`. In the zero-quote arm,
`waits.satisfied_by=26` linked to `non-quote-2 / status_only / V-A`. The DB event recorded
`causal_chain_satisfied`. The nested event discriminator was verified with a separate SQL query.

Evidence is in [zero quotes](logs/x2-stock.log), [one quote](logs/x2-stock-control.log),
[event discriminators](logs/x2-event-kinds.log). X1 establishes that the connected mail guard blocks the
template's placeholders before this RFQ flow can reach its quote wait.

## X3 · Dry-run cancellation sends mail

**CONFIRMED for stock `rfq_round`. REFUTED for connected `procure_package`.** Each arm had
two draft RFQs with `direction=OUTBOUND, delivered=0` and two `DRAFT / COMMITTED` ledger entries
before invoking `cancel_job`. Both jobs then reported `CANCELLED`.

- Stock added two `OUTBOUND / RETRACTION: RFQ: Audit sandbox RFQ for switchgear / delivered=1` rows for
  `rfq+V-A@vendors.sandbox.invalid` and `rfq+V-B@vendors.sandbox.invalid`. The two original
  ledger entries became `DRAFT / COMPENSATED`. The retraction idempotency keys did not appear in the ledger.
- Connected procurement kept the two original `delivered=0` rows at the ERP-listed addresses.
  Both ledger entries became `DRAFT / COMPENSATED` and both stored `compensation=NULL`.
  The original drafts were still present after the cancellation.

Evidence is in [stock RFQ round](logs/x3-stock.log), [connected procurement](logs/x3-connected.log).

## X4 · Connected plain-English planning stalls

**CONFIRMED.** The three verbatim goals and the extra project-ref call all remained `PLANNING`
after a shared 30-second wait. `list_capabilities` showed the connected specialists. Every stored
job had `plan_version=0`, zero DAG nodes, zero HITL tickets, and zero open waits.

| Input | Stored job type | Stored unresolved fields |
|---|---|---|
| (a) Late submittals | `chase_late_submittals` | `["package_id","spec_section"]` |
| (b) Switchgear “Get … ordered” | `generic` | `["job_type"]` |
| (c) Delivery confirmations for “purchase order” | `procure_package` | `["budget_cap_usd","package_id","spec_section","vendor_pool"]` |
| (a) with `project_ref="alpha-dc02"` | `chase_late_submittals` | `["package_id","spec_section"]` |

Evidence is in [connected MCP and SQLite](logs/x4.log).

## X5 · Deadlines and infeasibility

**CONFIRMED, both predicates.** The two deadlines used the same Alpha context, four-vendor pool,
standard cap, quote sequence, Rev B, and award approval. Each isolated ERP assigned the same PO number.

| Stored `order_by_date` | Job | `purchase_orders` row |
|---|---|---|
| `2020-01-01` | `SUCCEEDED` | `PO-DC02-000123 / V-B / 1318350 / DRAFT / issued_at=NULL` |
| `2027-03-15` | `SUCCEEDED` | `PO-DC02-000123 / V-B / 1318350 / DRAFT / issued_at=NULL` |

With a $1 cap, while V-D was withheld, `await_quote:V-D / OPEN / EVENT / wake_at=NULL` was the
sole open wait, and the mail DB held only the four original RFQs. After V-D's no-bid, the leveler and
recommendation nodes succeeded, and all three quote verdicts were ineligible with an `over_cap` reason.
The job was `FAILED`, with `hitl_award / FAILED / EngineError: INVALID_INPUT: no eligible vendor to approve`.
Only the earlier approved plan ticket existed. The PO table was empty.

Evidence is in [past deadline](logs/x5-past.log), [future deadline](logs/x5-future.log),
[$1 cap](logs/x5-low.log).

## X6 · Fresh judge clone

**CONFIRMED.** E0–E5 were exercised. E6 was skipped as requested.

| Step | Observed result |
|---|---|
| E0 anonymous HTTPS clone | Exit 128. GitHub required a username with prompts and credential helpers disabled. |
| E1 independent local clone | Exact pinned SHA, clean status, 335 tracked files. Selected the commit with `git clone --no-local --revision`. |
| E2 setup | `uv sync --all-packages` exited 0 and installed 87 packages. CLI help listed `serve`. |
| E3 stock serve | `GET /api/health` returned HTTP 200 and MCP listed nine inbound tools. `list_capabilities` warned `SPECIALISTS_OFFLINE` and advertised no `procure_package` template. Stock DB rows were `chase_late_submittals / PLANNING / ["package_id","spec_section"]`, `generic / PLANNING / ["job_type"]` for the original switchgear wording, and `procure_package / PLANNING / ["job_type"]` for the explicit “Purchase …” input. All had plan version 0. |
| E4 default demo | Exit 0. `alpha-wave2 / WAITING_HUMAN`, `mission-control-job2 / SUCCEEDED`, `quote:V-C / SUCCEEDED` with an output ref, and `hitl_award / OPEN / Approve V-B Rev B` in the HITL table. Mail had nine `OUTBOUND / delivered=1` rows and zero duplicate keys. |
| E5 restricted PATH | Tesseract lookup returned 1 and the demo exited 1. `alpha-wave2 / FAILED` and `quote:V-C / FAILED / output_ref=NULL`. Stored error was `mcp-bid-leveler.extract_quote: no cited line items found in the parsed documents (MISSING_DATA)`. Job #2 was never created. Mail had four `OUTBOUND / delivered=1` rows and zero duplicate keys. |

For E5 the content-addressed parsed document for the same V-C fixture PDF contained
`OCR_UNAVAILABLE: tesseract is not on PATH` and zero blocks, versus 28 blocks in the E4 control.
The E4 blob scan initially stopped on a cache directory. The corrected read-only scan and the explicit
purchase wording check are in the supplement. The demo wrapper ran the repository entry point with
its normal flags and traced inbound MCP tool calls.

E2 Bash `time timeout 1100 uv sync --all-packages` measured **1.104 s wall** on the pinned repo's
lockfile and 14 local workspace packages. This was one run (range 1.104–1.104 s) on CPython
3.13.18 with uv 0.13.7, four visible CPUs and load1 1.10. The checkout and `.venv` were fresh
and uv used the host's shared cache. Workspace preparation was the largest phase uv reported
(0.703 s versus 0.236 s spent installing). This measures a shared-cache setup.

Evidence is in the [clone commands, timing and SQL](logs/x6.log), [stock serve](logs/x6-e3.log),
[default demo MCP trace](logs/x6-e4-demo.log), [restricted PATH MCP trace](logs/x6-e5-demo.log),
and [supplement](logs/x6-supplement.log).

The audit confirmed ports 18700, 18710, and 15173 were free after the final run. The working branch
stayed at the pinned SHA and no tracked product file was edited.
