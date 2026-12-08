# Live model runs: what a real run costs

`scripts/live_model_runs.py` runs Amber on real models through the logged-in subscription CLIs and reports the tokens and the list-price cost of every run. It never uses an API key: it refuses to start if `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `CODEX_API_KEY` or `GROQ_API_KEY` is set. It also removes `ANTHROPIC_AUTH_TOKEN`, `CLAUDECODE` and `CLAUDE_CODE_ENTRYPOINT` from its own environment.

```
uv run --all-packages python scripts/live_model_runs.py --matrix config/live_model_matrix.yaml \
    --scenarios heldout,demo --repeats 3 --out var/live_runs/$(date +%Y%m%d-%H%M) \
    --codex-home "$AMBER_CODEX_HOME" --max-usd-imputed 5
```

Options:

- `--heldout a,b`: run only some of the 8 held-out goals.
- `--dry-run`: validate the matrix and print the plan without calling anything.
- `--prices FILE`: per-model price overrides (USD per 1M tokens).
- `--billed-key-file PATH`, `--max-usd-billed USD`: the one metered run, below. Without `--billed-key-file` an `anthropic` row is refused and the no-API-key rule above applies unchanged.

## The matrix

`config/live_model_matrix.yaml` lists `{provider, model, effort?}` rows. Rules:

- `provider` is `claude_code` or `codex_cli`.
- Codex `effort` is `low` or `medium` (what the provider accepts); the default is `low`.
- A model with no price is refused when the matrix is parsed, so it can never be reported as $0.

## Scenarios

### `heldout`

The 8 frozen goals of `evals/test_e7_adaptive_planning.py` run through the real adaptive pipeline:

1. `plan_adaptive` calls the live model.
2. `create_job` and `submit_plan` open the job, and the usage is recorded as a `planner.adaptive` span, as amberd does.
3. Pass or fail is the e7 assertion for that scenario.
4. The job is then driven offline: fixture reads, sandbox mail, scripted approval of approval tickets, and simulated days, up to 8 rounds. The record gives the final job status.

### `demo`

The connected reliability demo, using the same `drive()` as `scripts/reliability_demo.py`, with model-backed specialists. These are the only model-backed paths in the demo:

- `mcp-bid-leveler` quote extraction: `AMBER_QUOTE_EXTRACTOR`.
- `mcp-spec-compliance` requirements extraction and parameter mapping: `AMBER_SPEC_EXTRACTOR` and `AMBER_PARAM_MAPPER`.

`AMBER_E2E_LIVE=1` passes these settings to the specialist subprocesses.

The demo's planning is not model-backed. It submits `goal_overrides` with `job_type: procure_package`, so `parse_goal` skips the model and the `procure_package` template compiles the plan. `AMBER_LLM_PROVIDERS` is still set for amberd, so any daemon-side call would be counted.

Every server port comes from 20000–20099.

## Per run

Each run gets:

- a fresh, empty `AMBER_LLM_REPLAY_DIR` with `AMBER_LLM_RECORD=1`; the run asserts zero replay hits;
- its own Amber store;
- its own usage log;
- an empty temp cwd per CLI call, with CLI persistence left on so the CLI writes its transcript.

The run then counts the same tokens three ways:

| Count | Source | Notes |
|---|---|---|
| `spans` | `telemetry_spans` in the run's store | What the usage page reads. Specialist spans carry only input and output tokens. |
| `cli_stdout` | The CLI's stdout usage, logged by the provider through `AMBER_CLI_USAGE_LOG` | Numbers and ids only. Includes Claude's `total_cost_usd` and the 1-hour cache-write share. |
| `transcripts` | The CLI's own transcript for each call's cwd (`amber_harness.usage_transcripts`) | Claude: `projects/<slug>/*.jsonl`, deduped by message id and request id. Codex: `sessions/**/rollout-*.jsonl`, matched by thread id or cwd within the run's time window. |

Calls with no transcript are listed, never guessed.

Each run's spans stay in its own Amber store (the `store` path in `results.json`). Whether the usage page shows them when amberd is pointed at that store is NOT VERIFIED.

Replay hits are recorded and shown, but they do not change `passed` or the exit code. The demo restarts a specialist mid-run, so a legitimate in-run cache hit is possible there.

`--max-usd-imputed` is checked between runs, so one run can overshoot it.

Run settings, recorded in `results.json` under `meta.run_env`:

| Option | Default | Sets |
|---|---|---|
| `--cli-timeout-s` | 300 | `AMBER_CLI_LLM_TIMEOUT_S` |
| `--concurrency` | 2 | `AMBER_CLI_LLM_CONCURRENCY` |
| `--state-timeout-s` (demo) | 900 | `AMBER_E2E_STATE_TIMEOUT_S`, how long each scripted wait for a job state may take |
| `--specialist-timeout-s` (demo) | 900 | Specialist `timeout_s` in the demo's own `servers.yaml` |

Costs are labelled by basis:

- **Imputed $** is `cli_stdout` tokens priced at the LiteLLM snapshot in `USAGE_SOURCES.md`.
- **CLI-reported $** is Claude's `total_cost_usd`.

`results.json` holds every run. `results.md` has one table per model (pass rate, mean/min/max tokens by type, $ per run, wall time) and one row per run with the span-vs-transcript and stdout-vs-transcript differences.

## The one billed run

The owner makes exactly one metered run with an Anthropic API key that has a small budget. This is the only mode that uses a key.

```
uv run --all-packages python scripts/live_model_runs.py --matrix config/live_model_matrix_billed.yaml \
    --scenarios demo --billed-key-file <PATH-TO-FILE-HOLDING-THE-KEY> --max-usd-billed 2 \
    --out var/live_runs/billed-$(date +%Y%m%d-%H%M)
```

Before running it: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `CODEX_API_KEY` and `GROQ_API_KEY` must be unset (the runner still refuses to start if any is set; the key comes only from the file). Put the key alone in a file with mode 600, outside the repository.

Rules, each covered by `evals/test_live_model_runs.py` (`-k billed`):

- **Rows.** `--billed-key-file` allows only `{provider: anthropic, model: claude-sonnet-5-5}`, Amber's metered `anthropic` provider (`AMBER_LLM_PROVIDERS=anthropic` for amberd and the specialist servers; the extractors are set to `claude`). Any CLI row in the same invocation is refused, so the paid run is isolated.
- **Key handling.** The runner reads the file once. It reaches the demo's child processes (amberd, the specialist servers, the connector servers) only through their environment, and only while the run is in progress; the held-out path hands it to the in-process client object instead. It is never in argv, never in `results.json`/`results.md`, and exception text and records are redacted before being written. After each run and at the end, every file under `--out` is searched for the key value; a hit is overwritten in place and the runner exits 3. `results.json` records the key file's path and `meta.key_leak_scan`, never the key.
- **Base URL.** An inherited `ANTHROPIC_BASE_URL` is removed from the runner's environment, so the key can never be sent to a proxy. Only `--billed-base-url` (loopback `http://` only, test use) sets one.
- **Cap.** `--max-usd-billed` defaults to 2.00 and must be above 0. It is checked before each run starts: once billed spend exceeds it, the remaining runs are written as skipped. A run already started is not interrupted, so a single run can overshoot it. **For the documented command (one demo run) the cap therefore bounds nothing**: the check happens once, at $0. The real bound on the spend is the budget of the key itself; set that to what you can lose. `--repeats` greater than 1 is refused for billed rows. The spend counted is the larger of `billed_usd` and the span cost.

Result: `results.md` has a "Billed run" section. Its tokens are the API responses' `usage` (uncached input, cache read, cache write with its 1-hour share, output) as recorded in Amber's telemetry spans with `basis=billed`. It reports:

- `billed_usd`: those tokens priced at this runner's price table (`LITELLM_PRICES`);
- the span totals: Amber's own token sums and `cost_usd` (`config/pricing.yaml`) over the same run;
- the difference: `billed_usd` minus span cost, and the token difference spans minus billed;
- any live span whose basis is not `billed`, which is counted but never priced.

`billed_usd` is a list-price figure computed from reported usage. It is not the invoice. Compare it with the console's usage for the key.

Offline proof (no network, no real key): `evals/test_live_model_runs.py -k billed` points the real Anthropic SDK at a local stub server that returns canned `messages` responses with `usage`. The installed SDK (2.13.0) sends the key as `Authorization: Bearer <key>`, not as `x-api-key`; the tests check either header.

## Smoke run on the development Mac, 2026-12-08

The evidence is in `live-runs-smoke-2026-12-08/`, produced by this command:

```
scripts/live_model_runs.py --matrix <haiku + gpt-6.1-terra@low> --scenarios heldout \
    --heldout a_unfamiliar_job_waits_and_loop --out <tmp> --codex-home ~/.codex --max-usd-imputed 0.50
```

That was 1 run per model. CLI versions: claude 2.1.339 and codex-cli 0.174.0.

### `gpt-6.1-terra`, low effort

- **Calls and tokens:** 1 call; 28,674 input (uncached), 180 output (103 of them reasoning), 0 cache.
- **Cross-check:** spans, stdout and transcript agree exactly (difference 0 for every token type).
- **Imputed cost:** $0.029574 = 28,674 × $1.00/M + 180 × $5.00/M.
- **Replay hits:** 0.
- **Outcome:** `CAPABILITY_GAP`, so the scenario check failed (it expects `PLANNED`). The model said the catalog cannot stop reminders once confirmation arrives, and named `mcp-workflow.conditional_branch` as missing.
- **Run-to-run:** there were 3 real runs of this row, all ending in `CAPABILITY_GAP`:

  | Run | Input | Output | Imputed $ |
  |---|---|---|---|
  | First | 29,468 | 245 | 0.030693 |
  | Committed evidence | 28,674 | 180 | 0.029574 |
  | Final code (`final-code-codex/`) | 29,468 | 297 | 0.030953 |

  Each run is one call. Spans, stdout and transcript agreed exactly every time.
- **Caveat:** this used the default `~/.codex` home, not an isolated `AMBER_CODEX_HOME`. Most of the ~28.7k input tokens are probably the CLI's own instructions and this machine's user configuration (a bare probe in the same home used 27,802 input tokens). This was not measured separately, and an isolated home should cost less. The home's instructions may also have influenced the planning outcome itself.
- **Span cost:** the span is flagged as unpriced, because `config/pricing.yaml` has no `gpt-6.x` entry.

### `claude-haiku-5-5`: NOT VERIFIED

The `claude` CLI is not logged in on this machine: `Not logged in · Please run /login` under the inherited `CLAUDE_CONFIG_DIR`, and a 401 under the default home. The run recorded 1 failed call with 0 tokens, outcome `PLANNER_UNAVAILABLE`.

The transcript reader found that call's transcript and correctly counted no API message, because the error is a local `<synthetic>` message.

### Demo with real models: NOT VERIFIED

No live demo run was made; the authorized smoke run was one held-out scenario. The wiring was checked two other ways:

- **Deterministic specialists:** the demo passed, the job ended `SUCCEEDED`, and every listener sat on ports 20000–20008.
- **Stub `claude` CLI with model-backed specialists:** 9 extractor calls ran from a specialist subprocess. All 9 transcripts were found, and stdout and transcript totals agreed exactly. The stub answers were schema-invalid by design, so no usage reached a span (spans − transcript = −14,292 tokens) and the demo failed. This is the gap the cross-check exists to catch.

One risk for real models: the demo sets the bid-leveler's `failure_threshold` to 1. A single failed model call can therefore open its outage ticket early and fail a demo check.

### Covered offline only

`evals/test_live_model_runs.py` runs the whole loop against stub `claude`/`codex` executables that follow the documented formats. This covers the Claude token path, including cache read/write and the 1-hour share.

### Billed run: NOT VERIFIED against the real API

- **Auth header.** The task asked to prove the key reaches `x-api-key`. The installed SDK (2.13.0) sends it as `Authorization: Bearer <key>`, and the offline tests accept either. Whether the real API accepts that for this key is untested; if not, expect a rejected request with no spend.
- No real key or real API call was used. Billed accounting was verified only against the local stub (canned `usage`).
- The demo scenario with the stub: the specialist subprocesses sent the key and their usage became `basis=billed` spans, but the canned answers are not valid extractor output, so that demo run failed by design. A complete successful demo on the real model is untested.
- Whether the real API's `usage` fields match what the SDK parser and Amber's spans read (cache write 1-hour share, cache reads) is untested.
- Whether Amber's span cost and `billed_usd` agree on a real run is untested; the offline run agrees because both tables hold the same prices today.
