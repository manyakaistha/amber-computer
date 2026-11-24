# Amber Computer

Durable, long-horizon procurement agent for the Kaya AI Grand Challenge (Track 01). The master plan is
[`kaya-track01-blueprint/IMPLEMENTATION_BLUEPRINT.md`](kaya-track01-blueprint/IMPLEMENTATION_BLUEPRINT.md)
(frozen reference; never edited). Build status lives in [`PROGRESS.md`](PROGRESS.md).

## Setup and verify

Requires [uv](https://docs.astral.sh/uv/) and Python 3.13 (3.12 also supported).

```bash
make verify     # fresh venvs from uv.lock: blueprint verifier, codegen drift, lint, all non-live tests
make sync       # local dev env (.venv) with every workspace member
make serve      # inbound amber-computer MCP server on http://127.0.0.1:8700/mcp
```

## Demo

One command, Windows or POSIX (Node 20+ and npm needed for the UI; `npm ci` runs on first use):

```bash
make demo ARGS="--fresh"                                    # where make exists
uv run --all-packages python scripts/demo.py --fresh        # everywhere (no make needed)
```

It starts the MCP servers, amberd (`:8700`), the Mission Control UI (`:5173`) and the demo-control service
(`:8710`: `GET /demo/status`, `POST /demo/inject-rev-b|crash|resume`), then drives Job #1 (Alpha procurement: Rev B
flips the recommendation, the award ticket is left OPEN) and Job #2 (chase late submittals). It prints the URLs and a
masked bearer token and stays up until Ctrl+C, which kills every child process tree. State lives in `var/demo`.

| Flag | Effect |
|---|---|
| `--fresh` | wipe `var/demo` first (required when it is not empty) |
| `--manual-rev-b` | stop before Rev B; click **Inject Rev B** in the Demo panel |
| `--finish` | also approve the Rev B award ticket |
| `--ui dev\|preview\|none` | Vite dev server (default), `vite build` + preview, or no UI |
| `--live` | live LLM: pass `AMBER_*` / provider env through (default is deterministic replay) |
| `--token T` | bearer token (default `$AMBER_TOKEN` or random per run) |

Demo input is limited to `fixtures/rendered`; the crash button is a real `kill -9` / `TerminateProcess` and Resume
restarts amberd on the same db and blob dir so the ledger reconciles. A transcript is in `docs/demo_transcript.txt`.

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
