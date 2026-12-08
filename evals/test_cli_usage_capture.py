"""Token and cost capture from the subscription CLIs: the parsers pinned on trimmed REAL CLI output.

``fixtures_cli_usage/`` holds stdout saved from real calls (session/thread ids and everything but the fields read here
removed). No CLI is spawned and no network or login is touched: ``run_cli`` returns the saved stdout.
Cases marked SYNTHETIC have no real recording.
"""
from __future__ import annotations

import json
from dataclasses import asdict
from pathlib import Path

import pytest
from amber_specialist_common import cli_providers as cp
from amber_specialist_common.llm import LlmRateLimited, LlmUsage, ReplayCache

FIXTURES = Path(__file__).resolve().parent / "fixtures_cli_usage"
SCHEMA = {"type": "object", "additionalProperties": False, "required": ["answer"],
          "properties": {"answer": {"type": "string"}}}
MSGS = [{"role": "user", "content": "a small sum"}]
SYSTEM = "Answer."


@pytest.fixture
def anyio_backend():
    return "asyncio"


def replay_stdout(monkeypatch, name: str, rc: int = 0) -> None:
    out = (FIXTURES / name).read_text()

    async def fake_run(argv, **kw):
        return rc, out, ""

    monkeypatch.setattr(cp, "run_cli", fake_run)
    monkeypatch.setattr(cp, "resolve_binary", lambda binary: binary)


def llm(provider: str, tmp_path: Path, **kw):
    if provider == "codex_cli":
        kw.setdefault("codex_home", str(tmp_path / "never-read"))
    return cp.cli_llm(provider, cache=ReplayCache(tmp_path / "replay"), record=True, **kw)


async def run(provider_llm):
    return await provider_llm.complete(system=SYSTEM, messages=MSGS, schema=SCHEMA)


# ----------------------------------------------------------------------------- claude_code
@pytest.mark.anyio
async def test_claude_real_result_tokens_cost_models_then_replay(monkeypatch, tmp_path):
    replay_stdout(monkeypatch, "claude_code_haiku_result.json")
    claude = llm("claude_code", tmp_path, model="claude-haiku-5-5")
    live = await run(claude)
    assert live.usage == LlmUsage(
        calls=1, input_tokens=2, output_tokens=133, cache_read_tokens=0, cache_write_tokens=1172, reasoning_tokens=80,
        models=["claude-haiku-5-5"], subscription=True, provider="claude_code",
        reported_cost_usd=pytest.approx(0.0003011))

    entry = json.loads(next((tmp_path / "replay").glob("*.json")).read_text())
    assert entry["usage"] == asdict(live.usage)  # the recorded usage stays in the cache entry

    async def never(*a, **kw):
        raise AssertionError("a replay hit must not spawn the CLI")

    monkeypatch.setattr(cp, "run_cli", never)
    hit = await run(claude)
    assert hit.data == live.data
    # zero live calls, tokens and cost; the original recording is kept only in recorded_* and never priced
    assert hit.usage == LlmUsage(replay=True, provider="replay", models=["claude-haiku-5-5"], recorded_input_tokens=2,
                                 recorded_output_tokens=133, recorded_cache_write_tokens=1172,
                                 recorded_reasoning_tokens=80)


def test_claude_extra_internal_models_are_all_recorded_and_counted():
    """SYNTHETIC second model: the real Haiku recording used one."""
    result = json.loads((FIXTURES / "claude_code_haiku_result.json").read_text())
    result["modelUsage"]["claude-extra-model"] = {
        "inputTokens": 10, "outputTokens": 20, "cacheReadInputTokens": 30, "cacheCreationInputTokens": 40,
        "thinkingTokens": 5, "costUSD": 0.001}
    result["total_cost_usd"] += 0.001
    u = cp.claude_usage(result, "claude-haiku-5-5")
    assert u.models == ["claude-haiku-5-5", "claude-extra-model"]
    assert (u.input_tokens, u.output_tokens, u.cache_read_tokens, u.cache_write_tokens, u.reasoning_tokens) == (
        12, 153, 30, 1212, 85)
    assert u.reported_cost_usd == pytest.approx(0.0013011)
    # the requested model stays first even if the CLI lists it last (Pricing prices by models[0])
    result["modelUsage"] = dict(reversed(result["modelUsage"].items()))
    assert cp.claude_usage(result, "claude-haiku-5-5").models[0] == "claude-haiku-5-5"


def test_claude_without_cost_or_model_usage_reports_none_not_zero():
    u = cp.claude_usage({"usage": {"input_tokens": 7, "output_tokens": 3}}, "claude-haiku-5-5")
    assert u.reported_cost_usd is None and u.models == ["claude-haiku-5-5"] and u.reasoning_tokens == 0


# ----------------------------------------------------------------------------- codex_cli
@pytest.mark.anyio
async def test_codex_real_usage_limit_is_rate_limited_with_reset_time(monkeypatch, tmp_path):
    replay_stdout(monkeypatch, "codex_cli_usage_limit.jsonl", rc=1)
    with pytest.raises(LlmRateLimited) as ei:
        await run(llm("codex_cli", tmp_path, model="gpt-6.1-terra"))
    reset = ei.value.reset_at  # "try again at 4:17 PM": a local clock time, today or tomorrow
    assert reset is not None and reset.tzinfo is not None and (reset.hour, reset.minute) == (16, 17)
    assert not list((tmp_path / "replay").glob("*.json"))


@pytest.mark.anyio
async def test_codex_real_turn_tokens_and_reasoning_then_replay(monkeypatch, tmp_path):
    replay_stdout(monkeypatch, "codex_cli_terra_low.jsonl")
    codex = llm("codex_cli", tmp_path, model="gpt-6.1-terra", effort="low")
    live = await run(codex)
    assert live.data == {"answer": "363"}
    # the 14 reasoning tokens are read as a share of the 31 output tokens (see codex_usage); codex reports no cost
    assert live.usage == LlmUsage(calls=1, input_tokens=26137, output_tokens=31, reasoning_tokens=14,
                                  models=["gpt-6.1-terra"], subscription=True, provider="codex_cli")
    assert (await run(codex)).usage == LlmUsage(replay=True, provider="replay", models=["gpt-6.1-terra"],
                                                recorded_input_tokens=26137, recorded_output_tokens=31,
                                                recorded_reasoning_tokens=14)


def test_codex_cached_and_cache_write_are_split_out_of_input():
    """SYNTHETIC counts (the real recording had 0 of both). Cached-inside-input is codex's own accounting;
    cache-write-inside-input is inferred from codex's test data."""
    u = cp.codex_usage({"input_tokens": 100, "cached_input_tokens": 40, "cache_write_input_tokens": 25,
                        "output_tokens": 10, "reasoning_output_tokens": 5}, "gpt-6.1-terra")
    assert (u.input_tokens, u.cache_read_tokens, u.cache_write_tokens, u.output_tokens, u.reasoning_tokens) == (
        35, 40, 25, 10, 5)


@pytest.mark.parametrize("effort", ["low", "medium", "high", "xhigh"])
@pytest.mark.parametrize("model", ["gpt-6.1-sol", "gpt-6.1-terra", "gpt-6.2-sol"])
def test_codex_models_and_efforts_pass_through_unchanged(model, effort, monkeypatch):
    monkeypatch.setenv("AMBER_CODEX_MODEL", model)
    monkeypatch.setenv("AMBER_CODEX_EFFORT", effort)
    argv = cp.CodexCliStructuredLLM().build_argv("codex", schema_path="s.json")
    assert argv[argv.index("-m") + 1] == model
    assert f"model_reasoning_effort={effort}" in argv


def test_codex_unknown_effort_is_refused(monkeypatch):
    monkeypatch.setenv("AMBER_CODEX_EFFORT", "maximum")
    with pytest.raises(ValueError, match="AMBER_CODEX_EFFORT"):
        cp.CodexCliStructuredLLM()


# ----------------------------------------------------------------------------- LlmUsage.add
def total(*parts: LlmUsage) -> LlmUsage:
    acc = LlmUsage()
    for p in parts:
        acc.add(p)
    return acc


CLAUDE = LlmUsage(calls=1, input_tokens=2, output_tokens=133, cache_write_tokens=1172, reasoning_tokens=80,
                  models=["claude-haiku-5-5"], subscription=True, provider="claude_code", reported_cost_usd=0.0003)
CODEX = LlmUsage(calls=1, input_tokens=600, output_tokens=30, cache_read_tokens=400, reasoning_tokens=5,
                 models=["gpt-6.1-terra"], subscription=True, provider="codex_cli")
HIT = LlmUsage(replay=True, provider="claude_code")


def test_add_sums_every_field():
    assert total(CLAUDE) == CLAUDE  # an untouched accumulator is neutral
    two = total(CLAUDE, CLAUDE)
    assert (two.calls, two.input_tokens, two.output_tokens, two.cache_write_tokens, two.reasoning_tokens) == (
        2, 4, 266, 2344, 160)
    assert two.provider == "claude_code" and two.reported_cost_usd == pytest.approx(0.0006)
    assert two.models == ["claude-haiku-5-5"] and two.subscription and not two.replay


def test_add_reported_cost_is_none_only_if_all_parts_are_none():
    assert total(CODEX, CODEX).reported_cost_usd is None
    assert total(CODEX, CLAUDE).reported_cost_usd == total(CLAUDE, CODEX).reported_cost_usd == pytest.approx(0.0003)
    assert total(LlmUsage(calls=1, reported_cost_usd=0.0), CODEX).reported_cost_usd == 0.0


def test_add_provider_is_mixed_once_parts_differ_and_stays_mixed():
    assert total(CLAUDE, CODEX).provider == total(CLAUDE, CODEX, CLAUDE).provider == "mixed"
    unlabelled = LlmUsage(calls=1, input_tokens=5)  # e.g. the API clients, which set no provider
    assert total(unlabelled, CLAUDE).provider == total(CLAUDE, unlabelled).provider == "mixed"
    assert total(unlabelled, unlabelled).provider is None
    assert total(CLAUDE, LlmUsage()).provider == "claude_code"


def test_add_replay_only_while_nothing_live_is_in_the_sum():
    assert total(HIT).replay and total(HIT, HIT).replay and total(HIT, LlmUsage()).replay
    assert not total(HIT, CLAUDE).replay and not total(CLAUDE, HIT).replay
    assert not total().replay
