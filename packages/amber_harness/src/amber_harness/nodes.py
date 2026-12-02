"""Built-in, domain-free node handlers. Domain nodes (extract, level, compliance, ...) register
alongside these in later waves; every handler output is a pure function of its recorded inputs."""
from __future__ import annotations

from typing import Any

from amber_harness.context import NodeContext, NodeRejected
from amber_harness.events import canonical, sha256_hex
from amber_harness.receipts import effect_record


def email_effect(to_addrs: list[str], subject: str, body_text: str, *, mode: str = "COMMIT", connector: str = "email",
                 action: str = "send_email", extra_args: dict[str, Any] | None = None,
                 **display: Any) -> dict[str, Any]:
    """The canonical rendered email effect: what the approver sees is exactly what the ledger hashes and dispatches."""
    args = {"to_addrs": to_addrs, "subject": subject, "body_text": body_text, **(extra_args or {})}
    return effect_record(connector, action, args, mode, to_addrs=to_addrs, subject=subject, body=body_text, **display)


class _Base:
    version = "0.1.0"
    side_effecting = False
    node_type = ""


class Derive(_Base):
    """Deterministic combinator: output = digest of all parent outputs (+ params, + declared reads)."""

    node_type = "derive"

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        ins = await ctx.inputs()
        extra: dict[str, Any] = {}
        for key in params.get("constraints", []):
            extra[f"constraint:{key}"] = await ctx.constraint(key)
        for name in params.get("artifacts", []):
            extra[f"artifact:{name}"] = (await ctx.read_artifact(name)).artifact_id
        return {"node": ctx.node_id, "digest": sha256_hex(canonical({"in": ins, "extra": extra, "p": params}))}


class ArtifactRead(_Base):
    """Read one source artifact by logical name (stand-in for doc parsing until mcp-doc-parser)."""

    node_type = "artifact.read"

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        await ctx.inputs()
        a = await ctx.read_artifact(params["logical_name"])
        return {"logical_name": a.logical_name, "artifact_id": a.artifact_id, "revision": a.revision,
                "byte_size": len(a.data)}


class ArtifactCollect(_Base):
    """Read every listed artifact that exists (missing ones are skipped, not guessed)."""

    node_type = "artifact.collect"

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        from amber_harness.core import EngineError
        await ctx.inputs()
        got: dict[str, str] = {}
        for name in params["logical_names"]:
            try:
                got[name] = (await ctx.read_artifact(name)).artifact_id
            except EngineError as e:
                if e.code != "NOT_FOUND":
                    raise
        return {"collected": got, "missing": sorted(set(params["logical_names"]) - set(got))}


class HitlApproval(_Base):
    node_type = "hitl.approval"
    approval = True

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        ins = await ctx.inputs()
        effects = await ctx.gated_effects()
        res = await ctx.ask_human(
            trigger_type=params.get("trigger_type", "IRREVERSIBLE_ACTION"), severity=params.get("severity", "HIGH"),
            title=params.get("title", f"Approve {ctx.node_id}"),
            question=params.get("question", f"Approve the step {ctx.node_id}?"),
            options=params.get("options", [{"option_id": "approve", "label": "Approve", "effect": "continue"},
                                           {"option_id": "reject", "label": "Reject", "effect": "stop"}]),
            citation_ids=params.get("citation_ids"),
            proposed_diff={"inputs": sha256_hex(canonical(ins)), "effects": effects})
        if res["status"] == "REJECTED":
            raise NodeRejected(f"{ctx.node_id} rejected by {res.get('resolved_by')}")
        return {"decision": res["decision"], "option_id": res.get("option_id"), "hitl_id": res["hitl_id"]}


class EmailSend(_Base):
    """Ledgered email (RFQ, reminder, clarification). Output is the stable Message-ID only."""

    node_type = "email.send"
    side_effecting = True

    @staticmethod
    def _effect(params: dict[str, Any]) -> dict[str, Any]:
        extra = {k: params[k] for k in ("thread_id", "in_reply_to") if params.get(k)}
        return email_effect(params["to_addrs"], params["subject"], params.get("body_text", ""),
                            mode=params.get("mode", "COMMIT"), connector=params.get("connector", "email"),
                            action=params.get("action", "send_email"), extra_args=extra)

    async def preview(self, ctx: NodeContext, params: dict[str, Any], pending: dict[str, Any] | None) -> list[dict[str, Any]]:
        return [self._effect(params)]

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        await ctx.inputs()
        e = self._effect(params)
        r = await ctx.side_effect(e["connector"], e["action"], e["args"], mode=e["mode"],
                                  compensation={"connector": "email", "action": "send_email",
                                                "args": {"to_addrs": params["to_addrs"],
                                                         "subject": f"RETRACTION: {params['subject']}",
                                                         "body_text": "Please disregard the previous message."}})
        return {"message_id": r["external_ref"], "to_addrs": params["to_addrs"]}


class WaitEvent(_Base):
    """Durable wait for an external event; ``reply_to`` = an upstream email node whose Message-ID the
    awaited message must answer (In-Reply-To). QUORUM via ``quorum`` + ``distinct``."""

    node_type = "wait.event"

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]:
        ins = await ctx.inputs()
        where = dict(params.get("where", {}))
        if params.get("reply_to"):
            where["in_reply_to"] = ins[params["reply_to"]]["message_id"]
        kind = "QUORUM" if params.get("quorum") else "EVENT"
        res = await ctx.wait_for(where=where, kind=kind, quorum=params.get("quorum"), distinct=params.get("distinct"),
                                 timeout_at=params.get("timeout_at"))
        return {"status": res["status"], "matched": sorted(canonical(e) for e in res["events"])}


BUILTIN_HANDLERS = {h.node_type: h for h in (Derive(), ArtifactRead(), ArtifactCollect(), HitlApproval(), EmailSend(), WaitEvent())}
