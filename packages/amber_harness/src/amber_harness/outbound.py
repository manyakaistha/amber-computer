"""Minimal outbound MCP wiring (Wave 2 gate, Issue #4). NOT the Wave 3 client pool.

What it gives the engine:

* ``McpEndpoint``: one Streamable HTTP MCP server. ``pin()`` lists its tools once and refuses to talk to it
  unless every advertised ``inputSchema``/``outputSchema`` equals the frozen contract (contract pinning,
  E-40). ``call()`` validates every response envelope with ``validate_boundary``.
* ``McpLedgeredConnector``: a ``LedgeredConnector`` over ``mcp-email`` so the idempotency ledger sends
  through the real connector (``act`` = ``send_email``, ``lookup`` = ``lookup_send``).
* Node handlers:
  - ``mcp.call``: call one specialist/connector tool with arguments bound from artifacts, upstream node
    outputs and GoalSpec constraints (every binding is a recorded read, so invalidation stays
    graph-derived). The result is also stored as a content-addressed blob, so later tools take it as a
    ``sha256:`` ref (``result_ref``) through the shared ``BlobStore``.
  - ``email.rfq``: a ledgered RFQ whose recipient comes ONLY from the ERP vendor directory (an upstream
    ``list_vendors`` result). A vendor id that is not an ERP row fails the node. It never invents an address.
  - ``decide.recommend``: the deterministic award rule (blueprint 4.x "ranking"): the cheapest leveled bid
    that is not excluded, has no CRITICAL_NON_COMPLIANCE, has P80 <= need date and is <= the budget cap.

Deliberately missing (Wave 3): connection reuse, circuit breaker, health probing, retries with backoff
beyond the engine's node retry, and auth.
"""
from __future__ import annotations

import fnmatch
import json
from dataclasses import dataclass, field
from typing import Any

from amber_connectors_sdk.protocols import ConnectorUnavailable
from amber_connectors_sdk.tools import contract_input_schema, contract_output_schema
from amber_schemas.validate import registry, validate_boundary

from amber_harness.context import NodeContext
from amber_harness.core import EngineError
from amber_harness.events import canonical, sha256_hex


class ContractMismatch(RuntimeError):
    """A server advertises a tool schema that differs from the frozen contract."""


@dataclass
class McpEndpoint:
    server: str  # registry name, e.g. "mcp-doc-parser"
    url: str
    timeout_s: float = 120.0
    pinned: bool = field(default=False, init=False)

    async def pin(self) -> dict[str, str]:
        """Compare every advertised tool schema with the contract. Returns {tool: sha256(in+out)}."""
        from mcp import Client
        want = set(registry()[self.server])
        try:
            async with Client(self.url) as c:
                tools = {t.name: t for t in (await c.list_tools()).tools}
        except Exception as e:  # connection refused, protocol error
            raise ConnectorUnavailable(f"{self.server} unreachable at {self.url}: {e}") from e
        if set(tools) != want:
            raise ContractMismatch(f"{self.server} advertises {sorted(tools)}, contract has {sorted(want)}")
        hashes = {}
        for name, t in tools.items():
            if t.input_schema != contract_input_schema(self.server, name):
                raise ContractMismatch(f"{self.server}.{name} inputSchema differs from the contract")
            if t.output_schema != contract_output_schema(self.server, name):
                raise ContractMismatch(f"{self.server}.{name} outputSchema differs from the contract")
            hashes[name] = sha256_hex(canonical({"in": t.input_schema, "out": t.output_schema}))
        self.pinned = True
        return hashes

    async def call(self, tool: str, args: dict[str, Any]) -> dict[str, Any]:
        """Call ``tool``; return the validated envelope (OK, PARTIAL, NEEDS_HUMAN or ERROR)."""
        from mcp import Client
        if not self.pinned:
            await self.pin()
        try:
            async with Client(self.url) as c:
                r = await c.call_tool(tool, args, read_timeout_seconds=self.timeout_s)
        except Exception as e:
            raise ConnectorUnavailable(f"{self.server}.{tool} call failed: {e}") from e
        env = r.structured_content
        if env is None:
            raise EngineError("UPSTREAM_ERROR", f"{self.server}.{tool} returned no structuredContent")
        validate_boundary(self.server, tool, env)
        return env


def _ok(server: str, tool: str, env: dict[str, Any]) -> dict[str, Any]:
    if env.get("status") == "ERROR":
        err = env.get("error") or {}
        if err.get("retryable"):
            raise ConnectorUnavailable(f"{server}.{tool}: {err.get('code')} {err.get('message')}")
        raise EngineError("UPSTREAM_ERROR", f"{server}.{tool}: {err.get('code')} {err.get('message')}")
    return env["result"]


class McpLedgeredConnector:
    """``LedgeredConnector`` over ``mcp-email``: the provider dedupes on ``idempotency_key``."""

    def __init__(self, endpoint: McpEndpoint, name: str = "email") -> None:
        self.endpoint, self.name = endpoint, name

    async def act(self, action: str, args: dict[str, Any], *, idempotency_key: str, mode: str) -> dict[str, Any]:
        if action not in ("send_email", "send_rfq", "send_clarification", "send_reminder"):
            raise EngineError("INTERNAL", f"mcp-email cannot perform {action!r}")
        env = await self.endpoint.call("send_email", {**args, "idempotency_key": idempotency_key, "mode": mode})
        res = _ok(self.endpoint.server, "send_email", env)
        return {**res, "external_ref": res["message_id"]}

    async def lookup(self, action: str, *, idempotency_key: str) -> dict[str, Any] | None:
        env = await self.endpoint.call("lookup_send", {"idempotency_key": idempotency_key})
        res = _ok(self.endpoint.server, "lookup_send", env)
        if not res.get("found"):
            return None
        return {**res, "external_ref": res["message_id"]}


# ---------------------------------------------------------------------------- node handlers
async def _parents_matching(ctx: NodeContext, pattern: str) -> list[str]:
    parents = await ctx.engine.store.read(
        lambda c: [r[0] for r in c.execute("SELECT from_node FROM dag_edges WHERE job_id=? AND to_node=? ORDER BY 1",
                                           (ctx.job_id, ctx.node_id))])
    return [p for p in parents if fnmatch.fnmatchcase(p, pattern)]


def _dig(obj: Any, path: str | None) -> Any:
    for part in (path or "").split(".") if path else []:
        obj = obj[int(part)] if isinstance(obj, list) else obj[part]
    return obj


async def bind(ctx: NodeContext, spec: Any) -> Any:
    """Resolve argument bindings. Every lookup goes through ``ctx`` so it is a recorded read.

    ``{"$artifact": name}`` -> artifact_id; ``{"$ref": node}`` -> that node's ``result_ref``;
    ``{"$refs": "parse:*"}`` -> sorted list of matching parents' ``result_ref``;
    ``{"$out": node, "path": "a.b"}`` -> a value from an upstream output; ``{"$constraint": key}``.
    """
    if isinstance(spec, dict):
        if "$artifact" in spec:
            return (await ctx.read_artifact(spec["$artifact"])).artifact_id
        if "$ref" in spec:
            return (await ctx.upstream(spec["$ref"]))["result_ref"]
        if "$refs" in spec:
            return [(await ctx.upstream(p))["result_ref"] for p in await _parents_matching(ctx, spec["$refs"])]
        if "$out" in spec:
            return _dig(await ctx.upstream(spec["$out"]), spec.get("path"))
        if "$constraint" in spec:
            return _dig(await ctx.constraint(spec["$constraint"]), spec.get("path"))
        return {k: await bind(ctx, v) for k, v in spec.items()}
    if isinstance(spec, list):
        return [await bind(ctx, v) for v in spec]
    return spec


class McpCall:
    node_type = "mcp.call"
    version = "0.1.0"
    side_effecting = False

    def __init__(self, endpoints: dict[str, McpEndpoint]) -> None:
        self.endpoints = endpoints

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        server, tool = params["server"], params["tool"]
        ep = self.endpoints.get(server)
        if ep is None:
            raise EngineError("UPSTREAM_ERROR", f"no endpoint configured for {server}")
        args = await bind(ctx, params.get("args", {}))
        env = await ep.call(tool, args)
        result = _ok(server, tool, env)
        data = canonical(result).encode()
        ref = "sha256:" + sha256_hex(data)
        ctx.engine.store.blobs.put(ref, data)
        return {"server": server, "tool": tool, "status": env["status"], "result": result, "result_ref": ref,
                "citations": env.get("citations", [])}


class VendorRfqEmail:
    """Ledgered RFQ addressed from the ERP vendor directory only (never-invent-vendors, E-31)."""

    node_type = "email.rfq"
    version = "0.1.0"
    side_effecting = True

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        directory = (await ctx.upstream(params["directory"]))["result"]["vendors"]
        vid = params["vendor_id"]
        row = next((v for v in directory if v["vendor_id"] == vid), None)
        if row is None or not row.get("prequalified") or row.get("status") != "ACTIVE":
            raise EngineError("INVALID_INPUT", f"vendor {vid!r} is not an ACTIVE prequalified ERP vendor; RFQ refused")
        to = [row["rfq_email"]]
        args = {"to_addrs": to, "subject": params["subject"], "body_text": params.get("body_text", "")}
        r = await ctx.side_effect("email", "send_email", args, mode=params.get("mode", "COMMIT"))
        return {"message_id": r["external_ref"], "to_addrs": to, "vendor_id": vid, "erp_ref": row["db_ref"]}


class Recommend:
    """Deterministic award rule over specialist outputs; the LLM never ranks."""

    node_type = "decide.recommend"
    version = "0.1.0"
    side_effecting = False

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        level = (await ctx.upstream(params["level"]))["result"]
        comp = {o["result"]["vendor_id"]: o["result"] for p in await _parents_matching(ctx, params["compliance"])
                for o in [await ctx.upstream(p)]}
        sched = {o["result"]["vendor_id"]: o["result"] for p in await _parents_matching(ctx, params["schedule"])
                 for o in [await ctx.upstream(p)]}
        need = await ctx.constraint("need_date")
        cap = await ctx.constraint("budget_cap_usd")
        excluded = {e["vendor_id"]: e["reason"] for e in level["excluded"]}
        rows = sorted(level["bid_tab"], key=lambda r: (r["leveled_total"], r["vendor_id"]))
        verdicts = []
        for r in rows:
            v, why = r["vendor_id"], []
            if v in excluded:
                why.append(f"excluded:{excluded[v]}")
            crit = [f["req_id"] for f in comp.get(v, {}).get("findings", []) if f["verdict"] == "CRITICAL_NON_COMPLIANCE"]
            if v not in comp:
                why.append("no_compliance_result")
            if crit:
                why.append("critical:" + ",".join(sorted(crit)))
            s = sched.get(v)
            if s is None:
                why.append("no_schedule_result")
            elif s["dates"]["P80"] > need:
                why.append(f"p80_late:{s['dates']['P80']}>{need}")
            if cap is not None and r["leveled_total"] > cap:
                why.append(f"over_cap:{r['leveled_total']}>{cap}")
            verdicts.append({"vendor_id": v, "rev": r["rev"], "leveled_total": r["leveled_total"],
                             "eligible": not why, "reasons": why})
        best = next((x for x in verdicts if x["eligible"]), None)
        cheapest = rows[0]["vendor_id"] if rows else None
        return {"recommended_vendor": best["vendor_id"] if best else None,
                "recommended_rev": best["rev"] if best else None,
                "recommended_total_usd": best["leveled_total"] if best else None,
                "cheapest_leveled_vendor": cheapest,
                "premium_vs_cheapest_usd": (best["leveled_total"] - rows[0]["leveled_total"]) if best else None,
                "pct_of_budget_cap": round(best["leveled_total"] / cap, 4) if best and cap else None,
                "verdicts": verdicts}


def outbound_handlers(endpoints: dict[str, McpEndpoint]) -> dict[str, Any]:
    return {h.node_type: h for h in (McpCall(endpoints), VendorRfqEmail(), Recommend())}


def endpoints_from_config(servers_yaml: dict[str, Any], *, only_enabled: bool = True) -> dict[str, McpEndpoint]:
    return {s["server"]: McpEndpoint(s["server"], s["url"]) for s in servers_yaml.get("servers", [])
            if s.get("enabled") or not only_enabled}


def dumps(obj: Any) -> str:
    return json.dumps(obj, sort_keys=True)
