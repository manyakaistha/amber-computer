"""Telemetry span recorder (OTel-shaped rows in telemetry_spans; trace_id = job_id).

Wall-clock ms comes from ``time.perf_counter``; USD cost is computed deterministically from
``config/pricing.yaml`` (never estimated by an LLM). LLM spans also roll up into
``jobs.spent_usd`` / ``jobs.llm_calls`` (budget guard input) and the ``v_job_economics`` view.
"""
from __future__ import annotations

import asyncio
import json
import sqlite3
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import yaml

from amber_harness.clock import iso
from amber_harness.ids import span_id


@dataclass
class Pricing:
    version: str
    models: dict[str, dict[str, float]]
    cache_write_multiplier: float = 1.25

    @classmethod
    def load(cls, path: str | Path) -> Pricing:
        d = yaml.safe_load(Path(path).read_text())
        return cls(d["pricing_version"], d["models"], float(d.get("cache_write_multiplier", 1.25)))

    def cost(self, model: str, *, input_tokens: int, output_tokens: int, cache_read_tokens: int = 0,
             cache_write_tokens: int = 0) -> float:
        if model not in self.models:
            raise KeyError(f"no price for model {model!r} in pricing {self.version}")
        p = self.models[model]
        usd = (input_tokens * p["input"] + output_tokens * p["output"] + cache_read_tokens * p["cache_read"]
               + cache_write_tokens * p["input"] * self.cache_write_multiplier) / 1_000_000
        return round(usd, 8)


@dataclass
class Span:
    span_id: str
    trace_id: str
    kind: str
    name: str
    node_id: str | None
    parent_span_id: str | None
    started_at: str
    attrs: dict[str, Any] = field(default_factory=dict)
    model: str | None = None
    effort: str | None = None
    input_tokens: int = 0
    output_tokens: int = 0
    cache_read_tokens: int = 0
    cache_write_tokens: int = 0
    cost_usd: float = 0.0
    status: str = "OK"

    def add_llm_usage(self, pricing: Pricing, model: str, *, input_tokens: int, output_tokens: int,
                      cache_read_tokens: int = 0, cache_write_tokens: int = 0, effort: str | None = None) -> float:
        c = pricing.cost(model, input_tokens=input_tokens, output_tokens=output_tokens,
                         cache_read_tokens=cache_read_tokens, cache_write_tokens=cache_write_tokens)
        self.model, self.effort = model, effort
        self.input_tokens += input_tokens
        self.output_tokens += output_tokens
        self.cache_read_tokens += cache_read_tokens
        self.cache_write_tokens += cache_write_tokens
        self.cost_usd = round(self.cost_usd + c, 8)
        self.attrs["pricing_version"] = pricing.version
        return c


class SpanRecorder:
    def __init__(self, store: Any, pricing: Pricing | None) -> None:
        self.store = store
        self.pricing = pricing

    @asynccontextmanager
    async def span(self, trace_id: str, kind: str, name: str, *, node_id: str | None = None,
                   parent_span_id: str | None = None, attrs: dict[str, Any] | None = None,
                   span_id_: str | None = None) -> AsyncIterator[Span]:
        sp = Span(span_id_ or span_id(), trace_id, kind, name, node_id, parent_span_id, iso(datetime.now(UTC)), dict(attrs or {}))
        t0 = time.perf_counter()
        try:
            yield sp
        except BaseException as e:
            if isinstance(e, asyncio.CancelledError):
                sp.status = "CANCELLED"
            elif not getattr(e, "_amber_ok", False):  # Suspend is a normal outcome, not an error
                sp.status = "ERROR"
                sp.attrs.setdefault("error", f"{type(e).__name__}: {e}"[:500])
            raise
        finally:
            dur = int((time.perf_counter() - t0) * 1000)
            await self.store.tx(lambda c: self._write(c, sp, dur))

    async def observe_llm(self, trace_id: str, name: str, usage: Any, duration_ms: int) -> None:
        """Persist usage from a configured call whose job ID became available after the reply."""
        if not usage.calls or not usage.models:
            return
        sp = Span(span_id(), trace_id, "LLM", name, None, None, iso(datetime.now(UTC)), model=usage.models[0])
        sp.input_tokens = usage.input_tokens
        sp.output_tokens = usage.output_tokens
        sp.cache_read_tokens = usage.cache_read_tokens
        sp.cache_write_tokens = usage.cache_write_tokens
        if self.pricing and sp.model in self.pricing.models:
            sp.cost_usd = self.pricing.cost(
                sp.model, input_tokens=sp.input_tokens, output_tokens=sp.output_tokens,
                cache_read_tokens=sp.cache_read_tokens, cache_write_tokens=sp.cache_write_tokens,
            )
            sp.attrs["pricing_version"] = self.pricing.version
        else:
            sp.attrs["cost_unavailable"] = True
        if getattr(usage, "subscription", False):
            # Subscription CLI provider: tokens are measured, cost is imputed at list price (never billed).
            sp.attrs["cost_basis"] = "SUBSCRIPTION (imputed at list API price)"
        await self.store.tx(lambda c: self._write(c, sp, duration_ms))

    @staticmethod
    def _write(c: Any, sp: Span, duration_ms: int) -> None:
        c.execute(
            "INSERT INTO telemetry_spans(span_id,trace_id,parent_span_id,node_id,span_kind,name,model,effort,input_tokens,"
            "cache_write_tokens,cache_read_tokens,output_tokens,cost_usd,started_at,ended_at,duration_ms,status,attrs)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (sp.span_id, sp.trace_id, sp.parent_span_id, sp.node_id, sp.kind, sp.name, sp.model, sp.effort,
             sp.input_tokens, sp.cache_write_tokens, sp.cache_read_tokens, sp.output_tokens, sp.cost_usd,
             sp.started_at, iso(datetime.now(UTC)), duration_ms, sp.status, json.dumps(sp.attrs, default=str)))
        if sp.kind == "LLM":
            c.execute("UPDATE jobs SET spent_usd=spent_usd+?, llm_calls=llm_calls+1 WHERE job_id=?",
                      (sp.cost_usd, sp.trace_id))


def interrupt_orphan_calls(c: Any) -> list[str]:
    """Boot (R-35): a specialist call whose ``MCP_CALL_STARTED`` has no span never finished (the process died mid-call).
    Record an ``INTERRUPTED`` span under the same span id, plus an ``MCP_CALL_INTERRUPTED`` event. The span carries no
    ``specialist_usage`` and no cost: an attempt that never returned an envelope is not counted as paid. Idempotent."""
    from amber_harness.events import emit  # local: events imports nothing from here, keep the module edge one-way

    orphans = c.execute(
        "SELECT e.seq, e.job_id, e.node_id, e.payload, e.created_at FROM event_log e WHERE e.event_type='MCP_CALL_STARTED'"
        " AND NOT EXISTS (SELECT 1 FROM telemetry_spans s WHERE s.span_id=json_extract(e.payload,'$.span_id'))"
        " ORDER BY e.seq").fetchall()
    out = []
    for seq, job_id, node_id, payload, created_at in orphans:
        p = json.loads(payload)
        attrs = json.dumps({"interrupted": True, "started_seq": seq, "attempt": p.get("attempt"),
                            "reason": "process stopped before the specialist call returned"})
        row = (p["span_id"], job_id, p.get("parent_span_id"), node_id, "MCP_CALL", f"{p['server']}/{p['tool']}",
               created_at, iso(datetime.now(UTC)))
        sql = ("INSERT INTO telemetry_spans(span_id,trace_id,parent_span_id,node_id,span_kind,name,started_at,ended_at,"
               "status,attrs) VALUES (?,?,?,?,?,?,?,?,?,?)")
        try:
            c.execute(sql, (*row, "INTERRUPTED", attrs))
        except sqlite3.IntegrityError:  # a database created before the INTERRUPTED status existed
            c.execute(sql, (*row, "CANCELLED", attrs))
        emit(c, job_id, "MCP_CALL_INTERRUPTED", node_id=node_id, causation_seq=seq,
             payload={"span_id": p["span_id"], "server": p["server"], "tool": p["tool"], "started_seq": seq},
             dedupe_key=f"mcp_call_interrupted:{p['span_id']}")
        out.append(p["span_id"])
    return out


def job_economics(c: Any, job_id: str) -> dict[str, Any]:
    r = c.execute("SELECT llm_calls, input_tokens, output_tokens, cost_usd, node_busy_ms FROM v_job_economics WHERE job_id=?",
                  (job_id,)).fetchone()
    j = c.execute("SELECT max_usd, created_at, updated_at FROM jobs WHERE job_id=?", (job_id,)).fetchone()
    return {"cost_usd": float(r[3] or 0.0) if r else 0.0, "llm_calls": int(r[0] or 0) if r else 0,
            "wall_ms": int(r[4] or 0) if r else 0, "max_usd": float(j[0])}
