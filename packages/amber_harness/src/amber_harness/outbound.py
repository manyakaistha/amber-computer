"""Pinned outbound Streamable HTTP MCP calls and the deterministic procurement handlers."""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any

from amber_connectors_sdk.protocols import ConnectorUnavailable
from amber_connectors_sdk.tools import contract_input_schema, contract_output_schema
from amber_schemas.validate import registry, validate_boundary
from mcp import Client

from amber_harness.context import NodeContext, NodeRejected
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
        self.pinned = False
        want = set(registry()[self.server])
        try:
            async with Client(self.url, read_timeout_seconds=10) as c:
                advertised = await c.list_tools()
                tools = {t.name: t for t in advertised.tools}
        except Exception as e:  # connection refused, protocol error
            raise ConnectorUnavailable(f"{self.server} unreachable at {self.url}: {e}") from e
        if advertised.next_cursor or len(tools) != len(advertised.tools) or set(tools) != want:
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
        if tool not in registry()[self.server]:
            raise EngineError("INVALID_INPUT", f"{self.server}.{tool} is not in the contract")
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
        raise EngineError(err["code"], f"{server}.{tool}: {err['message']}")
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


class McpErpConnector:
    """Reconcile ERP drafts against the ERP system of record."""

    name = "erp"

    def __init__(self, endpoint: McpEndpoint) -> None:
        self.endpoint = endpoint

    async def act(self, action: str, args: dict[str, Any], *, idempotency_key: str, mode: str) -> dict[str, Any]:
        if mode != "DRAFT" or action not in {"create_po_draft", "void_po"}:
            raise EngineError("INVALID_INPUT", f"unsupported ERP operation {action}/{mode}")
        env = await self.endpoint.call(action, {**args, "idempotency_key": idempotency_key})
        result = _ok(self.endpoint.server, action, env)
        return {**result, "external_ref": result["po_number"]}

    async def lookup(self, action: str, *, idempotency_key: str) -> dict[str, Any] | None:
        env = await self.endpoint.call("lookup_effect", {"action": action, "idempotency_key": idempotency_key})
        result = _ok(self.endpoint.server, "lookup_effect", env)
        if not result["found"]:
            return None
        effect = {"external_ref": result["external_ref"], "po_number": result["external_ref"], "status": result["status"]}
        if action == "create_po_draft":
            effect["created"] = False
        return effect


class McpScheduleConnector:
    """Reconcile DRAFT schedule proposals against the schedule system of record."""

    name = "schedule"

    def __init__(self, endpoint: McpEndpoint) -> None:
        self.endpoint = endpoint

    async def act(self, action: str, args: dict[str, Any], *, idempotency_key: str, mode: str) -> dict[str, Any]:
        if action not in {"apply_forecast", "propose_update"} or mode != "DRAFT":
            raise EngineError("INVALID_INPUT", f"unsupported schedule operation {action}/{mode}")
        env = await self.endpoint.call("propose_update", {**args, "idempotency_key": idempotency_key})
        result = _ok(self.endpoint.server, "propose_update", env)
        return {**result, "external_ref": result["proposal_id"]}

    async def lookup(self, action: str, *, idempotency_key: str) -> dict[str, Any] | None:
        if action not in {"apply_forecast", "propose_update"}:
            raise EngineError("INVALID_INPUT", f"unsupported schedule operation {action}")
        env = await self.endpoint.call("lookup_proposal", {"idempotency_key": idempotency_key})
        result = _ok(self.endpoint.server, "lookup_proposal", env)
        if not result["found"]:
            return None
        return {"external_ref": result["external_ref"], "proposal_id": result["external_ref"], "status": "DRAFT"}


async def _pinned(ctx: NodeContext, endpoints: dict[str, McpEndpoint], server: str) -> McpEndpoint:
    endpoint = endpoints.get(server)
    if endpoint is None:
        raise EngineError("INVALID_INPUT", f"no endpoint configured for {server}")
    if not endpoint.pinned:
        try:
            await endpoint.pin()
        except ContractMismatch as e:
            resolution = await ctx.ask_human(
                trigger_type="MISSING_DATA", severity="HIGH", title=f"Specialist unavailable: {server}",
                question="The advertised MCP schema differs from the contract. Correct the endpoint, then approve a retry.",
                options=[{"option_id": "approve", "label": "Retry", "effect": "Pin the endpoint again"},
                         {"option_id": "reject", "label": "Stop", "effect": "Fail this step"}],
                key=f"contract:{server}")
            if resolution["status"] == "REJECTED":
                raise NodeRejected(f"Stopped after contract mismatch for {server}") from e
            raise EngineError("SCHEMA_VALIDATION_FAILED", str(e)) from e
    return endpoint


async def _call(ctx: NodeContext, endpoints: dict[str, McpEndpoint], server: str, tool: str,
                args: dict[str, Any]) -> dict[str, Any]:
    endpoint = await _pinned(ctx, endpoints, server)
    env = await endpoint.call(tool, args)
    _ok(server, tool, env)
    return env


def _put(ctx: NodeContext, obj: Any) -> str:
    data = canonical(obj).encode()
    ref = "sha256:" + sha256_hex(data)
    ctx.engine.store.blobs.put(ref, data)
    return ref


def _dig(obj: Any, path: str | None) -> Any:
    for part in (path or "").split(".") if path else []:
        obj = obj[int(part)] if isinstance(obj, list) else obj[part]
    return obj


async def bind(ctx: NodeContext, spec: Any) -> Any:
    """Resolve argument bindings. Every lookup goes through ``ctx`` so it is a recorded read.

    ``{"$artifact": name}`` -> artifact_id; ``{"$ref": node}`` -> that node's ``result_ref``;
    ``"$refs"`` gathers the direct parents' quote references;
    ``{"$out": node, "path": "a.b"}`` -> a value from an upstream output; ``{"$constraint": key}``.
    """
    if isinstance(spec, dict):
        if "$artifact" in spec:
            return (await ctx.read_artifact(spec["$artifact"])).artifact_id
        if "$ref" in spec:
            return (await ctx.upstream(spec["$ref"]))["result_ref"]
        if "$refs" in spec:
            return [o["result_ref"] for p, o in (await ctx.inputs()).items() if p.startswith(spec["$refs"])]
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
        if (server, tool) in {
            ("mcp-email", "send_email"),
            ("mcp-schedule", "propose_update"),
            *(("mcp-notify", action) for action in ("post_summary", "post_ticket", "update_ticket")),
            *(("mcp-erp", action) for action in ("create_rfq", "record_quote", "create_po_draft", "void_po", "update_submittal")),
        }:
            raise EngineError("INVALID_INPUT", f"{server}.{tool} requires a ledgered node")
        env = await _call(ctx, self.endpoints, server, tool, await bind(ctx, params.get("args", {})))
        result = env["result"]
        return {"server": server, "tool": tool, "status": env["status"], "result": result, "result_ref": _put(ctx, result),
                "citations": env["citations"]}


class ReadProcurementContext:
    node_type = "procurement.context"
    version = "0.1.0"
    side_effecting = False

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        artifact = await ctx.read_artifact(params["logical_name"])
        try:
            result = json.loads(artifact.data)
        except (ValueError, UnicodeError) as exc:
            raise EngineError("INVALID_INPUT", "procurement context must be JSON") from exc
        keys = ("award_date", "erp_item_id", "budget_code")
        if not isinstance(result, dict) or not all(isinstance(result.get(k), str) and result[k] for k in keys):
            raise EngineError("INVALID_INPUT", "procurement context requires award_date, erp_item_id, and budget_code")
        items = result.get("scope_items")
        if not isinstance(items, list) or not items or not all(isinstance(item, str) and item for item in items):
            raise EngineError("INVALID_INPUT", "procurement context requires a nonempty list of scope_items")
        return {**{k: result[k] for k in keys}, "scope_items": items}


_CARRIES_PRIOR_TERMS = re.compile(
    r"\ball other terms of Rev(?:ision)?\.?\s*[A-Z]\s+(?:remain|are) unchanged\b", re.I)


class EvaluateQuote:
    """Read the submitted EML and its attachments, then call the specialists."""

    node_type = "procurement.quote"
    version = "0.1.0"
    side_effecting = False

    def __init__(self, endpoints: dict[str, McpEndpoint]) -> None:
        self.endpoints = endpoints

    async def _parse_email(self, ctx: NodeContext, artifact_id: str) -> tuple[dict[str, Any], list[dict[str, Any]]]:
        args = {"artifact_id": artifact_id}
        mail = (await _call(ctx, self.endpoints, "mcp-doc-parser", "parse_email", args))["result"]
        docs = []
        for a in mail["attachments"]:
            name = a["filename"].lower()
            if name.endswith((".pdf", ".xlsx")):
                tool = "parse_xlsx" if name.endswith(".xlsx") else "parse_document"
                env = await _call(ctx, self.endpoints, "mcp-doc-parser", tool, {"artifact_id": a["artifact_id"]})
                docs.append(env["result"])
        return mail, docs

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        vendor = params["vendor_id"]
        artifact = await ctx.read_artifact(f"quote:{vendor}")
        mail, docs = await self._parse_email(ctx, artifact.artifact_id)
        if artifact.meta.get("disposition") == "NO_BID" and not mail["attachments"]:
            ref = _put(ctx, {"vendor_id": vendor, "disposition": "NO_BID"})
            return {"vendor_id": vendor, "result_ref": ref, "message_id": mail["message_id"]}
        if not docs:
            raise EngineError("INVALID_INPUT", f"{vendor} quote has no PDF or XLSX attachment")
        evidence = [*mail["body_blocks"], *(block for doc in docs for block in doc["blocks"])]
        if any(_CARRIES_PRIOR_TERMS.search(block["text"]) for block in evidence):
            if previous := await ctx.predecessor_id(artifact):
                _, older_docs = await self._parse_email(ctx, previous)
                docs.extend(older_docs)
        inputs = await bind(ctx, params["input"])
        q = await _call(ctx, self.endpoints, "mcp-bid-leveler", "extract_quote", {
            "vendor_id": vendor, "rev": artifact.revision, "package_id": inputs["package_id"],
            "parsed_doc_refs": [_put(ctx, d) for d in (mail, *docs)], "scope_items": inputs["scope_items"],
        })
        ref = _put(ctx, q)
        compliance = await _call(ctx, self.endpoints, "mcp-spec-compliance", "check_compliance", {
            "spec_ref": inputs["spec_ref"], "quote_ref": ref,
        })
        schedule = await _call(ctx, self.endpoints, "mcp-schedule-risk", "forecast_delivery", {
            "vendor_id": vendor, "lead_time": q["result"]["lead_time"], "award_date": inputs["award_date"],
            "need_date": inputs["need_date"],
        })
        return {"vendor_id": vendor, "result_ref": ref, "message_id": mail["message_id"],
                "compliance": compliance["result"], "schedule": schedule["result"]}


class VendorRfqEmail:
    """Ledgered RFQ addressed from the ERP vendor directory only (never-invent-vendors, E-31)."""

    node_type = "email.rfq"
    version = "0.1.0"
    side_effecting = True

    def __init__(self, endpoints: dict[str, McpEndpoint]) -> None:
        self.endpoints = endpoints

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        directory = (await ctx.upstream(params["directory"]))["result"]["vendors"]
        vid = params["vendor_id"]
        row = next((v for v in directory if v["vendor_id"] == vid), None)
        if row is None or not row.get("prequalified") or row.get("status") != "ACTIVE":
            raise EngineError("INVALID_INPUT", f"vendor {vid!r} is not an ACTIVE prequalified ERP vendor; RFQ refused")
        to = [row["rfq_email"]]
        args = {"to_addrs": to, "subject": params["subject"], "body_text": params.get("body_text", "")}
        await _pinned(ctx, self.endpoints, "mcp-email")
        r = await ctx.side_effect("email", "send_email", args, mode=params.get("mode", "COMMIT"))
        return {"message_id": r["external_ref"], "to_addrs": to, "vendor_id": vid, "erp_ref": row["db_ref"]}


class Recommend:
    """Deterministic award rule over specialist outputs; the LLM never ranks."""

    node_type = "decide.recommend"
    version = "0.1.0"
    side_effecting = False

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        level = (await ctx.upstream(params["level"]))["result"]
        quotes = {o["vendor_id"]: o for p, o in (await ctx.inputs()).items() if p.startswith(params["quote_prefix"])}
        need = await bind(ctx, params["need_date"])
        cap = await ctx.constraint("budget_cap_usd")
        excluded = {e["vendor_id"]: e["reason"] for e in level["excluded"]}
        rows = sorted(level["bid_tab"], key=lambda r: (r["leveled_total"], r["vendor_id"]))
        verdicts = []
        for r in rows:
            v, why = r["vendor_id"], []
            if v in excluded:
                why.append(f"excluded:{excluded[v]}")
            evaluation = quotes.get(v, {})
            compliance = evaluation.get("compliance")
            if compliance is None:
                why.append("no_compliance_result")
            else:
                why.extend(f"{f['verdict'].lower()}:{f['req_id']}" for f in compliance["findings"]
                           if f["verdict"] in {"CRITICAL_NON_COMPLIANCE", "UNVERIFIABLE"})
            s = evaluation.get("schedule")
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



class ApproveAward:
    node_type = "procurement.award_approval"
    version = "0.1.0"
    side_effecting = False

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        rec = await ctx.upstream(params["recommendation"])
        vendor = rec["recommended_vendor"]
        if vendor is None:
            raise EngineError("INVALID_INPUT", "no eligible vendor to approve")
        result = await ctx.ask_human(
            trigger_type="IRREVERSIBLE_ACTION", severity="HIGH",
            title=f"Approve {vendor} Rev {rec['recommended_rev']}",
            question=f"Create a purchase order draft for {vendor} at USD {rec['recommended_total_usd']:,}?",
            options=[{"option_id": "approve", "label": "Approve", "effect": "Create the draft"},
                     {"option_id": "reject", "label": "Reject", "effect": "Stop the award"}],
            proposed_diff=rec)
        if result["status"] != "APPROVED":
            raise NodeRejected("Award was not approved")
        return {"hitl_id": result["hitl_id"], **rec}


class DraftPurchaseOrder:
    node_type = "procurement.po_draft"
    version = "0.1.0"
    side_effecting = True

    def __init__(self, endpoints: dict[str, McpEndpoint]) -> None:
        self.endpoints = endpoints

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        approval = await ctx.upstream(params["approval"])
        project = await ctx.upstream(params["context"])
        await _pinned(ctx, self.endpoints, "mcp-erp")
        return await ctx.side_effect("erp", "create_po_draft", {
            "vendor_id": approval["recommended_vendor"], "erp_item_id": project["erp_item_id"],
            "budget_code": project["budget_code"], "amount_usd": approval["recommended_total_usd"],
            "terms": {}, "hitl_approval_id": approval["hitl_id"],
        }, mode="DRAFT")


PROCUREMENT_SERVERS = {"mcp-doc-parser", "mcp-bid-leveler", "mcp-spec-compliance", "mcp-schedule-risk",
                       "mcp-email", "mcp-erp", "mcp-schedule"}


def outbound_handlers(endpoints: dict[str, McpEndpoint]) -> dict[str, Any]:
    handlers = (McpCall(endpoints), ReadProcurementContext(), EvaluateQuote(endpoints), VendorRfqEmail(endpoints),
                Recommend(), ApproveAward(), DraftPurchaseOrder(endpoints))
    return {h.node_type: h for h in handlers}


def endpoints_from_config(servers: list[dict[str, Any]]) -> dict[str, McpEndpoint]:
    return {server["server"]: McpEndpoint(server["server"], server["url"]) for server in servers if server.get("enabled")}
