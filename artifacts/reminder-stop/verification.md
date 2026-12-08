# Reminder stop verification

Branch: `feat/reminder-stop-2` (ported unchanged from `feat/reminder-stop`). Base: `b829df01` from `origin/design/independent-workspace`.

The original catalog could not stop a reminder loop on confirmation. `loop` expanded into a fixed sequence, and
`wait.event` advanced on both an event and a timeout. Structural acceptance of that plan did not prove the goal.

`test_plain_event_wait_loop_does_not_stop_after_confirmation` runs the event-wait loop described in the task.
After confirmation, both reminders send once approved, without another clock advance. The test uses the real engine,
SQLite stores, dispatch receipts, and SandboxMail. The original Sonnet JSON was not supplied or found locally,
so this reproduces its described structure rather than claiming to replay that exact payload.

## Resulting behavior

`loop.params.until_event` names an entry `wait.event` in the loop body. Every other body node must follow it.
Timeouts allow approved reminders. A matching event skips remaining loop work and supersedes open approvals.
The event match uses the persisted wait predicate, including optional reply correlation and quorum.
Every effect retains its approval requirement and the existing iteration, wait, and node bounds.

The dispatch transaction rechecks confirmation before preparing a new send or consuming its receipt.
A send already prepared retains its delivery and reconciliation outcome. Completion waits for that outcome.
Skipped emails are reported as skipped, never counted as committed sends.

Later iterations can now resolve `reply_to` to any ancestor email, as the validator already permitted.
Revision signatures and reference rewriting retain the stop condition across revisions and equivalent node renames.

## Files changed

| File | Change |
|---|---|
| `packages/amber_harness/src/amber_harness/planner/ir.py` | Bounded `until_event` expansion and body-shape validation |
| `packages/amber_harness/src/amber_harness/planner/plan_validator.py` | Validate expanded stop references |
| `packages/amber_harness/src/amber_harness/planner/adaptive.py` | Describe the capability and show the reminder pattern |
| `packages/amber_harness/src/amber_harness/planner/revision.py` | Rewrite and fingerprint stop references |
| `packages/amber_harness/src/amber_harness/core.py` | Persist skips and supersede pending approvals in causal order |
| `packages/amber_harness/src/amber_harness/ledger.py` | Recheck before first dispatch preparation |
| `packages/amber_harness/src/amber_harness/nodes.py` | Resolve ancestor email reply correlation |
| `packages/amber_harness/src/amber_harness/composed_nodes.py` | Verify event-caused skips without claiming delivery |
| `evals/test_e7_adaptive_planning.py` | Runtime, validation, timing, restart, dispatch, and revision regressions |
| `evals/test_unfamiliar_goal_connected.py` | Verify confirmation stops reminders through daemon MCP tools |
| `evals/held_out/harness.py` | Stage unchanged frozen answers under current prompt keys in temporary directories |
| `docs/production/UNFAMILIAR_GOALS.md` | Reference pattern, boundaries, and replay provenance |
| `artifacts/reminder-stop/live-call-1.json` | Selected results and token records from the authorized live attempt |
| `artifacts/reminder-stop/verification.md` | This handoff |

The frozen scenarios, replay answers, and manifest are unchanged. Temporary replay variants remain explicitly
hand-authored test inputs. They are not evidence of current live model quality.

## Verification

Setup completed in the isolated worktree with `uv sync --all-packages`. Provider keys were unset for every execution.

```sh
env -u ANTHROPIC_API_KEY -u OPENAI_API_KEY uv run --all-packages pytest -q \
  evals/test_e7_adaptive_planning.py \
  evals/test_unfamiliar_goal_connected.py \
  evals/test_live_model_runs.py \
  tests/engine/test_engine.py \
  tests/engine/test_ledger_refusal.py \
  evals/test_r1_reply_loop.py \
  evals/test_r1_m6_ledger.py
```

Result: **117 passed, 1 skipped**. The skip is the separate opt-in connected live-recording test.
After strengthening the old-loop reproduction to require both post-confirmation sends, its focused rerun also passed:

```sh
env -u ANTHROPIC_API_KEY -u OPENAI_API_KEY uv run --all-packages pytest -q \
  evals/test_e7_adaptive_planning.py -k plain_event_wait_loop
```

Result: **1 passed, 50 deselected**.

The connected guarded variant starts the daemon and four MCP servers, submits the goal, approves the original email,
then submits a confirmation webhook through `submit_external_event`. It observes `SUCCEEDED`, both reminders
`SKIPPED`, no open approvals, and exactly one outbound email. No real recipient receives mail.

```sh
env -u ANTHROPIC_API_KEY -u OPENAI_API_KEY uv run --all-packages python scripts/lint_invariants.py
git diff --check
```

Result: invariant lint passed for 259 runtime files. The whitespace check passed.

## Live attempt

One call was attempted out of the authorized maximum of three. No fallback model was used.
The one-row matrix was:

```yaml
runs:
  - provider: codex_cli
    model: gpt-6.1-terra
    effort: low
```

```sh
env -u ANTHROPIC_API_KEY -u OPENAI_API_KEY uv run --all-packages python scripts/live_model_runs.py \
  --matrix var/reminder-stop-terra-matrix.yaml \
  --scenarios heldout --heldout a_unfamiliar_job_waits_and_loop --repeats 1 \
  --codex-home ~/.codex --max-usd-imputed 0.3 --out var/reminder-stop-terra-1
```

The runner returned exit 1, `passed=false`, and `PLANNER_UNAVAILABLE`. The account rejected the requested model with
HTTP 400, `model_not_found`, and `model_not_in_accessible_catalog`. This is an access limiter, not a planner answer.
The runner's dollar limit is checked between runs, not during a call.

| Call | Input tokens | Cached input tokens | Output tokens | Inference completed | Quality verdict |
|---|---:|---:|---:|---|---|
| 1 | 0 | 0 | 0 | No | INCONCLUSIVE |

Both CLI stdout usage and the call's transcript report zero tokens. The runner recorded one failed CLI call,
no replay hit, and zero imputed dollars. See `live-call-1.json` for the command, error, and retained usage records.
The raw runner output remains in the ignored `var/reminder-stop-terra-1` directory of this worktree.

## Not verified

- Live Terra plan generation and model quality. The account rejected the model before inference.
- The exact original Sonnet payload. Its described event-wait loop is reproduced deterministically.
- The optional connected live-recording test and the full repository suite. Only targeted tests were authorized and run.

## Rerun on `b829df01` (feat/reminder-stop-2)

The patch from `feat/reminder-stop` applied cleanly. No drifted base file overlaps it. Provider keys were unset.

- `pytest -q evals/test_e7_adaptive_planning.py evals/test_unfamiliar_goal_connected.py evals/test_r1_catalog_planner.py`: **92 passed, 1 skipped** (the owner-only live recording).
- `pytest -q tests/engine/test_engine.py tests/engine/test_ledger_refusal.py evals/test_r1_reply_loop.py evals/test_r1_m6_ledger.py evals/test_live_model_runs.py`: **56 passed**.
- `scripts/lint_invariants.py`: OK, 260 runtime files. `git diff --check`: clean.

No live model calls were made in this rerun.
