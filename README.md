# Amber Computer

Durable, long-horizon procurement agent for the Kaya AI Grand Challenge (Track 01). The master plan is
[`kaya-track01-blueprint/IMPLEMENTATION_BLUEPRINT.md`](kaya-track01-blueprint/IMPLEMENTATION_BLUEPRINT.md)
(frozen reference; never edited). Build status lives in [`PROGRESS.md`](PROGRESS.md).

## Production and reliability work

The [production roadmap](docs/production/ROADMAP.md) defines the release gates and the complete product backlog.
The [implementation record](docs/production/IMPLEMENTATION.md) distinguishes delivered changes from live acceptance.

- [Deploy the nonroot container](deploy/README.md), with persistent state, separate secrets, runtime identity, same-origin UI, and required-service checks.
- [Provision users and operate the service](docs/production/OPERATIONS.md), including credential rotation, diagnostics, and uncertain-action recovery.
- [Qualify a release and customer pilot](docs/production/ACCEPTANCE.md). Customer email, ERP, and schedule endpoints must implement the declared MCP contract and pass live acceptance.

Run the connected, simulated-days reliability demonstration:

```sh
uv run --all-packages python scripts/reliability_demo.py
```

It checks a delayed quote, an approved reminder, a daemon SIGKILL inside that send (reconciled, never resent), escalation, revision, a refused stale-approval replay, a duplicate email, a specialist outage, a second daemon restart, and one draft-order handoff.
Its output includes a step record and proof export. It uses synthetic data, sandbox effects, deterministic extraction, and scripted approvals.
It is separate from the production service. See the [scenario scope](docs/reliability-demo/README.md).

Run the local release gates and retain evidence:

```sh
uv run --all-packages python scripts/qualify_release.py --out /absolute/new/evidence-directory --require-browser
```

## Quick start: the connected demo

Requires [uv](https://docs.astral.sh/uv/), Python 3.13 (3.12 also works), Node 20+ with npm (for the UI; `npm ci` runs
on first use) and [Tesseract](#tesseract-ocr-required-for-the-scanned-quote). Windows has no `make`; every `make` target
below has a `uv` equivalent.

```bash
uv run --all-packages python scripts/demo.py --fresh     # Windows, macOS, Linux
make demo ARGS="--fresh"                                 # same thing, where make exists
```

It starts the MCP servers, amberd (`:8700`), the Mission Control UI (`:5173`) and the demo-control service
(`:8710`: `GET /demo/status`, `POST /demo/inject-rev-b|crash|resume|advance`, `GET /demo/proof`), then drives Job #1 (Alpha procurement: Rev B
flips the recommendation and the award ticket is left OPEN, so procurement stays WAITING_HUMAN unless you pass
`--finish`) and Job #2 (chase late submittals). It prints the URLs and a masked bearer token and stays up until Ctrl+C,
which kills every child process tree. State lives in `var/demo`.

| Flag (`scripts/demo.py`) | Effect |
|---|---|
| `--fresh` | wipe the data dir first (required when it is not empty) |
| `--dir PATH` | data dir for db, blobs, logs (default `var/demo`) |
| `--manual-rev-b` | stop before Rev B; click **Inject Rev B** in the Demo panel |
| `--finish` | also approve the Rev B award ticket |
| `--ui dev\|preview\|none` | Vite dev server (default), `vite build` + preview, or no UI |
| `--live` | pass `AMBER_*` / provider env through (default is deterministic replay; see Models below) |
| `--token T` | bearer token (default `$AMBER_TOKEN` or random per run) |
| `--amberd-port N`, `--demo-port N`, `--ui-port N` | override `8700`, `8710`, `5173` |
| `--no-hold` | tear down right after the scripted run |

## What the demo proves (Round 1)

Claim | Evidence
---|---
Every external effect needs a single-use receipt from an APPROVED ticket bound to the rendered packet; an ungated plan sends 0 mail and writes 0 ledger rows | `evals/test_r1_dispatch_gate.py`
Award ticket for V-B Rev B shows vendor price $1,294,350, owner adders $24,000 and leveled total $1,318,350; the DRAFT PO is `amount_usd=1294350` with terms | `evals/test_r1_dates_award.py`, `evals/test_r1_dispatch_gate.py::test_po_effect_carries_the_vendor_quote_price_not_the_leveled_total`
Specialist concerns become escalation tickets before the award (Rev A opens three: V-A $54,000 discrepancy, V-C critical non-compliance, V-C evidence conflict; Rev B re-opens the V-A discrepancy). The demo acknowledges them as `script:alpha-reviewer`, i.e. scripted | `evals/test_wave2_procurement_e2e.py`, `evals/test_r1_containment.py`
Verdicts list all four vendors (V-D excluded: NO_BID) | `evals/test_wave2_procurement_e2e.py`
Intake: both official goal sentences plan, or open per-field MISSING_DATA tickets that compile on the same job; an unknown goal opens one capability-gap ticket. "Any job" is not claimed | `evals/test_r1_intake.py`
Days-long run (scenario test on a simulated clock, not the default demo): day 0 RFQs, day 3 exactly 1 approved reminder, day 5 exactly 1 escalation, late Rev B re-runs the frozen dirty set, ERP outage parks, `kill -9`, restart ends SUCCEEDED with outcome `COMPLETED_WITH_HANDOFF`, 1 PO, 0 repeated logical sends; an expired receipt re-opens a fresh approval and sends exactly once | `evals/test_r1_days_scenario.py`
The forecast stays at the planned award date; the `order_by` P80 is reported as a later sensitivity only. Observed V-B P80 on the fixture: 2027-11-01 at the Jan 11 award, 2028-01-03 at the Mar 15 `order_by` | test asserts only that the order-by P80 is later (`evals/test_r1_dates_award.py`); the dates are observed values recorded in `decisions.tsv` (issue-24-dates row)

The demo amberd runs on a simulated clock: `POST http://127.0.0.1:8710/demo/advance` with `{"days": N}` moves it, and
`GET /demo/proof.md?job=<id>` (JSON at `/demo/proof`; CLI `scripts/proof_export.py`) exports the proof. In the default
Alpha demo every quote arrives before the deadline, so advancing days shows the clock and the proof export but no
reminder; the reminder and escalation are proven by the scenario test above.

Honest scope: the workflows come from the shipped YAML templates and the demo seeds `goal_overrides`; it does not
compile a free-text goal into a plan. Scripted approvals are recorded under a script identity and people approvals stay
human (`evals/test_r1_containment.py::test_script_approvals_are_labelled_script_and_people_stay_human`). Demo input is
limited to `fixtures/rendered`; the crash button is a real `kill -9` / `TerminateProcess` and Resume restarts amberd on
the same db and blob dir so the ledger reconciles. A transcript is in `docs/demo_transcript.txt`.

## Verify

```bash
make verify                                              # POSIX: ./scripts/verify.sh (fresh venvs, full gate)
uv sync --all-packages                                   # = make sync (local .venv with every workspace member)
uv run --all-packages python scripts/codegen.py          # = make codegen
uv run --all-packages python scripts/lint_invariants.py  # = make lint
uv run --all-packages python -m pytest -m "not live"     # = make test
```

## Standalone `amberd serve` is not a full agent

`make serve` (`uv run --all-packages amberd serve --db var/harness.db --port 8700`) starts only the inbound
`amber-computer` MCP server on `http://127.0.0.1:8700/mcp`. With the shipped `config/servers.yaml` every endpoint is
`enabled: false`, so no specialist or connector is pinned, and `apps/amberd/src/amberd/cli.py` (around lines 60-61)
drops the `procure_package` template because its servers are not all present. Use the connected demo above for the
working agent. This is documented, not changed.

- `rfq_round` is eval-only: it is admitted only with `amberd serve --eval-fixtures`
  (`evals/test_r1_containment.py::test_rfq_round_via_goal_overrides_is_refused_at_public_admission` and
  `::test_rfq_round_stays_available_as_an_explicit_eval_fixture`).
- Standalone mail needs `--erp-db PATH`. Without it the guard refuses every recipient
  (`evals/test_r1_containment.py::test_standalone_serve_mail_is_directory_guarded_and_fails_closed`).

## Tesseract OCR (required for the scanned quote)

Vendor V-C's quote is a scanned PDF. The doc parser OCRs it through `ocrmypdf`, which needs the `tesseract` binary on
`PATH`. Without it the page yields no text and the parser emits an explicit low-confidence warning
(`servers/mcp_doc_parser/src/mcp_doc_parser/pdfparse.py`), so the V-C quote fails downstream (`OCR_UNAVAILABLE`).

| OS | Install |
|---|---|
| Windows | `winget install UB-Mannheim.TesseractOCR`, add `C:\Program Files\Tesseract-OCR` to `PATH`, reopen the shell |
| macOS | `brew install tesseract` |
| Debian/Ubuntu | `sudo apt-get install tesseract-ocr` |

Check with `tesseract --version`. The last recorded gate used Tesseract 5.4 (`PROGRESS.md`, row W4.0).

## Environment variables

Copy `.env.example` to `.env` (git-ignored). The default demo needs none of them.

| Variable | Used by | Needed? |
|---|---|---|
| `AMBER_TOKEN` | amberd bearer auth (`apps/amberd`); demo passes it on | optional (unset = local open mode, warning logged) |
| `ANTHROPIC_API_KEY` | specialist Claude extractor (`servers/specialist_common/.../llm.py`) | live runs only |
| `OPENAI_API_KEY`, `AMBER_OPENAI_BASE_URL`, `AMBER_OPENAI_MODEL` | harness OpenAI-compatible LLM (`packages/amber_harness/src/amber_harness/llm.py`) | live runs only |
| `GROQ_API_KEY`, `AMBER_GROQ_BASE_URL`, `AMBER_LLM_MODEL` | specialist OpenAI-compatible provider (`<PROVIDER>_API_KEY`, `AMBER_<PROVIDER>_BASE_URL`) | test-only, optional |
| `AMBER_LLM_PROVIDERS`, `AMBER_ANTHROPIC_MODEL` | provider list; Claude model id | optional |
| `AMBER_QUOTE_EXTRACTOR`, `AMBER_SPEC_EXTRACTOR`, `AMBER_PARAM_MAPPER` | opt in to LLM extractors (`claude`, `openai`, `groq`, or local-only `claude_code`, `codex_cli`) | optional |
| `AMBER_CODEX_HOME`, `AMBER_CLAUDE_MODEL`, `AMBER_CODEX_MODEL`, `AMBER_CLI_LLM_CONCURRENCY`, `AMBER_CLI_LLM_TIMEOUT_S` | subscription CLI providers (see "Models and cost per run") | optional |
| `AMBER_LLM_RECORD`, `AMBER_LLM_REPLAY_DIR` | record/replay LLM responses (default dir `var/llm_replay`) | optional |
| `AMBER_CATALOG_PLANNER` | `1` = for a job type with no template, an LLM may compose a validated plan from cataloged read tools plus approval-gated email (record/replay; otherwise the capability-gap ticket). Stretch, bounded catalog; not "any job" | optional, default off |
| `AMBER_BLOB_DIR`, `AMBER_CONFIG_DIR`, `AMBER_FIXTURE` | blob root (`var/blobs`), config dir, scenario fixture | optional |
| `AMBER_RECEIPT_TTL_HOURS` | lifetime of an approval's dispatch receipt on the engine clock (default `24`). An expired, unclaimed receipt re-opens a fresh re-rendered approval ticket; it never fails or skips the send | optional |
| `AMBER_MAIL_DB`, `AMBER_ERP_DB`, `AMBER_VAULT_DB`, `AMBER_SCHEDULE_DB` | connector sqlite files | optional |
| `AMBER_EMAIL_CHAOS_FILE`, `AMBER_CHAOS_KILL`, `AMBER_E2E_LIVE`, `AMBER_REPO_ROOT` | chaos and eval harnesses | tests only |
| `VITE_AMBERD_URL`, `VITE_DEMO_URL` | Mission Control build-time URLs | optional |

## Models and cost per run

- **Default (deterministic replay): 0 paid model calls.** Totals, dates, percentiles, the exclusion sweep and citation
  checks are Python. Extractors are deterministic unless you opt in with `AMBER_*_EXTRACTOR`. `--live` only passes env
  through and is mostly inert (audit R-57).
- **Models configured in code:** `claude-sonnet-5-5` (specialist extractor, `servers/specialist_common/.../llm.py`),
  `gpt-5.4-mini` (default `AMBER_OPENAI_MODEL`, `packages/amber_harness/src/amber_harness/llm.py`) and
  `openai/gpt-oss-120b` (default for the Groq provider; **test-only**, free tier). `config/pricing.yaml` also prices
  `claude-opus-5-5` and `claude-haiku-5-5`, but nothing routes to them (no `config/routing.yaml`).
- **Live cost per run: INCONCLUSIVE.** No production-key run is recorded; the one Groq free-tier attempt hit HTTP 413
  (deck slide 8). Replay timing, not cost, comes from `uv run --all-packages python evals/report_economics.py --runs 3`.
- The `$5` per-job budget in `config/policy.yaml` is stored but not enforced.

### Subscription-backed providers (`claude_code`, `codex_cli`): opt-in, local testing only

Drive the official, logged-in `claude` and `codex` CLIs so long local runs use your Claude / ChatGPT subscription
quota instead of API credit. **Not for judges and not part of the default demo**: they need `claude` / `codex`
installed and logged in on your machine, and are never selected unless you ask.

- Select with `AMBER_LLM_PROVIDERS=claude_code|codex_cli` (planner) and `AMBER_QUOTE_EXTRACTOR=` /
  `AMBER_SPEC_EXTRACTOR=` / `AMBER_PARAM_MAPPER=claude_code|codex_cli` (specialists). Models: `AMBER_CLAUDE_MODEL`
  (default `claude-sonnet-5-5`), `AMBER_CODEX_MODEL` (default `gpt-5.4-mini`), `AMBER_CODEX_EFFORT=low|medium`.
- `codex_cli` needs `AMBER_CODEX_HOME`: an isolated `CODEX_HOME` with no MCP servers or proxies, logged in once with
  `CODEX_HOME=<dir> codex login`. Amber never reads `auth.json`, keychains or OAuth tokens, and strips API-key
  variables from the child process so a run can never silently bill the API. `claude` is never run with `--bare`.
- Each call is a one-shot subprocess with closed stdin, an empty temp cwd, a per-call timeout
  (`AMBER_CLI_LLM_TIMEOUT_S`, default 180) and a concurrency cap (`AMBER_CLI_LLM_CONCURRENCY`, default 2, per process).
  A usage limit raises `LlmRateLimited(reset_at)` (retryable), never a hard failure.
- **Cost label: `SUBSCRIPTION (imputed at list API price)`.** Tokens are measured; the dollar figure is imputed from
  `config/pricing.yaml` and is not what you were billed. `evals/report_economics.py --live --provider claude_code|codex_cli`
  reports `TOKENS_MEASURED_COST_IMPUTED`, never `MEASURED`. The `gpt-5.4-mini` list price is an unverified assumption.
- Replay recordings are keyed by provider and model, so subscription recordings never stand in for API ones.
- A model with no entry in `config/pricing.yaml` is reported as `cost_unavailable`, not an error (audit R-57).
- Prompts travel on stdin (then EOF), not argv. Child env drops `ANTHROPIC_API_KEY`, `CLAUDECODE`,
  `CLAUDE_CODE_ENTRYPOINT`, `OPENAI_API_KEY` so the subscription login is always the one billed. Output is re-validated
  against the schema. If a usage-limit message has no parseable time, `reset_at` is `None` and the caller backs off.
- **Owner smoke tests (spend subscription quota; run by hand, never in CI):**

```bash
# one real quote extraction per provider (skipped if the CLI is not installed / AMBER_CODEX_HOME is unset)
uv run --all-packages python -m pytest evals/test_r1_cli_providers.py -m live -k claude_code -p no:cacheprovider -q
AMBER_CODEX_HOME=/path/to/clean/codex_home \
  uv run --all-packages python -m pytest evals/test_r1_cli_providers.py -m live -k codex_cli -p no:cacheprovider -q
# economics, one Alpha run through the subscription (verdict TOKENS_MEASURED_COST_IMPUTED)
uv run --all-packages python evals/report_economics.py --provider claude_code --runs 1 --live
AMBER_CODEX_HOME=/path/to/clean/codex_home \
  uv run --all-packages python evals/report_economics.py --provider codex_cli --runs 1 --live
```

## Fixture disclosure and naming

- All data is synthetic (`fixtures/scenario_alpha.json`). Fixture lead times of 28-38 weeks are synthetic and
  **optimistic** against public 44-80+ week figures for switchgear (audit R-69).
- **MCP-compatible; independent implementation; not connected to or endorsed by Kaya's Amber / Amber Computer
  product.** No Kaya API, SDK or credentials were used. The `amber-computer` MCP server speaks standard MCP only.

## Layout

| Path | What |
|---|---|
| `packages/amber_schemas` | frozen contracts (`contracts/`), generated Pydantic (`models/`, via `scripts/codegen.py`), boundary validator, envelope builders |
| `packages/amber_harness` | durable engine: single-owner SQLite WAL store, scheduler, ledger, invalidation, HITL, telemetry |
| `packages/amber_connectors_sdk` | connector Protocols, sandbox systems of record, shared MCP tool registration |
| `apps/amberd` | inbound `amber-computer` MCP server + `amberd` CLI |
| `servers/*` | specialist and connector MCP servers (Wave 2) |
| `fixtures/` | `scenario_alpha.json` (source of truth) and `ground_truth.json` (oracle; evals only) |
| `tests/`, `evals/` | contract/unit tests; behavioural evals (chaos, invalidation, e2e MCP) |
| `config/` | pricing, policy, templates |

Runtime code never reads the ground-truth oracle (`scripts/lint_invariants.py` enforces it).
