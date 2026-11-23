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
