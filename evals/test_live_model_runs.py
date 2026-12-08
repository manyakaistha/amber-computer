"""Offline tests for scripts/live_model_runs.py and amber_harness.usage_transcripts (no model, no network, no real CLI).

* matrix parsing and pricing (refuses what would report a wrong or $0 figure);
* the transcript parsers on small synthetic lines in the documented formats (docs/production/USAGE_SOURCES.md);
* aggregation;
* the WHOLE run loop end to end against stub ``claude`` / ``codex`` executables on PATH that behave like the real CLIs
  (stdout JSON + a transcript written under the call's cwd only when persistence is not disabled). That exercises the real
  provider (cli_providers), the real adaptive planner, Amber's store and the cross-check, and shows the three counts agree.

What this does NOT show: that a real CLI's numbers agree; that is the live smoke run recorded in the handoff.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest
from amber_harness import usage_transcripts as ut

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "evals"))
import live_model_runs as lmr

pytestmark = pytest.mark.anyio


# ================================================================================================== matrix / prices
def test_owner_matrix_parses_with_codex_default_effort_and_every_model_priced():
    rows = lmr.parse_matrix((ROOT / "config/live_model_matrix.yaml").read_text(), lmr.LITELLM_PRICES)
    assert [r.label for r in rows] == ["codex_cli:gpt-6.1-sol@low", "codex_cli:gpt-6.1-terra@low",
                                       "claude_code:claude-haiku-5-5",
                                       "claude_code:claude-sonnet-5-5", "claude_code:claude-opus-5-5"]
    assert lmr.parse_matrix("- {provider: codex_cli, model: gpt-6.1-terra}", lmr.LITELLM_PRICES)[0].effort == "low"


@pytest.mark.parametrize("text,needle", [
    ("runs: []", "non-empty"),
    ("- {provider: anthropic, model: claude-haiku-5-5}", "provider must be"),
    ("- {provider: codex_cli, model: gpt-6.1-terra, effort: high}", "codex effort"),
    ("- {provider: claude_code, model: claude-haiku-5-5, effort: low}", "codex_cli only"),
    ("- {provider: claude_code, model: claude-unknown-9}", "no price"),
    ("- {provider: claude_code, model: claude-haiku-5-5}\n- {provider: claude_code, model: claude-haiku-5-5}", "duplicate"),
    ("- {provider: claude_code, model: claude-haiku-5-5, temp: 1}", "unknown keys"),
])
def test_matrix_refuses_bad_rows(text, needle):
    with pytest.raises(lmr.MatrixError, match=needle):
        lmr.parse_matrix(text, lmr.LITELLM_PRICES)


def test_price_override_file_adds_a_model_and_refuses_negative(tmp_path):
    p = tmp_path / "p.yaml"
    p.write_text("models:\n  my-model: {input: 1.0, cache_read: 0.1, cache_write: 1.25, output: 2.0}\n")
    prices, source = lmr.load_prices(str(p))
    assert prices["my-model"]["output"] == 2.0 and "overrides" in source
    p.write_text("models:\n  my-model: {input: -1.0, cache_read: 0.1, output: 2.0}\n")
    with pytest.raises(lmr.MatrixError):
        lmr.load_prices(str(p))


def test_imputed_usd_prices_each_token_type_and_the_one_hour_cache_write_share():
    t = {"input_tokens": 1_000_000, "cache_read_tokens": 1_000_000, "cache_write_tokens": 1_000_000,
         "cache_write_1h_tokens": 400_000, "output_tokens": 1_000_000}
    # haiku: 0.10 in + 0.01 read + 0.6M*0.125 + 0.4M*0.20 + 0.50 out
    assert lmr.impute_usd(t, lmr.LITELLM_PRICES["claude-haiku-5-5"]) == pytest.approx(0.10 + 0.01 + 0.075 + 0.08 + 0.50)
    # gpt-6.1-terra has no 1h rate: the whole write is priced at the 5-minute write rate
    assert lmr.impute_usd(t, lmr.LITELLM_PRICES["gpt-6.1-terra"]) == pytest.approx(1.00 + 0.05 + 1.25 + 5.00)


# ================================================================================================ transcript parsers
def _claude_line(mid, rid, usage, model="claude-haiku-5-5", typ="assistant"):
    return json.dumps({"type": typ, "requestId": rid, "uuid": f"u-{mid}-{len(json.dumps(usage))}",
                       "message": {"id": mid, "model": model, "role": "assistant", "content": [{"type": "text", "text": "x"}],
                                   "usage": usage}})


def _cu(inp, out, cr=0, cw=0, cw1h=0, think=0):
    return {"input_tokens": inp, "output_tokens": out, "cache_read_input_tokens": cr, "cache_creation_input_tokens": cw,
            "cache_creation": {"ephemeral_1h_input_tokens": cw1h, "ephemeral_5m_input_tokens": cw - cw1h},
            "output_tokens_details": {"thinking_tokens": think}}


def test_claude_parser_dedupes_by_message_and_request_id_keeping_the_last_copy_and_skips_synthetic():
    lines = [
        json.dumps({"type": "user", "message": {"role": "user", "content": "secret prompt"}}),
        _claude_line("msg_1", "req_1", _cu(10, 1, cr=100, cw=50, cw1h=20)),      # partial (first content block)
        _claude_line("msg_1", "req_1", _cu(10, 40, cr=100, cw=50, cw1h=20, think=7)),  # final copy of the same message
        _claude_line("msg_2", "req_2", _cu(5, 3)),
        _claude_line("err", "", _cu(0, 0), model="<synthetic>"),               # local error, no API call
        "not json",
        "",
    ]
    t = ut.claude_usage_from_lines(lines)
    assert (t.calls, t.input_tokens, t.cache_read_tokens, t.cache_write_tokens, t.cache_write_1h_tokens,
            t.output_tokens, t.reasoning_tokens) == (2, 15, 100, 50, 20, 43, 7)
    assert t.total_tokens == 15 + 100 + 50 + 43 and t.models == {"claude-haiku-5-5": 2}
    assert "secret" not in json.dumps(t.as_dict())


def test_claude_transcripts_are_found_by_the_slug_of_the_real_cwd_and_missing_ones_are_reported(tmp_path):
    cwd = "/private/tmp/amblr-x/amber-claude_code-ab_c"
    assert ut.claude_slug(cwd) == "-private-tmp-amblr-x-amber-claude-code-ab-c"
    d = tmp_path / "projects" / ut.claude_slug(cwd)
    d.mkdir(parents=True)
    (d / "s.jsonl").write_text(_claude_line("m", "r", _cu(3, 4)) + "\n")
    cc = ut.claude_usage_for_cwds([cwd, "/private/tmp/amblr-x/never-ran"], config_dir=tmp_path)
    assert cc.totals.calls == 1 and cc.totals.output_tokens == 4
    assert cc.found == [cwd] and cc.missing == ["/private/tmp/amblr-x/never-ran"] and cc.files == 1


def _codex_rollout(path: Path, sid: str, cwd: str, events: list[dict], started="2026-12-08T10:00:00Z", model="gpt-6.1-terra"):
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = [{"timestamp": started, "type": "session_meta",
              "payload": {"id": sid, "cwd": cwd, "timestamp": started, "base_instructions": {"text": "do not read me"}}},
             {"timestamp": started, "type": "turn_context", "payload": {"model": model, "cwd": cwd}}]
    lines += [{"timestamp": started, "type": "event_msg", "payload": {"type": "token_count", "info": e}} for e in events]
    path.write_text("\n".join(json.dumps(x) for x in lines) + "\n")


def _tc(last, total):
    return {"last_token_usage": last, "total_token_usage": total}


def _cx(inp, cached, out, reason):
    return {"input_tokens": inp, "cached_input_tokens": cached, "cache_write_input_tokens": 0, "output_tokens": out,
            "reasoning_output_tokens": reason, "total_tokens": inp + out}


def test_codex_parser_sums_last_usage_skips_repeated_totals_and_stores_uncached_input(tmp_path):
    p = tmp_path / "r.jsonl"
    u1, u2 = _cx(1000, 600, 50, 20), _cx(500, 400, 10, 0)
    _codex_rollout(p, "sid-1", "/tmp/x", [None, _tc(u1, u1), _tc(u1, u1), _tc(u2, _cx(1500, 1000, 60, 20))])
    s = ut.codex_session_from_lines(p.read_text().splitlines(), p)
    t = s.totals
    assert (s.session_id, s.cwd, s.model) == ("sid-1", "/tmp/x", "gpt-6.1-terra")
    assert (t.calls, t.input_tokens, t.cache_read_tokens, t.output_tokens, t.reasoning_tokens) == (2, 500, 1000, 60, 20)


def test_codex_usage_matches_only_this_runs_sessions_by_thread_id_or_cwd_and_reports_missing(tmp_path):
    import time
    home, now = tmp_path / "codex", time.time()
    started = "2026-12-08T10:00:00Z"
    since = ut._ts(started) - 5
    day = home / "sessions" / "2026" / "12" / "08"
    u = _cx(100, 0, 5, 1)
    _codex_rollout(day / "rollout-a-tid-mine.jsonl", "tid-mine", "/tmp/c1", [_tc(u, u)], started)
    _codex_rollout(day / "rollout-b-tid-cwd.jsonl", "tid-other-id", "/tmp/c2", [_tc(u, u)], started)
    _codex_rollout(day / "rollout-c-foreign.jsonl", "tid-foreign", "/elsewhere", [_tc(u, u)], started)  # another agent
    _codex_rollout(day / "rollout-d-old.jsonl", "tid-old", "/tmp/c3", [_tc(u, u)], "2026-12-01T10:00:00Z")  # out of window
    for f in day.iterdir():
        os.utime(f, (now, now))
    cc = ut.codex_usage(codex_home=home, since=since, until=since + 10,
                        calls=[("tid-mine", "/tmp/c1"), (None, "/tmp/c2"), (None, "/tmp/c3"), ("tid-gone", None)])
    assert cc.totals.calls == 2 and cc.totals.input_tokens == 200 and cc.files == 2
    assert cc.found == ["tid-mine", os.path.realpath("/tmp/c2")]
    assert cc.missing == [os.path.realpath("/tmp/c3"), "tid-gone"]


# ====================================================================================================== aggregation
def _run(model, passed, calls, total, usd, wall, reported=None, skipped=False):
    if skipped:
        return {"run_id": "s", "provider": "claude_code", "model": model, "effort": None, "scenario": "x", "repeat": 1,
                "skipped": "budget"}
    tokens = {k: 0 for k in lmr.TOKEN_KEYS}
    tokens.update(input_tokens=total, total_tokens=total)
    return {"provider": "claude_code", "model": model, "effort": None, "scenario": "heldout:a", "passed": passed,
            "cli_stdout": {"calls": calls, "tokens": tokens}, "imputed_usd": {"usd": usd},
            "reported_usd": {"usd": reported}, "wall_s": wall, "replay": {"hits": 0}, "transcripts": {"status": "FOUND"}}


def test_aggregate_reports_pass_rate_and_mean_min_max_per_model_and_ignores_skipped_runs():
    [s] = lmr.aggregate([_run("m", True, 1, 100, 0.01, 2.0, 0.02), _run("m", False, 3, 300, 0.03, 4.0),
                         _run("m", True, 0, 0, 0, 0, skipped=True)])
    assert s["runs"] == 2 and s["passed"] == 1 and s["pass_rate"] == 0.5
    assert s["tokens"]["total_tokens"] == {"mean": 200, "min": 100, "max": 300}
    assert s["imputed_usd_per_run"] == {"mean": pytest.approx(0.02), "min": 0.01, "max": 0.03}
    assert s["reported_usd_per_run"]["mean"] == 0.02 and s["runs_with_reported_usd"] == 1
    md = lmr.render_md({"command": "x", "started_at": "t", "git_sha": "g", "cli_versions": {}, "price_source": "P"}, [s], [])
    assert "1/2 = 50%" in md and "imputed $ per run (P)" in md


def test_usage_log_summary_counts_hits_failures_and_cli_reported_cost(tmp_path):
    log = tmp_path / "u.jsonl"
    log.write_text("\n".join(json.dumps(e) for e in [
        {"event": "call", "ts": 1.0, "provider": "claude_code", "cwd": "/a", "total_cost_usd": 0.0012,
         "usage": _cu(10, 5, cr=7, cw=3, cw1h=1, think=2)},
        {"event": "call", "ts": 2.0, "provider": "codex_cli", "cwd": "/b", "thread_id": "t", "usage": _cx(100, 60, 9, 4)},
        {"event": "replay_hit", "ts": 3.0}, {"event": "call_failed", "ts": 3.5, "error": "LlmRateLimited"},
    ]) + "\n")
    s = lmr.read_usage_log(log)
    assert s["calls"] == 2 and s["replay_hits"] == 1 and s["failed_calls"] == ["LlmRateLimited"]
    assert s["tokens"] == {"input_tokens": 50, "cache_read_tokens": 67, "cache_write_tokens": 3, "cache_write_1h_tokens": 1,
                           "output_tokens": 14, "reasoning_tokens": 6, "total_tokens": 134}
    assert s["reported_usd"] == 0.0012 and s["codex_calls"] == [("t", "/b")] and s["window"] == (1.0, 3.5)


def test_multi_model_stdout_log_prices_internal_models_and_flags_missing_prices(tmp_path):
    log = tmp_path / "cli_usage.jsonl"
    call = {"event": "call", "ts": 1, "provider": "claude_code", "model": "claude-sonnet-5-5",
            "total_cost_usd": 0.0419488, "usage": {"input_tokens": 2}, "model_usage": {
                "sonnet-alias": {"canonicalModel": "claude-sonnet-5-5", "inputTokens": 2,
                    "cacheCreationInputTokens": 3739, "cacheCreationEphemeral1hInputTokens": 3739,
                    "outputTokens": 2673, "thinkingTokens": 1006},
                "claude-haiku-5-5": {"inputTokens": 1283, "outputTokens": 261, "thinkingTokens": 239}}}
    log.write_text(json.dumps(call) + "\n")
    summary = lmr.read_usage_log(log)
    assert summary["calls"] == 1 and summary["tokens"]["total_tokens"] == 7958
    assert summary["by_model"]["claude-haiku-5-5"]["total_tokens"] == 1544
    assert lmr.impute_by_model(summary["by_model"], lmr.LITELLM_PRICES) == pytest.approx(0.0419488, abs=1e-9)
    assert lmr.impute_by_model(lmr.stdout_by_model(call), lmr.LITELLM_PRICES) == summary["reported_usd"]
    prices = {m: p for m, p in lmr.LITELLM_PRICES.items() if m != "claude-haiku-5-5"}
    assert lmr.impute_by_model(summary["by_model"], prices) is None

    rec = _run("claude-sonnet-5-5", True, 1, 7958, None, 1)
    rec.update(run_id="offline-multi", outcome="DONE", final_status="SUCCEEDED",
               diff_spans_minus_transcripts=None, diff_stdout_minus_transcripts=None)
    assert lmr.aggregate([rec])[0]["imputed_usd_per_run"] is None
    markdown = lmr.render_md({"command": "offline", "started_at": "t", "git_sha": "g", "cli_versions": {},
                             "price_source": "test"}, lmr.aggregate([rec]), [rec])
    assert "unpriced" in markdown


def test_cli_provider_keeps_transcripts_only_when_asked(monkeypatch):
    from amber_specialist_common.cli_providers import (
        ClaudeCodeStructuredLLM,
        CodexCliStructuredLLM,
    )
    c, x = ClaudeCodeStructuredLLM(model="claude-haiku-5-5"), CodexCliStructuredLLM(model="gpt-6.1-terra", codex_home="h")
    monkeypatch.delenv("AMBER_CLI_KEEP_TRANSCRIPTS", raising=False)
    assert "--no-session-persistence" in c.build_argv("claude", system="s", schema={})
    assert "--ephemeral" in x.build_argv("codex", schema_path="p")
    monkeypatch.setenv("AMBER_CLI_KEEP_TRANSCRIPTS", "1")
    assert "--no-session-persistence" not in c.build_argv("claude", system="s", schema={})
    assert "--ephemeral" not in x.build_argv("codex", schema_path="p")


def test_ports_in_range_keeps_ephemeral_binds_inside_20000_20099():
    import socket
    with lmr.ports_in_range():
        socks = [socket.socket() for _ in range(3)]
        try:
            for s in socks:
                s.bind(("127.0.0.1", 0))
            ports = [s.getsockname()[1] for s in socks]
        finally:
            for s in socks:
                s.close()
    assert all(20000 <= p <= 20099 for p in ports) and len(set(ports)) == 3
    assert socket.socket.__name__ == "socket"  # restored


# ================================================================================ whole loop against stub CLIs
STUB = r'''"""Stub claude / codex (STUB_NAME): answers with the scenario's frozen answer, reports usage like the real CLI, and writes a transcript under
the call's cwd unless persistence is disabled (as the real CLI does)."""
import json, os, re, sys, uuid
name = os.environ["STUB_NAME"]
answer = json.load(open(os.environ["STUB_ANSWER"]))
sys.stdin.read()
cwd = os.path.realpath(os.getcwd())
if name == "claude":
    usage = {{"input_tokens": 11, "cache_read_input_tokens": 1200, "cache_creation_input_tokens": 300,
              "cache_creation": {{"ephemeral_1h_input_tokens": 100, "ephemeral_5m_input_tokens": 200}},
              "output_tokens": 77, "output_tokens_details": {{"thinking_tokens": 5}}}}
    if "--no-session-persistence" not in sys.argv:
        d = os.path.join(os.environ["CLAUDE_CONFIG_DIR"], "projects", re.sub(r"[^A-Za-z0-9]", "-", cwd))
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, str(uuid.uuid4()) + ".jsonl"), "w") as f:
            for out in (1, 77):  # two copies of one message, as the real transcript writes per content block
                u = dict(usage, output_tokens=out)
                f.write(json.dumps({{"type": "assistant", "requestId": "req_1", "cwd": cwd,
                                    "message": {{"id": "msg_1", "model": "claude-haiku-5-5", "usage": u}}}}) + "\n")
    print(json.dumps({{"type": "result", "subtype": "success", "is_error": False, "structured_output": answer,
                      "usage": usage, "total_cost_usd": 0.000123, "session_id": "s"}}))
else:
    tid = str(uuid.uuid4())
    u = {{"input_tokens": 2000, "cached_input_tokens": 1500, "cache_write_input_tokens": 0, "output_tokens": 90,
          "reasoning_output_tokens": 30}}
    if "--ephemeral" not in sys.argv:
        d = os.path.join(os.environ["CODEX_HOME"], "sessions", "2026", "12", "08")
        os.makedirs(d, exist_ok=True)
        from datetime import datetime, timezone
        ts = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
        with open(os.path.join(d, "rollout-x-" + tid + ".jsonl"), "w") as f:
            f.write(json.dumps({{"timestamp": ts, "type": "session_meta", "payload": {{"id": tid, "cwd": cwd, "timestamp": ts}}}}) + "\n")
            f.write(json.dumps({{"timestamp": ts, "type": "turn_context", "payload": {{"model": "gpt-6.1-terra"}}}}) + "\n")
            for _ in range(2):  # the duplicate token_count event the real CLI emits
                info = {{"last_token_usage": dict(u, total_tokens=2090), "total_token_usage": dict(u, total_tokens=2090)}}
                f.write(json.dumps({{"timestamp": ts, "type": "event_msg", "payload": {{"type": "token_count", "info": info}}}}) + "\n")
    for ev in ({{"type": "thread.started", "thread_id": tid}}, {{"type": "turn.started"}},
               {{"type": "item.completed", "item": {{"type": "agent_message", "text": json.dumps(answer)}}}},
               {{"type": "turn.completed", "usage": u}}):
        print(json.dumps(ev))
'''


@pytest.fixture
def stub_world(tmp_path):
    from held_out import scenarios
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    (bin_dir / "stub_cli.py").write_text(STUB.format())
    for name in ("claude", "codex"):  # a sh wrapper: a #! line cannot hold an interpreter path with spaces
        p = bin_dir / name
        p.write_text(f'#!/bin/sh\nSTUB_NAME={name} exec "{sys.executable}" "{bin_dir / "stub_cli.py"}" "$@"\n')
        p.chmod(0o755)
    answer = tmp_path / "answer.json"
    answer.write_text(json.dumps(scenarios.SCENARIOS["a_unfamiliar_job_waits_and_loop"][4]))
    env = {k: v for k, v in os.environ.items() if not k.startswith("AMBER_") and k not in lmr.API_KEY_VARS}
    env.update(PATH=f"{bin_dir}{os.pathsep}{env.get('PATH', '')}", CLAUDE_CONFIG_DIR=str(tmp_path / "claude"),
               STUB_ANSWER=str(answer))
    return tmp_path, env


@pytest.mark.parametrize("row,expect", [
    ("{provider: claude_code, model: claude-haiku-5-5}",
     {"input_tokens": 11, "cache_read_tokens": 1200, "cache_write_tokens": 300, "output_tokens": 77, "reported": 0.000123,
      # 11*0.10 + 1200*0.01 + 200*0.125 + 100*0.20 + 77*0.50, per 1M
      "usd": (11 * 0.10 + 1200 * 0.01 + 200 * 0.125 + 100 * 0.20 + 77 * 0.50) / 1e6}),
    ("{provider: codex_cli, model: gpt-6.1-terra, effort: low}",
     {"input_tokens": 500, "cache_read_tokens": 1500, "cache_write_tokens": 0, "output_tokens": 90, "reported": None,
      "usd": (500 * 1.00 + 1500 * 0.05 + 90 * 5.00) / 1e6}),
])
def test_whole_run_loop_against_a_stub_cli_three_counts_agree(stub_world, row, expect):
    tmp, env = stub_world
    (tmp / "m.yaml").write_text(f"runs:\n  - {row}\n")
    out = tmp / "out"
    p = subprocess.run([sys.executable, str(ROOT / "scripts/live_model_runs.py"), "--matrix", str(tmp / "m.yaml"),
                        "--scenarios", "heldout", "--heldout", "a_unfamiliar_job_waits_and_loop", "--out", str(out),
                        "--codex-home", str(tmp / "codex")], env=env, capture_output=True, text=True, timeout=180, check=False)
    assert p.returncode == 0, p.stderr[-2000:]
    res = json.loads((out / "results.json").read_text())
    [r] = res["runs"]
    assert r["outcome"] == "PLANNED" and r["passed"] is True and r["final_status"] == "SUCCEEDED"  # driven to the end
    assert r["mail_sent"] == 3 and r["scripted_approvals"] == 3
    assert r["replay"] == {"dir_empty_at_start": True, "hits": 0, "check": "PASS"}
    tok = r["cli_stdout"]["tokens"]
    assert r["cli_stdout"]["calls"] == 1 and {k: tok[k] for k in ("input_tokens", "cache_read_tokens",
                                                                  "cache_write_tokens", "output_tokens")} == \
        {k: expect[k] for k in ("input_tokens", "cache_read_tokens", "cache_write_tokens", "output_tokens")}
    assert r["transcripts"]["status"] == "FOUND" and r["transcripts"]["calls_with_transcript"] == 1
    zero = {"calls": 0, "input_tokens": 0, "cache_read_tokens": 0, "cache_write_tokens": 0, "output_tokens": 0, "total_tokens": 0}
    assert r["diff_stdout_minus_transcripts"] == zero and r["diff_spans_minus_transcripts"] == zero
    assert r["spans"]["llm_spans"] == 1 and r["spans"]["cost_basis"] == ["SUBSCRIPTION (imputed at list API price)"]
    assert r["imputed_usd"]["usd"] == pytest.approx(expect["usd"]) and r["reported_usd"]["usd"] == expect["reported"]
    md = (out / "results.md").read_text()
    assert "1/1 = 100%" in md and "LiteLLM list snapshot 2026-12-08" in md
    # the usage log carries numbers and ids only: nothing of the prompt, schema or answer
    log = next(out.glob("runs/*/cli_usage.jsonl")).read_text()
    assert "Switchgear" not in log and "nodes" not in log


def test_budget_stop_skips_the_remaining_runs(stub_world):
    tmp, env = stub_world
    (tmp / "m.yaml").write_text("runs:\n  - {provider: codex_cli, model: gpt-6.1-terra}\n")
    out = tmp / "out"
    p = subprocess.run([sys.executable, str(ROOT / "scripts/live_model_runs.py"), "--matrix", str(tmp / "m.yaml"),
                        "--heldout", "d_deadline_v1", "--repeats", "3", "--out", str(out), "--codex-home", str(tmp / "codex"),
                        "--max-usd-imputed", "0.0000001"], env=env, capture_output=True, text=True, timeout=180, check=False)
    runs = json.loads((out / "results.json").read_text())["runs"]
    assert [("skipped" in r) for r in runs] == [False, True, True], p.stderr[-1500:]


def test_refuses_to_start_with_a_metered_api_key(tmp_path):
    (tmp_path / "m.yaml").write_text("runs:\n  - {provider: claude_code, model: claude-haiku-5-5}\n")
    env = {**os.environ, "ANTHROPIC_API_KEY": "sk-test-not-real"}
    p = subprocess.run([sys.executable, str(ROOT / "scripts/live_model_runs.py"), "--matrix", str(tmp_path / "m.yaml"),
                        "--out", str(tmp_path / "o")], env=env, capture_output=True, text=True, timeout=60, check=False)
    assert p.returncode == 2 and "metered API credentials" in p.stderr and not (tmp_path / "o").exists()
