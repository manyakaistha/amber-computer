# Final assistant redesign verification and chat 503 root cause

The instrumented baseline used `b8e57854eec9a303104a122a04e0de685282775f` and retained the original browser Retry logic. The final demo and full eval runs used `ff7328d3b3524b4965bf208e89d40ac8e8a04295`. The focused pytest run used `d8819b43f4e9930b3d2a289660e03e904e9837f1`, which contains the same app code. The later commit freezes the capture's voice transition at the 90 ms frame as soon as its animation starts.

## Chat failure

On the baseline, the second live text turn returned HTTP 503 after 90.002 seconds with `{"error":{"message":"Assistant provider unavailable"}}`. The preceding 10-second browser request window was empty. Amberd logged `TimeoutError` inside the Codex provider and `AssistantUnavailable` after 90.02 seconds. The browser's Retry then completed the staged review. The earlier contextual Stop produced `net::ERR_ABORTED` and the server logged `ClientDisconnected`. [Browser trace](capture-before-503-trace.json) · [Server events](capture-before-server.json) · [Baseline capture](capture-before-summary.json)

The old capture also routed its outage prompt to a synthetic 503 and clicked Retry while the route was still installed. Both requests had the same synthetic response body. That Retry appeared as a provider retry in the earlier committed summaries. The current capture sends one fixture request and records simulated and live 503s separately.

Amberd now gives Codex 50 seconds for its first attempt and 40 seconds for one retry after a subprocess timeout. It reaps the timed-out process before retrying. Both attempts run inside the same request and the 95-second API deadline. Amber applies the validated reply once. A subprocess regression test verifies the reap, retry, and per-call stderr capture.

## Commands

Run the commands from the repository root. Use an empty `$RUN/demo` for each fresh demo and keep its random bearer token in a private `$RUN/token.env`. `--manual-rev-b` keeps the initial Cobalt award open. The independent UI check injects Revision B and the stale-only check reuses that demo. Navigation and manager requests share a separate demo. The conversation, agentic, and capture runs each use fresh demos.

```bash
npm ci --prefix apps/mission_control
uv sync --all-packages --extra voice
mkdir -p var
npm run build --prefix apps/mission_control

RUN=$(mktemp -d "$PWD/var/final-503.XXXXXX")
mkdir "$RUN/demo"
(umask 077; python -c 'import secrets; print("AMBER_TOKEN=" + secrets.token_urlsafe(32))' > "$RUN/token.env")
set -a
source "$RUN/token.env"
set +a

AMBER_ASSISTANT_PROVIDER=codex AMBER_TRANSCRIPTION_PROVIDER=local \
  AMBER_ASSISTANT_DIAGNOSTICS_DIR="$RUN/demo" \
  uv run --no-sync --all-packages --extra voice python scripts/demo.py \
  --dir "$RUN/demo" --manual-rev-b --amberd-port 9020 --demo-port 9030 --ui-port 5483
```

The demos used Codex CLI 0.174.0 and local faster-whisper `tiny.en`. The fake microphone used eSpeak NG clips saying “Brief me on what needs attention” and “Confirm.” FFmpeg added 750 ms of lead-in silence and at least 2.2 seconds of trailing silence, then converted the clips to 48 kHz mono PCM WAV. The first conversation run stopped because local ASR produced “Yes, a proo.” for the initial clip. The replacement “Confirm” clip transcribed correctly in two microphone probes. The capture trace measures elapsed time from Playwright's request and response events on this replay.

```bash
UI=http://127.0.0.1:5483
uv run --no-project --with playwright python scripts/capture_assistant_ui.py \
  --url "$UI" --audio var/voice_sample.wav --out "$RUN/capture"
uv run --no-project --with playwright python scripts/verify_conversation.py \
  --url "$UI" --audio var/confirm-v2.wav --out "$RUN/conversation"
uv run --no-project --with playwright python scripts/verify_navigation.py \
  --url "$UI" --out "$RUN/navigation"
uv run --no-sync --all-packages --with playwright python scripts/verify_manager_requests.py \
  --url "$UI" --db "$RUN/demo/harness.db" --out "$RUN/manager"
uv run --no-project --with playwright python scripts/verify_independent_ui.py \
  --url "$UI" --out "$RUN/independent"
uv run --no-project --with playwright python scripts/verify_independent_ui.py \
  --url "$UI" --stale-only --out "$RUN/stale"
uv run --no-sync --all-packages python scripts/verify_assistant_agentic.py \
  --base http://127.0.0.1:9020 --demo-log "$RUN/token.env" --out "$RUN/agentic" \
  --expect-expiry --expect-outcome

export UV_NO_SYNC=true
uv run --all-packages pytest -q evals/test_assistant_providers.py \
  evals/test_assistant_disconnect.py evals/test_e1_enterprise_auth.py \
  evals/test_assistant_agentic.py evals/test_assistant_claim_guard.py \
  --junitxml=var/final-focused.xml
uv run --all-packages pytest -q evals --junitxml=var/completed-full.xml
```

The two quote evidence checks were rerun on the final SHA and in a separate source archive of `34e511b`. The baseline run also included the inbound MCP test.

```bash
quote_checks=(
  evals/test_54_quote_amend.py::test_plain_text_vendor_reply_becomes_cited_leveling_input
  evals/test_54_quote_amend.py::test_contradictory_or_unresolved_quote_evidence_opens_a_ticket_and_is_excluded
)
uv run --all-packages pytest -q "${quote_checks[@]}" --junitxml=var/current-selected.xml

baseline_dir=$(mktemp -d "$PWD/var/baseline-34e511b.XXXXXX")
git archive 34e511b | tar -xf - -C "$baseline_dir"
(
  cd "$baseline_dir"
  uv sync --all-packages
  uv run --all-packages pytest -q "${quote_checks[@]}" \
    evals/test_inbound_mcp_e2e.py::test_inbound_mcp_end_to_end --junitxml=baseline-selected.xml
)
```

## Results

| Check | Result | Report |
|---|---|---|
| Mission Control build | PASS | `npm run build --prefix apps/mission_control` |
| Focused pytest | PASS, 98 tests | [pytest-focused.json](pytest-focused.json) |
| Navigation | PASS | [navigation-verification.json](navigation-verification.json) |
| Manager requests | PASS | [request-verification.json](request-verification.json) |
| Independent UI | PASS | [independent-ui-verification.json](independent-ui-verification.json) |
| Independent UI stale-only | PASS | [stale-approval-verification.json](stale-approval-verification.json) |
| HTTP agentic with expiry and outcome | PASS, 9 checks | [agentic report](agentic/report.json) |
| Isolated quote checks on the final SHA | PASS, 2 tests | [pytest-final-selected.json](pytest-final-selected.json) |
| Full eval suite, `pytest -q evals` on `ff7328d` code | 719 passed, 1 failed, 6 skipped (726 tests, 929 s). The one failure is `test_inbound_mcp_end_to_end`, which also fails on `34e511b` ([pytest-baseline-selected.json](pytest-baseline-selected.json)); its assertion expects 2 job templates and the repo has 3. | [pytest-full.json](pytest-full.json) |
| `verify_conversation.py` (voice dictation, editable transcript, voice confirm) | **INCONCLUSIVE, blocked by Codex quota.** The first live chat turn returned 503 "Assistant provider failed" after 7 s, because `codex exec` exits 1 with "You've hit your usage limit ... try again at 7:52 PM". This is a provider quota failure, not a pass or a fail of the redesign. An earlier run stopped on ASR drift ("Yes, a proo.") before the clip was replaced. The conversation steps that need live Codex are partly covered by the agentic check, whose `voice-confirm` step passed with the same "Confirm." clip. | [conversation-blocked-by-quota.txt](conversation-blocked-by-quota.txt) |

| Capture | Result | Live 503s | Simulated 503s | Reports |
|---|---|---:|---:|---|
| Instrumented baseline | PASS after Retry | 1 | 2 | [Summary](capture-before-summary.json), [trace](capture-before-503-trace.json) |
| After fix, run 1 | PASS | 0 | 1 | [Summary](capture-after-1-summary.json), [trace](capture-after-1-503-trace.json) |
| After fix, run 2 | PASS | 0 | 1 | [Summary](capture-after-2-summary.json), [trace](capture-after-2-503-trace.json) |
| After fix, run 3 | PASS | 0 | 1 | [Summary](capture-after-3-summary.json), [trace](capture-after-3-503-trace.json) |

## Quote evidence flake

`evals/test_54_quote_amend.py::test_contradictory_or_unresolved_quote_evidence_opens_a_ticket_and_is_excluded` failed in two earlier full-suite runs on this branch (test position 50 each time), while the suite shared the machine with live demos, a Chromium capture and Codex subprocesses. It passed in the full run recorded above, in two isolated reruns on the final SHA ([pytest-final-selected.json](pytest-final-selected.json)), and in an isolated run on the `34e511b` archive. The test file and the code it exercises are unchanged by this branch. The failure output of the two failing runs was lost when their process was stopped, so the cause is **not established**. It is probably timing or load sensitive. Treat it as an intermittent, unexplained failure that needs its own investigation.

## Root cause, short form

The 503 was `asyncio.TimeoutError` in the Codex CLI subprocess. A text turn took longer than amberd's 90 s provider deadline on one of three turns per run, which is why the turn changed between runs. Aborted Stop requests (`net::ERR_ABORTED` / `ClientDisconnected`) were not the cause; they never overlapped the failing turn. Why the pure-HTTP script never hit a stall is not established; three runs is a small sample for a provider-side stall. The fix is the bounded retry described above.

## Counts

Live-chat 503s per capture run, counted by the instrumented capture script (`live_chat_503_count`): before, 1 in the baseline run; after, 0, 0, 0 in three consecutive runs. Each run also records exactly one simulated 503 from the deliberate outage fixture (`simulated_chat_503_count`). Dataset: the seeded demo, three live Codex text turns plus one voice turn per run. Limiter: only one baseline run was instrumented, so "before" is one observed reproduction of an intermittent fault, and "after" is three clean runs. Three clean runs is consistent with the fix, not proof of absence.
