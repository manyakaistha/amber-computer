"""Node handlers for job type #2 (``chase_late_submittals``).

Dates and groupings are computed here in Python from an explicit, caller-supplied as-of date; the wall clock is
never read. Every recipient is resolved from ERP records, and every send is a ledgered ``mcp-email`` effect.
"""
from __future__ import annotations

import json
from datetime import date
from typing import Any

from amber_harness.context import NodeContext, NodeRejected
from amber_harness.core import EngineError
from amber_harness.events import canonical, sha256_hex
from amber_harness.nodes import email_effect
from amber_harness.outbound import McpEndpoint, _call, _park_on_outage
from amber_harness.submittals import CLOSED, draft_followups, group_overdue, overdue_cutoff, party_kind


def _digest(messages: list[dict[str, Any]]) -> str:
    return sha256_hex(canonical(messages))


class ReadSubmittalContext:
    """The caller states the as-of date and the overdue threshold as an uploaded artifact (never the wall clock)."""

    node_type = "submittals.context"
    version = "0.1.0"
    side_effecting = False

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        artifact = await ctx.read_artifact(params["logical_name"])
        try:
            raw = json.loads(artifact.data)
            as_of, days = raw["as_of_date"], raw["overdue_days"]
            if not isinstance(as_of, str) or date.fromisoformat(as_of).isoformat() != as_of:
                raise ValueError("as_of_date must be an ISO date")
            cutoff = overdue_cutoff(as_of, days)
        except (ValueError, KeyError, TypeError, UnicodeError) as exc:
            raise EngineError("INVALID_INPUT", f"submittal context needs as_of_date (ISO) and overdue_days: {exc}") from exc
        return {"as_of_date": as_of, "overdue_days": days, "cutoff": cutoff}


class SelectLateSubmittals:
    node_type = "submittals.select"
    version = "0.1.0"
    side_effecting = False

    def __init__(self, endpoints: dict[str, McpEndpoint]) -> None:
        self.endpoints = endpoints

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        window = await ctx.upstream(params["context"])
        directory = (await ctx.upstream(params["directory"]))["result"]["vendors"]
        env = await _call(ctx, self.endpoints, "mcp-erp", "list_submittals",
                          {"status_not_in": sorted(CLOSED), "due_before": window["cutoff"]})
        rows = env["result"]["submittals"]
        groups = group_overdue(rows, as_of=window["as_of_date"], threshold_days=window["overdue_days"])
        if sum(map(len, groups.values())) != len(rows):  # the ERP filter and the deterministic rule must agree
            raise EngineError("INTERNAL", "ERP list_submittals disagrees with the deterministic overdue rule")
        vendors = {v["vendor_id"]: v for v in directory}
        unknown = [p for p in groups if p.startswith("V-") and p not in vendors]
        if unknown:
            raise EngineError("INVALID_INPUT", f"submittal parties {unknown} are not ERP vendors; refusing to invent them")
        return {**window, "late_count": len(rows),
                "groups": [{"party": p, "party_kind": party_kind(p, vendors), "count": len(g),
                            "submittal_ids": [r["submittal_id"] for r in g], "rows": g} for p, g in groups.items()]}


async def _messages(ctx: NodeContext, params: dict[str, Any]) -> list[dict[str, Any]]:
    selected = await ctx.upstream(params["selected"])
    directory = (await ctx.upstream(params["directory"]))["result"]["vendors"]
    parties = (await ctx.upstream(params["parties"]))["result"]["parties"]
    schedule = None  # project-wide chase (R-03): with no package there is no schedule task to gate, so no gating note
    if params.get("package_id"):
        need = (await ctx.upstream(params["need_date"]))["result"]
        schedule = {"package_id": need["package_id"], "task_code": need["task_code"], "need_date": need["need_date"],
                    "spec_section": params.get("spec_section")}
    try:
        return draft_followups({g["party"]: g["rows"] for g in selected["groups"]}, as_of=selected["as_of_date"],
                               threshold_days=selected["overdue_days"], vendors={v["vendor_id"]: v for v in directory},
                               parties={r["role"]: r for r in parties}, schedule=schedule)
    except ValueError as exc:
        raise EngineError("INVALID_INPUT", str(exc)) from exc


class ApproveFollowups:
    """Plan and communication-envelope approval: the human sees the exact messages that will be sent."""

    node_type = "submittals.approval"
    version = "0.1.0"
    side_effecting = False
    approval = True

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        messages = await _messages(ctx, params)
        sendable = [m for m in messages if m["to_addrs"]]
        if not sendable:  # nothing irreversible to approve
            return {"hitl_id": None, "messages_digest": _digest(messages), "message_count": len(messages)}
        manual = [m["party"] for m in messages if not m["to_addrs"]]
        effects = await ctx.gated_effects()  # the exact sends the chase node will dispatch: recipients, subject, body
        res = await ctx.ask_human(
            trigger_type="IRREVERSIBLE_ACTION", severity="HIGH",
            title=f"Approve {len(sendable)} submittal follow-up email(s)",
            question=(f"Send {len(sendable)} follow-up email(s) to {[m['party'] for m in sendable]}? "
                      + (f"No ERP contact exists for {manual}; those follow-ups are drafted for manual routing."
                         if manual else "")),
            options=[{"option_id": "approve", "label": "Approve", "effect": "Send the follow-ups"},
                     {"option_id": "reject", "label": "Reject", "effect": "Send nothing"}],
            proposed_diff={"messages": messages, "effects": effects})
        if res["status"] == "REJECTED":
            raise NodeRejected(f"submittal follow-ups rejected by {res.get('resolved_by')}")
        return {"hitl_id": res["hitl_id"], "messages_digest": _digest(messages), "message_count": len(messages)}


class SendFollowups:
    node_type = "submittals.chase"
    version = "0.1.0"
    side_effecting = True

    def __init__(self, endpoints: dict[str, McpEndpoint]) -> None:
        self.endpoints = endpoints

    async def preview(self, ctx: NodeContext, params: dict[str, Any], pending: dict[str, Any] | None) -> list[dict[str, Any]]:
        return [email_effect(m["to_addrs"], m["subject"], m["body_text"], mode=params.get("mode", "COMMIT"))
                for m in await _messages(ctx, params) if m["to_addrs"]]

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        approval = await ctx.upstream(params["approval"])
        messages = await _messages(ctx, params)
        if _digest(messages) != approval["messages_digest"]:
            raise EngineError("CONFLICT", "follow-ups differ from the approved messages; refusing to send")
        sent, manual = [], []
        for m in messages:
            if not m["to_addrs"]:
                manual.append({k: m[k] for k in ("party", "subject", "body_text", "submittal_ids")}
                              | {"reason": "NO_ERP_CONTACT"})
                continue
            e = email_effect(m["to_addrs"], m["subject"], m["body_text"], mode=params.get("mode", "COMMIT"))
            async with _park_on_outage(ctx, self.endpoints["mcp-email"]):
                r = await ctx.side_effect(e["connector"], e["action"], e["args"], mode=e["mode"])
            sent.append({"party": m["party"], "message_id": r["external_ref"], "status": r.get("status"),
                         "to_addrs": m["to_addrs"], "submittal_ids": m["submittal_ids"], "citations": m["citations"]})
        return {"approval_hitl_id": approval["hitl_id"], "sent": sent, "manual_routing": manual}


class StatusReport:
    node_type = "submittals.report"
    version = "0.1.0"
    side_effecting = False

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        selected = await ctx.upstream(params["selected"])
        chase = await ctx.upstream(params["chase"])
        return {"as_of_date": selected["as_of_date"], "overdue_days": selected["overdue_days"],
                "cutoff": selected["cutoff"], "late_count": selected["late_count"],
                "parties": [g["party"] for g in selected["groups"]],
                "emails": len(chase["sent"]), "needs_manual_routing": [m["party"] for m in chase["manual_routing"]],
                "submittal_ids": sorted(i for g in selected["groups"] for i in g["submittal_ids"])}


def submittal_handlers(endpoints: dict[str, McpEndpoint]) -> dict[str, Any]:
    return {h.node_type: h for h in (ReadSubmittalContext(), SelectLateSubmittals(endpoints), ApproveFollowups(),
                                     SendFollowups(endpoints), StatusReport())}
