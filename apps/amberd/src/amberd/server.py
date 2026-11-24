"""Inbound ``amber-computer`` MCP server (blueprint 5.1): the 9 job-handle tools Amber calls.

Every tool is ``async``, backed by the single-owner engine store, and returns an ``AmberEnvelope``
validated against both contract files (via ``amber_connectors_sdk.tools.register_tool``). Long work is
never held inside a request: tools return immediately with a job handle (E-45).

Wave-1 honesty notes (each is a typed ERROR envelope or an ``unresolved_fields`` entry, never a fake):
* there is no LLM goal parser yet: a job type without a template is created in PLANNING with
  ``unresolved_fields=["job_type"]``;
* ``steer_job`` needs the Sonnet steering parser (Wave 3) -> ``UPSTREAM_ERROR``, nothing changed;
* ``get_verified_report`` has no report builders yet (Wave 3) -> ``NOT_FOUND``;
"""
from __future__ import annotations

import base64
import json
from typing import Any

import yaml
from amber_connectors_sdk.blobs import BlobIntegrityError
from amber_connectors_sdk.protocols import ConnectorUnavailable
from amber_connectors_sdk.tools import ToolFailure, ToolOutcome, register_tool
from amber_harness.engine import Engine
from amber_harness.events import canonical, sha256_hex
from amber_harness.ids import hitl_id_for
from amber_harness.mcp_pool import ContractMismatch, McpEndpoint
from amber_harness.templates import Template, TemplateError, compile_template
from amber_schemas.validate import contract_hash, registry
from mcp.server import MCPServer
from mcp_types import ToolAnnotations

SERVER = "amber-computer"
VERSION = "0.1.0"
INSTRUCTIONS = ("Amber Computer runs long-horizon procurement jobs durably. Call create_procurement_job (idempotent on "
                "client_request_id), then get_job_state; answer tickets with resolve_hitl_approval using the ticket's "
                "decision_nonce; push vendor mail/uploads with submit_external_event (deduped by dedupe_key). Every "
                "response is an AmberEnvelope with citations, confidence, hitl and cost telemetry.")
RO = ToolAnnotations(readOnlyHint=True, idempotentHint=True, destructiveHint=False, openWorldHint=False)
IDEMPOTENT = ToolAnnotations(readOnlyHint=False, idempotentHint=True, destructiveHint=False, openWorldHint=False)
DESTRUCTIVE = ToolAnnotations(readOnlyHint=False, idempotentHint=False, destructiveHint=True, openWorldHint=False)


def _hitl_trigger(open_hitl: list[dict[str, Any]]) -> dict[str, Any] | None:
    if not open_hitl:
        return None
    return {"required": True, "hitl_id": open_hitl[0]["hitl_id"], "blocking": True,
            "reasons": [{"trigger_type": t["trigger_type"], "severity": t["severity"], "message": t["title"][:400],
                         "citation_ids": t.get("citation_ids", [])} for t in open_hitl]}


def build_server(engine: Engine, *, templates: dict[str, Template], servers_cfg: list[dict[str, Any]],
                 endpoints: dict[str, McpEndpoint] | None = None) -> MCPServer:
    s = MCPServer(name=SERVER, version=VERSION, instructions=INSTRUCTIONS)

    async def goal_spec_of(job_id: str) -> dict[str, Any]:
        return await engine.store.read(lambda c: json.loads(c.execute(
            "SELECT goal_spec FROM jobs WHERE job_id=?", (job_id,)).fetchone()[0]))

    async def require_job(job_id: str) -> None:
        if not await engine.store.read(lambda c: c.execute("SELECT 1 FROM jobs WHERE job_id=?", (job_id,)).fetchone()):
            raise ToolFailure("NOT_FOUND", f"job {job_id} not found", job_id=job_id)

    # ------------------------------------------------------------------ create_procurement_job
    async def create_procurement_job(a: dict[str, Any]) -> ToolOutcome:
        overrides = dict(a.get("goal_overrides") or {})
        gs: dict[str, Any] = {"job_type": overrides.pop("job_type", "generic"),
                              "objective": overrides.pop("objective", a["goal_text"][:2000]), **overrides}
        unresolved = set(gs.get("unresolved_fields", []))
        plan = None
        t = templates.get(gs["job_type"])
        if t is None:
            unresolved.add("job_type")  # no template and no LLM planner in Wave 1: do not guess a plan
        else:
            try:
                plan = compile_template(t, gs, dry_run=bool(a.get("dry_run")),
                                        side_effecting_types=engine.side_effecting_types())
            except TemplateError as e:
                unresolved |= set(e.missing)
        if unresolved:
            gs["unresolved_fields"] = sorted(unresolved)
        job_id, created = await engine.create_job(goal_text=a["goal_text"], client_request_id=a["client_request_id"],
                                                  goal_spec=gs, max_usd=float(a.get("max_usd", 5.0)))
        if plan is not None:
            await engine.submit_plan(job_id, plan, if_absent=True)  # crash between create and plan => re-submitted
        st = await engine.job_state(job_id)
        result: dict[str, Any] = {"job_id": job_id, "created": created, "status": st["status"],
                                  "goal_spec": await goal_spec_of(job_id), "state_uri": f"amber://jobs/{job_id}"}
        has_plan_gate = await engine.store.read(lambda c: c.execute(
            "SELECT 1 FROM dag_nodes WHERE job_id=? AND node_id='hitl_plan'", (job_id,)).fetchone())
        if has_plan_gate:
            result["plan_hitl_id"] = hitl_id_for(job_id, "hitl_plan", 0, "")
        return ToolOutcome(result=result, job_id=job_id)

    # ------------------------------------------------------------------ get_job_state
    async def get_job_state(a: dict[str, Any]) -> ToolOutcome:
        await require_job(a["job_id"])
        st = await engine.job_state(a["job_id"], a.get("include"))
        trig = _hitl_trigger(st["open_hitl"])
        return ToolOutcome(result=st, job_id=a["job_id"], hitl=trig, status="NEEDS_HUMAN" if trig else "OK")

    # ------------------------------------------------------------------ submit_external_event
    async def submit_external_event(a: dict[str, Any]) -> ToolOutcome:
        payload = dict(a["payload"])
        artifacts = list(payload.pop("artifacts", []))
        if a.get("job_id"):
            await require_job(a["job_id"])
        refs = a.get("artifact_refs", [])
        if refs:
            vault = (endpoints or {}).get("mcp-vault")
            if vault is None:
                raise ToolFailure("INVALID_INPUT", "artifact_refs require a configured mcp-vault endpoint")
            for ref in dict.fromkeys(refs):
                try:
                    env = await vault.call("vault_get", {"artifact_id": ref})
                except (ConnectorUnavailable, ContractMismatch) as exc:
                    raise ToolFailure("UPSTREAM_ERROR", str(exc), retryable=True) from exc
                if env["status"] != "OK":
                    error = env.get("error", {})
                    raise ToolFailure(error.get("code", "UPSTREAM_ERROR"), error.get("message", "Vault read failed"),
                                      retryable=error.get("retryable", False))
                result = env["result"]
                if result["artifact_id"] != ref:
                    raise ToolFailure("SCHEMA_VALIDATION_FAILED", "Vault returned a different artifact ID")
                try:
                    # Read by verified content address in the shared BlobStore.
                    # Never open a path supplied by the remote endpoint.
                    data = engine.store.blobs.get(ref)
                except FileNotFoundError as exc:
                    raise ToolFailure("NOT_FOUND", f"Vault blob is absent from the shared store: {ref}") from exc
                except BlobIntegrityError as exc:
                    raise ToolFailure("SCHEMA_VALIDATION_FAILED", "Vault blob failed its content hash check") from exc
                if len(data) != result["byte_size"]:
                    raise ToolFailure("SCHEMA_VALIDATION_FAILED", "Vault blob length disagrees with metadata")
                mime = result["mime_type"]
                kind = {
                    "application/pdf": "SOURCE_PDF",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "SOURCE_XLSX",
                }.get(mime, "SOURCE_EMAIL")
                artifacts.append({
                    "logical_name": result["logical_name"], "revision": result["revision"], "mime_type": mime,
                    "kind": kind, "meta": result["meta"], "content_b64": base64.b64encode(data).decode(),
                })
        r = await engine.submit_external_event(event_kind=a["event_kind"], dedupe_key=a["dedupe_key"], payload=payload,
                                               job_id=a.get("job_id"), artifacts=artifacts,
                                               actor=f"external:{a['event_kind']}")
        r.pop("_invalidation", None)
        return ToolOutcome(result=r, job_id=r["job_id"])

    # ------------------------------------------------------------------ resolve_hitl_approval
    async def resolve_hitl_approval(a: dict[str, Any]) -> ToolOutcome:
        r = await engine.resolve_hitl(hitl_id=a["hitl_id"], decision_nonce=a["decision_nonce"], decision=a["decision"],
                                      resolved_by=a["resolved_by"], option_id=a.get("option_id"),
                                      comment=a.get("comment"), constraint_patch=a.get("constraint_patch"))
        job_id = r.pop("job_id")
        return ToolOutcome(result=r, job_id=job_id)

    # ------------------------------------------------------------------ steer_job
    async def steer_job(a: dict[str, Any]) -> ToolOutcome:
        await require_job(a["job_id"])
        raise ToolFailure("UPSTREAM_ERROR", "steer_job needs the NL steering parser (Sonnet, Wave 3); nothing was "
                                            "changed. Use resolve_hitl_approval with decision=edit and a "
                                            "constraint_patch for typed constraint changes today.", job_id=a["job_id"])

    # ------------------------------------------------------------------ get_verified_report
    async def get_verified_report(a: dict[str, Any]) -> ToolOutcome:
        await require_job(a["job_id"])
        raise ToolFailure("NOT_FOUND", f"no verified {a['report_kind']} report exists for this job: report builders "
                                       "and the citation verifier land in Wave 3", job_id=a["job_id"])

    # ------------------------------------------------------------------ replay_audit_trace
    async def replay_audit_trace(a: dict[str, Any]) -> ToolOutcome:
        await require_job(a["job_id"])
        r = await engine.audit_trace(a["job_id"], from_seq=a.get("from_seq", 0), to_seq=a.get("to_seq"),
                                     as_of_seq=a.get("as_of_seq"), limit=a.get("limit", 100))
        return ToolOutcome(result=r, job_id=a["job_id"])

    # ------------------------------------------------------------------ cancel_job
    async def cancel_job(a: dict[str, Any]) -> ToolOutcome:
        await require_job(a["job_id"])
        r = await engine.cancel_job(a["job_id"], reason=a["reason"], requested_by=a["requested_by"])
        return ToolOutcome(result=r, job_id=a["job_id"])

    # ------------------------------------------------------------------ list_capabilities
    async def list_capabilities(a: dict[str, Any]) -> ToolOutcome:
        reg = registry()
        outbound = endpoints or {}
        servers = []
        for sc in servers_cfg:
            tools = sorted(reg.get(sc["server"], {}))
            servers.append({"server": sc["server"], "kind": sc["kind"], "tools": tools,
                            "healthy": sc["server"] in outbound and outbound[sc["server"]].healthy,
                            "contract_hash": sha256_hex(canonical({t: contract_hash(sc["server"], t) for t in tools}))})
        jt = [{"job_type": t.job_type, "description": t.description, "params": t.params} for t in templates.values()]
        warnings = None if any(s["healthy"] for s in servers) else [
            {"code": "SPECIALISTS_OFFLINE", "message": "No specialist or connector endpoint is pinned."}]
        return ToolOutcome(result={"job_templates": jt, "servers": servers}, warnings=warnings)

    for name, fn, ann, desc in [
        ("create_procurement_job", create_procurement_job, IDEMPOTENT,
         "Create (or return) a durable job from a natural-language goal. Idempotent on client_request_id."),
        ("get_job_state", get_job_state, RO, "Job status, node counts, open HITL tickets (with nonces) and economics."),
        ("submit_external_event", submit_external_event, IDEMPOTENT,
         "Vendor email, upload, schedule update or addendum for a job; deduped by dedupe_key; revisions "
         "invalidate exactly the dependent nodes."),
        ("resolve_hitl_approval", resolve_hitl_approval, DESTRUCTIVE,
         "Approve, reject or edit a HITL ticket. The decision_nonce must be current, else STALE_NONCE."),
        ("steer_job", steer_job, DESTRUCTIVE, "Natural-language mid-flight steering (Wave 3)."),
        ("get_verified_report", get_verified_report, RO, "Verified bid tab / compliance / risk / award reports (Wave 3)."),
        ("replay_audit_trace", replay_audit_trace, RO, "Paged event log, plus folded state as of any sequence number."),
        ("cancel_job", cancel_job, DESTRUCTIVE, "Cancel a job and compensate its DRAFT side effects."),
        ("list_capabilities", list_capabilities, RO, "Job templates, specialists and connectors this server offers."),
    ]:
        register_tool(s, server_name=SERVER, tool=name, fn=fn, description=desc, tool_version=VERSION, annotations=ann)

    @s.resource("amber://jobs/{job_id}", mime_type="application/json")
    async def job_resource(job_id: str) -> str:
        return json.dumps(await engine.job_state(job_id))

    return s


def load_servers_cfg(path: Any) -> list[dict[str, Any]]:
    try:
        return list(yaml.safe_load(open(path).read())["servers"])
    except FileNotFoundError:
        return []
