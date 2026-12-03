"""Mission Control read API + SSE, mounted under ``/api`` in the same uvicorn app as the MCP endpoint.

Reads
-----
Every read goes through ``engine.store.read(...)`` (the single-owner store: no second SQLite connection) and
blob reads go through the content-addressed ``BlobStore`` (hash re-verified on every read). Percentiles and
sums are computed here, in Python (linear interpolation between closest ranks, the T-17 method).

Writes
------
Approve/reject (``POST /api/hitl/{id}/resolve``), steer and submit-external-event are NOT a second write path:
each calls the registered inbound MCP tool through ``MCPServer.call_tool`` so the contract validation,
``STALE_NONCE`` and ``CONFLICT`` semantics are the ones the 9 tools already enforce. The response body is the
unchanged ``AmberEnvelope``; only the HTTP status is derived from ``error.code``.

Auth
----
The router is mounted inside the MCP Starlette app, which ``amberd.cli`` wraps in ``BearerAuth`` when
``AMBER_TOKEN`` is set. The SSE stream is consumed with ``fetch`` (not ``EventSource``) by the UI, so the same
``Authorization: Bearer`` header applies to it and no token ever appears in a URL or access log.
"""
from __future__ import annotations

import asyncio
import json
import logging
import math
import re
import time
import uuid
from collections import defaultdict
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any

from amber_connectors_sdk.blobs import BlobIntegrityError
from amber_harness.core import EngineError
from amber_harness.engine import Engine
from mcp.server import MCPServer
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, Response, StreamingResponse
from starlette.routing import Route

log = logging.getLogger("amberd.rest")

SSE_POLL_SECONDS = 0.4
SSE_HEARTBEAT_SECONDS = 15.0
MAX_PAGE = 1000
PDF_COORDINATE_SPACE = "pdf_points_top_left"  # envelope.schema.json: "[x0,y0,x1,y1] in PDF points, top-left origin"
HTTP_STATUS = {"NOT_FOUND": 404, "STALE_NONCE": 409, "CONFLICT": 409, "INVALID_INPUT": 422,
               "SCHEMA_VALIDATION_FAILED": 422, "UNAVAILABLE": 503}
MCP_SCHEMA = """
CREATE TABLE IF NOT EXISTS workspace_mcp_connections(
  connection_id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, project_id TEXT NOT NULL, preset_id TEXT NOT NULL,
  url TEXT NOT NULL, secret_id TEXT, created_by TEXT NOT NULL, created_at REAL NOT NULL,
  state TEXT NOT NULL DEFAULT 'DISCONNECTED', detail TEXT NOT NULL DEFAULT 'not checked yet',
  tools_json TEXT NOT NULL DEFAULT '[]', checked_at REAL);
"""
LOOPBACK = {"127.0.0.1", "localhost", "::1"}
SHA_ID = re.compile(r"sha256:[0-9a-f]{64}")  # always fullmatch: "$" would accept a trailing newline


# ----------------------------------------------------------------------------- deterministic statistics
def percentile(values: list[float], p: float) -> float | None:
    """Linear interpolation between closest ranks (numpy 'linear'): h = (n-1)*p/100."""
    if not values:
        return None
    s = sorted(values)
    h = (len(s) - 1) * p / 100
    lo, hi = math.floor(h), math.ceil(h)
    return s[lo] + (s[hi] - s[lo]) * (h - lo)


def summarize(values: list[float]) -> dict[str, Any]:
    if not values:
        return {"n": 0, "p50": None, "p95": None, "min": None, "max": None, "mean": None}
    return {"n": len(values), "p50": round(percentile(values, 50) or 0.0, 3),
            "p95": round(percentile(values, 95) or 0.0, 3), "min": min(values), "max": max(values),
            "mean": round(sum(values) / len(values), 3)}


# ----------------------------------------------------------------------------- row helpers
def _json(raw: str | None) -> Any:
    return None if raw is None else json.loads(raw)


def _job_row(r: Any) -> dict[str, Any]:
    spec = _json(r["goal_spec"]) or {}
    return {"job_id": r["job_id"], "tenant_id": r["tenant_id"], "goal_text": r["goal_text"], "goal_spec": spec,
            "job_type": spec.get("job_type"), "status": r["status"], "plan_version": r["plan_version"],
            "last_event_seq": r["last_event_seq"], "max_usd": r["max_usd"], "spent_usd": r["spent_usd"],
            "llm_calls": r["llm_calls"], "created_at": r["created_at"], "updated_at": r["updated_at"]}


def _node_row(r: Any) -> dict[str, Any]:
    return {"node_id": r["node_id"], "node_type": r["node_type"], "status": r["status"], "params": _json(r["params"]),
            "side_effecting": bool(r["side_effecting"]), "attempt": r["attempt"], "max_attempts": r["max_attempts"],
            "output_ref": r["output_ref"], "input_fingerprint": r["input_fingerprint"], "last_error": r["last_error"],
            "next_attempt_at": r["next_attempt_at"], "plan_version": r["plan_version"], "updated_at": r["updated_at"]}


def _event_row(r: Any) -> dict[str, Any]:
    payload = json.loads(r["payload"])
    payload.pop("_proj", None)
    return {"seq": r["seq"], "job_id": r["job_id"], "event_type": r["event_type"], "node_id": r["node_id"],
            "actor": r["actor"], "plan_version": r["plan_version"], "created_at": r["created_at"],
            "causation_seq": r["causation_seq"], "dedupe_key": r["dedupe_key"], "payload": payload}


def _hitl_row(r: Any) -> dict[str, Any]:
    return {"hitl_id": r["hitl_id"], "job_id": r["job_id"], "node_id": r["node_id"], "trigger_type": r["trigger_type"],
            "severity": r["severity"], "status": r["status"], "superseded": r["status"] == "SUPERSEDED",
            "actionable": r["status"] == "OPEN", "title": r["title"], "question": r["question"],
            "options": _json(r["options"]), "proposed_diff": _json(r["proposed_diff"]),
            "citation_ids": _json(r["citation_ids"]), "context_ref": r["context_ref"],
            "decision_nonce": r["decision_nonce"], "resolution": _json(r["resolution"]), "resolved_by": r["resolved_by"],
            "resolved_at": r["resolved_at"], "expires_at": r["expires_at"], "created_at": r["created_at"]}


def _ledger_row(r: Any) -> dict[str, Any]:
    return {"idem_key": r["idem_key"], "job_id": r["job_id"], "node_id": r["node_id"], "connector": r["connector"],
            "action": r["action"], "mode": r["mode"], "status": r["status"], "external_ref": r["external_ref"],
            "request_hash": r["request_hash"], "response": _json(r["response_json"]),
            "compensation": _json(r["compensation"]), "prepared_at": r["prepared_at"], "committed_at": r["committed_at"]}


def _artifact_row(r: Any) -> dict[str, Any]:
    return {"artifact_id": r["artifact_id"], "job_id": r["job_id"], "kind": r["kind"], "logical_name": r["logical_name"],
            "revision": r["revision"], "supersedes": r["supersedes"], "mime_type": r["mime_type"],
            "byte_size": r["byte_size"], "source_ref": r["source_ref"], "meta": _json(r["meta"]),
            "created_at": r["created_at"], "blob_url": f"/api/artifacts/{r['artifact_id']}/blob"}


def _span_row(r: Any) -> dict[str, Any]:
    return {"span_id": r["span_id"], "trace_id": r["trace_id"], "parent_span_id": r["parent_span_id"],
            "node_id": r["node_id"], "span_kind": r["span_kind"], "name": r["name"], "model": r["model"],
            "effort": r["effort"], "input_tokens": r["input_tokens"], "cache_write_tokens": r["cache_write_tokens"],
            "cache_read_tokens": r["cache_read_tokens"], "output_tokens": r["output_tokens"],
            "cost_usd": r["cost_usd"], "started_at": r["started_at"], "ended_at": r["ended_at"],
            "duration_ms": r["duration_ms"], "status": r["status"], "attrs": _json(r["attrs"])}


# ----------------------------------------------------------------------------- human-readable timeline
_TIMELINE = {
    "JOB_CREATED": "Job created", "PLAN_COMPILED": "Plan prepared", "PLAN_REVISED": "Plan revised",
    "NODE_STARTED": "Started step", "NODE_SUCCEEDED": "Finished step", "NODE_FAILED": "Step failed",
    "NODE_RETRY_SCHEDULED": "Step will be retried", "NODE_INVALIDATED": "Step needs a recheck",
    "NODE_WAITING": "Waiting", "NODE_WOKEN": "Resumed after waiting", "SIDE_EFFECT_PREPARED": "Prepared outside action",
    "SIDE_EFFECT_COMMITTED": "Outside action completed", "SIDE_EFFECT_COMPENSATED": "Outside action undone",
    "ARTIFACT_INGESTED": "Received a document", "ARTIFACT_SUPERSEDED": "A document was replaced",
    "EXTERNAL_EVENT_RECEIVED": "Received an outside update", "HITL_OPENED": "Decision requested",
    "HITL_RESOLVED": "Decision recorded", "CONSTRAINT_CHANGED": "Instructions changed",
    "BUDGET_WARNING": "Budget warning", "BUDGET_EXCEEDED": "Budget exceeded", "JOB_SUCCEEDED": "Job finished",
    "JOB_FAILED": "Job failed", "JOB_CANCELLED": "Job cancelled",
}
_TIMELINE_QUIET = {"NODE_READY", "NODE_OUTPUT", "MCP_CALL_STARTED", "MCP_CALL_INTERRUPTED"}  # noise for operators


def _timeline_entry(e: dict[str, Any]) -> dict[str, Any] | None:
    kind = e["event_type"]
    if kind in _TIMELINE_QUIET:
        return None
    text = _TIMELINE.get(kind, kind.replace("_", " ").capitalize())
    if e["node_id"] and kind.startswith(("NODE_", "SIDE_EFFECT")):
        text = f"{text}: {e['node_id']}"
    reason = (e["payload"] or {}).get("reason")
    category = ("decision" if kind.startswith("HITL") else "delay" if kind in ("NODE_WAITING", "NODE_RETRY_SCHEDULED")
                else "revision" if kind in ("PLAN_REVISED", "ARTIFACT_SUPERSEDED", "NODE_INVALIDATED", "CONSTRAINT_CHANGED")
                else "problem" if kind in ("NODE_FAILED", "BUDGET_EXCEEDED", "JOB_FAILED") else "action")
    return {"seq": e["seq"], "at": e["created_at"], "event_type": kind, "text": text, "category": category,
            "actor": e["actor"], "node_id": e["node_id"], "reason": reason if isinstance(reason, str) else None}


# ----------------------------------------------------------------------------- citations
def _find_citations(value: Any, out: dict[str, dict[str, Any]]) -> None:
    if isinstance(value, dict):
        if {"citation_id", "artifact_id", "anchor_type"} <= value.keys() and isinstance(value["citation_id"], str):
            out.setdefault(value["citation_id"], value)
        for child in value.values():
            _find_citations(child, out)
    elif isinstance(value, list):
        for child in value:
            _find_citations(child, out)


def _table_cell_bbox(doc: dict[str, Any] | None, cit: dict[str, Any]) -> list[float] | None:
    for table in (doc or {}).get("tables", []):
        if table.get("table_id") != cit.get("table_id"):
            continue
        for row in table.get("rows", []):
            if row.get("row_index") == cit.get("row_index") and row.get("page") == cit.get("page"):
                return (row.get("cell_bboxes") or {}).get(cit.get("col_key")) or row.get("bbox")
    return None


class Api:
    def __init__(self, engine: Engine, server: MCPServer, economics_dir: str | Path | None = None, *,
                 identity_store: Any = None, registry: Any = None, vault: Any = None, gmail_server: Any = None) -> None:
        self.engine = engine
        self.server = server
        self.identity_store = identity_store  # amberd.identity.store.IdentityStore when AMBER_IDENTITY_DB is wired
        self.registry = registry  # amber_connectors_sdk.registry.SpecialistRegistry when a specialist registry is wired
        self.vault = vault  # amberd.identity.vault.Vault: sealed MCP credentials (None => credentials are refused)
        self.gmail_server = gmail_server  # mcp_gmail MCPServer (build_server(ingestor)) when a Gmail store is configured
        self._mcp_memory: dict[str, dict[str, Any]] = {}  # only used when there is no identity store (open local mode)
        if identity_store is not None:
            with identity_store.lock:
                identity_store.conn.executescript(MCP_SCHEMA)
        self.economics_dir = Path(economics_dir) if economics_dir else None
        self._blob_json: dict[str, Any] = {}  # content-addressed => immutable => safe to memoize

    # ------------------------------------------------------------------ blob helpers
    def _read_blob_json(self, ref: str) -> Any:
        if ref not in self._blob_json:
            self._blob_json[ref] = json.loads(self.engine.store.blobs.get(ref))
            if len(self._blob_json) > 512:
                self._blob_json.pop(next(iter(self._blob_json)))
        return self._blob_json[ref]

    async def blob_json(self, ref: str | None) -> Any:
        if not ref or not SHA_ID.fullmatch(ref):
            return None
        try:
            return await asyncio.to_thread(self._read_blob_json, ref)
        except (FileNotFoundError, BlobIntegrityError, ValueError):
            return None

    async def _read(self, fn: Any) -> Any:
        return await self.engine.store.read(fn)

    async def _require_job(self, job_id: str) -> None:
        if not await self._read(lambda c: c.execute("SELECT 1 FROM jobs WHERE job_id=?", (job_id,)).fetchone()):
            raise EngineError("NOT_FOUND", f"job {job_id} not found")

    # ------------------------------------------------------------------ reads
    async def health(self, request: Request) -> Response:
        return JSONResponse({"ok": True, "owner": self.engine.owner, "started": self.engine.started})

    async def list_jobs(self, request: Request) -> Response:
        def _r(c: Any) -> list[dict[str, Any]]:
            jobs = []
            for r in c.execute("SELECT * FROM jobs ORDER BY created_at, job_id").fetchall():
                j = _job_row(r)
                counts: dict[str, int] = {}
                for status, n in c.execute("SELECT status, COUNT(*) FROM dag_nodes WHERE job_id=? GROUP BY status",
                                           (j["job_id"],)):
                    counts[status] = n
                j["node_counts"] = counts
                j["open_hitl"] = c.execute("SELECT COUNT(*) FROM hitl_requests WHERE job_id=? AND status='OPEN'",
                                           (j["job_id"],)).fetchone()[0]
                jobs.append(j)
            return jobs
        return JSONResponse({"jobs": await self._read(_r)})

    async def job_detail(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        state = await self.engine.job_state(job_id)
        row = await self._read(lambda c: _job_row(c.execute("SELECT * FROM jobs WHERE job_id=?", (job_id,)).fetchone()))
        return JSONResponse({**row, "state": state})

    async def dag(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)

        def _r(c: Any) -> dict[str, Any]:
            nodes = [_node_row(r) for r in c.execute("SELECT * FROM dag_nodes WHERE job_id=? ORDER BY node_id", (job_id,))]
            edges = [{"from": r["from_node"], "to": r["to_node"], "kind": r["edge_kind"], "condition": r["condition"]}
                     for r in c.execute("SELECT * FROM dag_edges WHERE job_id=? ORDER BY from_node, to_node", (job_id,))]
            waits = [{"node_id": r["node_id"], "wait_kind": r["wait_kind"], "wake_at": r["wake_at"], "status": r["status"]}
                     for r in c.execute("SELECT * FROM waits WHERE job_id=? AND status='OPEN'", (job_id,))]
            return {"job_id": job_id, "nodes": nodes, "edges": edges, "waits": waits,
                    "last_event_seq": c.execute("SELECT last_event_seq FROM jobs WHERE job_id=?", (job_id,)).fetchone()[0]}
        return JSONResponse(await self._read(_r))

    async def node_detail(self, request: Request) -> Response:
        job_id, node_id = request.path_params["job_id"], request.path_params["node_id"]
        await self._require_job(job_id)

        def _r(c: Any) -> dict[str, Any] | None:
            n = c.execute("SELECT * FROM dag_nodes WHERE job_id=? AND node_id=?", (job_id, node_id)).fetchone()
            if n is None:
                return None
            spans = [_span_row(r) for r in c.execute(
                "SELECT * FROM telemetry_spans WHERE trace_id=? AND node_id=? ORDER BY started_at, span_id", (job_id, node_id))]
            reads = [{"read_kind": r[0], "read_key": r[1], "version_ref": r[2]} for r in c.execute(
                "SELECT read_kind, read_key, version_ref FROM node_reads WHERE job_id=? AND node_id=? ORDER BY 1,2",
                (job_id, node_id))]
            events = [_event_row(r) for r in c.execute(
                "SELECT * FROM event_log WHERE job_id=? AND node_id=? ORDER BY seq", (job_id, node_id))]
            return {"node": _node_row(n), "spans": spans, "reads": reads, "events": events}
        out = await self._read(_r)
        if out is None:
            raise EngineError("NOT_FOUND", f"node {node_id} not in job {job_id}")
        output = await self.blob_json(out["node"]["output_ref"])
        envelope = None
        if isinstance(output, dict) and isinstance(output.get("result_ref"), str):
            envelope = await self.blob_json(output["result_ref"])
        citations = await self._job_citations(job_id)
        out["output"] = output
        out["result_envelope"] = envelope
        out["citations"] = [x for x in citations if node_id in x["node_ids"]]
        return JSONResponse(out)

    async def events(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        after = _int_param(request, "after_seq", 0)
        limit = min(_int_param(request, "limit", 200), MAX_PAGE)

        def _r(c: Any) -> dict[str, Any]:
            rows = c.execute("SELECT * FROM event_log WHERE job_id=? AND seq>? ORDER BY seq LIMIT ?",
                             (job_id, after, limit + 1)).fetchall()
            page = [_event_row(r) for r in rows[:limit]]
            return {"events": page, "next_seq": page[-1]["seq"] if len(rows) > limit else None,
                    "last_seq": c.execute("SELECT COALESCE(MAX(seq),0) FROM event_log WHERE job_id=?", (job_id,)).fetchone()[0]}
        return JSONResponse(await self._read(_r))

    async def hitl(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        rows = await self._read(lambda c: [_hitl_row(r) for r in c.execute(
            "SELECT * FROM hitl_requests WHERE job_id=? ORDER BY created_at, hitl_id", (job_id,))])
        return JSONResponse({"tickets": rows, "open": sum(r["status"] == "OPEN" for r in rows),
                             "superseded": sum(r["status"] == "SUPERSEDED" for r in rows)})

    async def ledger(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        rows = await self._read(lambda c: [_ledger_row(r) for r in c.execute(
            "SELECT * FROM idempotency_ledger WHERE job_id=? ORDER BY prepared_at, idem_key", (job_id,))])
        return JSONResponse({"entries": rows})

    async def artifacts(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        rows = await self._read(lambda c: [_artifact_row(r) for r in c.execute(
            "SELECT * FROM artifacts WHERE job_id=? OR job_id IS NULL ORDER BY created_at, artifact_id", (job_id,))])
        return JSONResponse({"artifacts": rows})

    async def _job_citations(self, job_id: str) -> list[dict[str, Any]]:
        def _r(c: Any) -> tuple[list[tuple[str, str | None]], list[Any], dict[str, Any]]:
            nodes = [(r[0], r[1]) for r in c.execute(
                "SELECT node_id, output_ref FROM dag_nodes WHERE job_id=? AND output_ref IS NOT NULL ORDER BY node_id", (job_id,))]
            table = c.execute("SELECT * FROM citations WHERE artifact_id IN (SELECT artifact_id FROM artifacts WHERE job_id=?)",
                              (job_id,)).fetchall()
            arts = {r["artifact_id"]: _artifact_row(r) for r in c.execute("SELECT * FROM artifacts")}
            return nodes, [dict(r) for r in table], arts
        nodes, table, arts = await self._read(_r)
        found: dict[str, dict[str, Any]] = {}
        owners: dict[str, set[str]] = defaultdict(set)
        parsed: dict[str, dict[str, Any]] = {}  # artifact_id -> ParsedDocument (for table-cell geometry)
        for node_id, ref in nodes:
            docs = [await self.blob_json(ref)]
            if isinstance(docs[0], dict) and isinstance(docs[0].get("result_ref"), str):
                docs.append(await self.blob_json(docs[0]["result_ref"]))
            candidates = [r for d in docs if isinstance(d, dict) for r in [*(d.get("parsed_doc_refs") or []), d.get("result_ref")]]
            for cand in candidates:
                doc = await self.blob_json(cand) if isinstance(cand, str) else None
                if isinstance(doc, dict) and "tables" in doc and isinstance(doc.get("artifact_id"), str):
                    parsed[doc["artifact_id"]] = doc
            local: dict[str, dict[str, Any]] = {}
            for d in docs:
                _find_citations(d, local)
            for cid, cit in local.items():
                found.setdefault(cid, dict(cit))
                owners[cid].add(node_id)
        for row in table:
            cit = {k: row[k] for k in row if row[k] is not None and k != "bbox"}
            cit["verified"] = bool(row["verified"])
            if row["bbox"]:
                cit["bbox"] = json.loads(row["bbox"])
            found.setdefault(row["citation_id"], cit)
        for cit in found.values():
            if cit.get("anchor_type") == "PDF_TABLE_CELL" and not cit.get("bbox"):
                box = _table_cell_bbox(parsed.get(cit["artifact_id"]), cit)
                if box:
                    cit["bbox"] = box  # looked up in the parsed document; the anchor itself carries table_id/row/col only
                    cit["bbox_source"] = "parsed_table_cell"
        out = []
        for cid, cit in sorted(found.items()):
            art = arts.get(cit["artifact_id"])
            is_pdf = cit.get("anchor_type") in ("PDF_SPAN", "PDF_TABLE_CELL") and cit.get("page") is not None
            nodes_of = sorted(owners.get(cid, ()))
            label = (f"{art['logical_name']} rev {art['revision']}" if art else cit.get("logical_name")
                     or (f"output of {nodes_of[0]}" if nodes_of else cit["artifact_id"][:19]))
            out.append({**cit, "node_ids": nodes_of, "source_label": label,
                        "artifact": None if art is None else {k: art[k] for k in ("logical_name", "revision", "mime_type", "kind")},
                        "coordinate_space": PDF_COORDINATE_SPACE if is_pdf and cit.get("bbox") else None,
                        "blob_url": f"/api/artifacts/{cit['artifact_id']}/blob" if is_pdf else None})
        return out

    async def citations(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        return JSONResponse({"citations": await self._job_citations(job_id)})

    async def telemetry(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        spans = await self._read(lambda c: [_span_row(r) for r in c.execute(
            "SELECT * FROM telemetry_spans WHERE trace_id=? ORDER BY started_at, span_id", (job_id,))])
        return JSONResponse({"spans": spans, "economics": economics_of(spans)})

    async def economics(self, request: Request) -> Response:
        job_id = request.query_params.get("job_id")
        if job_id:
            await self._require_job(job_id)
        spans = await self._read(lambda c: [_span_row(r) for r in c.execute(
            "SELECT * FROM telemetry_spans" + (" WHERE trace_id=?" if job_id else "") + " ORDER BY started_at, span_id",
            (job_id,) if job_id else ())])
        return JSONResponse({"scope": job_id or "all_jobs", "economics": economics_of(spans)})

    async def economics_report(self, request: Request) -> Response:
        """Latest ``var/economics/*/report.json`` by mtime (T-17 reporter output); ``present: false`` when none."""
        def _latest() -> dict[str, Any]:
            if self.economics_dir is None or not self.economics_dir.is_dir():
                return {"present": False}
            files = sorted(self.economics_dir.glob("*/report.json"), key=lambda p: p.stat().st_mtime)
            if not files:
                return {"present": False}
            p = files[-1]
            return {"present": True, "path": str(p), "run_dir": p.parent.name, "report": json.loads(p.read_text())}
        return JSONResponse(await asyncio.to_thread(_latest))

    async def artifact_blob(self, request: Request) -> Response:
        artifact_id = request.path_params["artifact_id"]
        if not SHA_ID.fullmatch(artifact_id):
            return JSONResponse({"error": {"code": "INVALID_INPUT", "message": "not a sha256 artifact id"}}, status_code=400)
        row = await self._read(lambda c: c.execute("SELECT mime_type FROM artifacts WHERE artifact_id=?", (artifact_id,)).fetchone())
        try:
            data = await asyncio.to_thread(self.engine.store.blobs.get, artifact_id)  # re-hashes: corrupted => raises
        except FileNotFoundError:
            return JSONResponse({"error": {"code": "NOT_FOUND", "message": "blob absent from the store"}}, status_code=404)
        except BlobIntegrityError:
            log.error("blob %s failed its content hash check", artifact_id)
            return JSONResponse({"error": {"code": "INTERNAL", "message": "blob failed its content hash check"}}, status_code=500)
        mime = row["mime_type"] if row else ("application/pdf" if data[:5] == b"%PDF-" else "application/octet-stream")
        return Response(data, media_type=mime, headers={
            "ETag": f'"{artifact_id.removeprefix("sha256:")}"', "X-Content-SHA256": artifact_id.removeprefix("sha256:"),
            "Cache-Control": "private, max-age=31536000, immutable", "Accept-Ranges": "none"})

    # ------------------------------------------------------------------ SSE
    async def stream(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        last_id = request.headers.get("last-event-id")
        cursor = _int_param(request, "after_seq", int(last_id) if last_id and last_id.isdigit() else -1)

        def _snap(c: Any, after: int) -> dict[str, Any]:
            j = c.execute("SELECT status, plan_version, last_event_seq, spent_usd FROM jobs WHERE job_id=?", (job_id,)).fetchone()
            nodes = {r[0]: r[1] for r in c.execute("SELECT node_id, status FROM dag_nodes WHERE job_id=?", (job_id,))}
            events = [_event_row(r) for r in c.execute(
                "SELECT * FROM event_log WHERE job_id=? AND seq>? ORDER BY seq LIMIT ?", (job_id, after, MAX_PAGE))]
            top = c.execute("SELECT COALESCE(MAX(seq),0) FROM event_log WHERE job_id=?", (job_id,)).fetchone()[0]
            return {"job": {"status": j[0], "plan_version": j[1], "last_event_seq": j[2], "spent_usd": j[3]},
                    "nodes": nodes, "events": events, "top": top}

        async def gen() -> AsyncIterator[bytes]:
            nonlocal cursor
            first = await self._read(lambda c: _snap(c, 10**18))
            if cursor < 0:
                cursor = first["top"]
            known_nodes: dict[str, str] = first["nodes"]
            known_job = first["job"]
            yield _sse("hello", {"job_id": job_id, "cursor": cursor, "job": known_job, "nodes": known_nodes})
            idle = 0.0
            while not await request.is_disconnected():
                snap = await self._read(lambda c, a=cursor: _snap(c, a))
                sent = False
                for ev in snap["events"]:
                    cursor = ev["seq"]
                    sent = True
                    yield _sse("event_log", ev, event_id=ev["seq"])
                changed = {n: s for n, s in snap["nodes"].items() if known_nodes.get(n) != s}
                if changed or set(known_nodes) - set(snap["nodes"]):
                    known_nodes = snap["nodes"]
                    sent = True
                    yield _sse("node_status", {"changed": changed, "nodes": snap["nodes"]})
                if snap["job"] != known_job:
                    known_job = snap["job"]
                    sent = True
                    yield _sse("job", {"job_id": job_id, **known_job})
                idle = 0.0 if sent else idle + SSE_POLL_SECONDS
                if idle >= SSE_HEARTBEAT_SECONDS:
                    idle = 0.0
                    yield b": keep-alive\n\n"
                await asyncio.sleep(SSE_POLL_SECONDS)

        return StreamingResponse(gen(), media_type="text/event-stream",
                                 headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    async def report(self, request: Request) -> Response:
        """``get_verified_report`` (read-only inbound tool) as JSON: the envelope's citations carry artifact/page/bbox."""
        job_id, kind = request.path_params["job_id"], request.path_params["report_kind"]
        resp = await self._tool("get_verified_report", {"job_id": job_id, "report_kind": kind, "format": "json"})
        body = json.loads(resp.body)
        if body.get("status") == "ERROR" or not body.get("citations"):
            return resp
        # Side channel OUTSIDE the contract envelope: geometry and labels the UI needs for the report's citations
        # (table-cell boxes come from the parsed document, not from the anchor).
        known = {c["citation_id"]: c for c in await self._job_citations(job_id)}
        keys = ("bbox", "bbox_source", "coordinate_space", "blob_url", "source_label", "artifact")
        body["ui_citations"] = {c["citation_id"]: {k: known[c["citation_id"]].get(k) for k in keys}
                                for c in body["citations"] if c["citation_id"] in known}
        return JSONResponse(body, status_code=resp.status_code)

    # ------------------------------------------------------------------ E8 operator workspace (issue #42)
    # Every route below reads data that already exists (jobs, HITL, ledger, citations, event log, identity store,
    # specialist registry, capability manifest, proof/cost export). Where the backing system has not landed
    # (Gmail #36 quarantine, outbound provider evidence #39, remote MCP client #37) the response says so with
    # ``source: "unavailable" | "stub"`` and never invents a live status.
    async def ws_sources(self, request: Request) -> Response:
        """Which workspace panels are backed by real data, so the UI can label stubs honestly."""
        return JSONResponse({"sources": {
            "jobs": "live", "next_actions": "live", "plan_review": "live", "approval_packets": "live",
            "timeline": "live", "evidence_search": "live", "completion": "live", "audit_export": "live",
            "reconciliation": "live",
            "projects": "identity_store" if self.identity_store is not None else "jobs_only",
            "connection_health": "registry" if self.registry is not None else "unavailable",
            "quarantine": "live" if self.gmail_server is not None else "unavailable",
            "mcp_connections": "vault" if self.vault is not None else "no_vault", "assignments": "unavailable"}})

    async def ws_next_actions(self, request: Request) -> Response:
        """Prioritised cross-job queue: open decisions, failed steps and waiting inputs (severity, then age)."""
        def _r(c: Any) -> list[dict[str, Any]]:
            items: list[dict[str, Any]] = []
            for r in c.execute("SELECT h.*, j.goal_text FROM hitl_requests h JOIN jobs j USING(job_id)"
                               " WHERE h.status='OPEN' ORDER BY h.created_at"):
                kind = ("missing_info" if r["trigger_type"] == "MISSING_DATA"
                        else "conflict" if r["trigger_type"] == "EVIDENCE_CONFLICT" else "decision")
                items.append({"kind": kind, "job_id": r["job_id"], "ref": r["hitl_id"], "node_id": r["node_id"],
                              "severity": r["severity"], "title": r["title"], "detail": r["question"],
                              "created_at": r["created_at"]})
            for r in c.execute("SELECT n.job_id, n.node_id, n.last_error, n.updated_at FROM dag_nodes n"
                               " JOIN jobs j USING(job_id) WHERE n.status='FAILED' ORDER BY n.updated_at"):
                items.append({"kind": "failed_step", "job_id": r["job_id"], "ref": r["node_id"], "node_id": r["node_id"],
                              "severity": "HIGH", "title": f"Step {r['node_id']} failed",
                              "detail": r["last_error"] or "", "created_at": r["updated_at"]})
            return items
        rank = {s: i for i, s in enumerate(("CRITICAL", "HIGH", "MEDIUM", "LOW", "INFO"))}
        items = sorted(await self._read(_r), key=lambda i: (rank.get(i["severity"], 9), i["created_at"]))
        counts: dict[str, int] = defaultdict(int)
        for i in items:
            counts[i["kind"]] += 1
        return JSONResponse({"items": items, "counts": dict(counts), "total": len(items)})

    async def ws_projects(self, request: Request) -> Response:
        """E1 tenants/projects (identity store when wired) and the role -> permission matrix from policy.yaml."""
        from amberd.identity.rbac import load_role_permissions

        roles = {r.value: sorted(p.value for p in perms) for r, perms in load_role_permissions().items()}
        if self.identity_store is not None:
            def _s() -> dict[str, Any]:
                with self.identity_store.lock:
                    conn = self.identity_store.conn
                    return {"tenants": [{"tenant_id": r["tenant_id"], "name": r["name"]}
                                        for r in conn.execute("SELECT tenant_id, name FROM tenants ORDER BY name")],
                            "projects": [{"tenant_id": r["tenant_id"], "project_id": r["project_id"], "name": r["name"]}
                                         for r in conn.execute("SELECT tenant_id, project_id, name FROM projects ORDER BY name")]}
            return JSONResponse({"source": "identity_store", **await asyncio.to_thread(_s), "roles": roles})
        tenants = await self._read(lambda c: [r[0] for r in c.execute("SELECT DISTINCT tenant_id FROM jobs ORDER BY 1")])
        return JSONResponse({"source": "jobs_only", "tenants": [{"tenant_id": t, "name": t} for t in tenants],
                             "projects": [], "roles": roles,
                             "note": "AMBER_IDENTITY_DB is not wired; projects are not managed on this amberd"})

    async def ws_capabilities(self, request: Request) -> Response:
        from amber_connectors_sdk.registry import contract_capability_manifest

        return JSONResponse({"source": "contract", **await asyncio.to_thread(contract_capability_manifest)})

    async def ws_connection_health(self, request: Request) -> Response:
        if self.registry is None:
            return JSONResponse({"source": "unavailable", "specialists": {},
                                 "reason": "no specialist registry is wired into this amberd"})
        health = await asyncio.to_thread(self.registry.health)
        return JSONResponse({"source": "registry", "specialists": health})

    async def ws_reconciliation(self, request: Request) -> Response:
        """Effects whose outcome is not known: ledger rows that are neither COMMITTED, FAILED nor COMPENSATED."""
        def _r(c: Any) -> list[dict[str, Any]]:
            return [{**_ledger_row(r), "provider_evidence": None} for r in c.execute(
                "SELECT * FROM idempotency_ledger WHERE status NOT IN ('COMMITTED','FAILED','COMPENSATED')"
                " ORDER BY prepared_at, idem_key")]
        rows = await self._read(_r)
        return JSONResponse({"source": "ledger", "items": rows,
                             "note": "provider evidence needs the outbound adapter (#39); until then it is null"})

    # -- inbound quarantine: the mcp_gmail tools over the durable Gmail store (unavailable when none is configured)
    async def _gmail(self, name: str, args: dict[str, Any]) -> dict[str, Any]:
        result = await self.server_call(self.gmail_server, name, args)
        return result

    @staticmethod
    async def server_call(server: Any, name: str, args: dict[str, Any]) -> dict[str, Any]:
        try:
            res = await server.call_tool(name, args)
        except Exception as exc:
            return {"status": "ERROR", "error": {"code": "INVALID_INPUT", "message": str(exc)[:300]}}
        return getattr(res, "structured_content", None) or {"status": "ERROR", "error": {"code": "INTERNAL", "message": "no content"}}

    async def ws_quarantine(self, request: Request) -> Response:
        if self.gmail_server is None:
            return JSONResponse({"source": "unavailable", "items": [],
                                 "reason": "no Gmail store is configured on this amberd (mcp_gmail, #36)"})
        env = await self._gmail("gmail_list_quarantine", {"status": "OPEN", "limit": 200})
        if env.get("status") == "ERROR":
            return JSONResponse({"source": "unavailable", "items": [], "reason": (env.get("error") or {}).get("message", "")}, status_code=200)
        items = [{"quarantine_id": q["quarantine_id"], "project_id": q["project_id"], "reason": q["reason"],
                  "reasons": q.get("reasons", []), "candidates": q.get("candidates", []), "from": q["from_addr"],
                  "subject": q["subject"], "received_at": q["received_at"], "status": q["status"]}
                 for q in env["result"]["items"]]
        return JSONResponse({"source": "live", "items": items})

    async def ws_quarantine_resolve(self, request: Request) -> Response:
        if self.gmail_server is None:
            return JSONResponse({"error": {"code": "UNAVAILABLE", "message": "no Gmail store is configured"}}, status_code=503)
        body = await _body(request)
        try:
            qid = int(request.path_params["quarantine_id"])
        except ValueError:
            return JSONResponse({"error": {"code": "INVALID_INPUT", "message": "quarantine_id must be an integer"}}, status_code=422)
        action = "ASSIGN" if request.url.path.endswith("/assign") else "DISMISS"
        args: dict[str, Any] = {"quarantine_id": qid, "action": action, "reviewer": str(body.get("reviewer") or "mission-control")}
        if action == "ASSIGN":
            args["job_id"] = body.get("job_id")
        return await self._tool("gmail_assign_quarantine", {k: v for k, v in args.items() if v is not None}, server=self.gmail_server)

    # -- remote MCP onboarding: endpoint + vault-sealed credential reference; discovery via RemoteMCPClient (#37)
    MCP_PRESETS = (
        {"preset_id": "gmail", "label": "Gmail MCP", "url": "https://gmailmcp.googleapis.com/mcp/v1", "auth": "oauth"},
        {"preset_id": "slack", "label": "Slack MCP", "url": None, "auth": "oauth"},
        {"preset_id": "jira", "label": "Atlassian Jira MCP", "url": "https://mcp.atlassian.com/v2/mcp", "auth": "oauth"},
        {"preset_id": "linear", "label": "Linear MCP", "url": None, "auth": "oauth"},
        {"preset_id": "m365", "label": "Microsoft 365 MCP", "url": None, "auth": "oauth"},
        {"preset_id": "custom", "label": "Custom enterprise MCP", "url": None, "auth": "bearer"},
    )

    @staticmethod
    def _valid_mcp_url(url: str) -> str | None:
        """None when acceptable, else the reason. https only (http only to loopback, for local mocks); no userinfo;
        no private/link-local IP literals (metadata endpoints). Hostnames are not resolved here."""
        import ipaddress
        from urllib.parse import urlsplit

        try:
            u = urlsplit(url)
            host = u.hostname or ""
            u.port  # noqa: B018 (raises on a bad port)
        except ValueError:
            return "malformed URL"
        if u.username or u.password:
            return "credentials must not be embedded in the URL"
        if not host:
            return "an MCP endpoint URL with a host is required"
        loop = host in LOOPBACK
        if u.scheme != "https" and not (u.scheme == "http" and loop):
            return "an https:// MCP endpoint URL is required"
        try:
            ip = ipaddress.ip_address(host)
            if not loop and (ip.is_private or ip.is_link_local or ip.is_loopback or ip.is_reserved or ip.is_unspecified):
                return "private or link-local addresses are not allowed"
        except ValueError:
            pass
        return None

    @staticmethod
    def _public_connection(c: dict[str, Any]) -> dict[str, Any]:
        tools = json.loads(c["tools_json"]) if isinstance(c.get("tools_json"), str) else c.get("tools", [])
        state = c["state"]
        return {"connection_id": c["connection_id"], "project_id": c["project_id"], "preset_id": c["preset_id"], "url": c["url"],
                "credential_present": bool(c.get("secret_id")), "status": "CHECKED" if c.get("checked_at") else "CONFIGURED",
                "stub": False,
                "health": {"state": state, "detail": c["detail"], "checked_at": c.get("checked_at")},
                "toolsets": [{"name": "tools", "tools": tools, "scopes": []}] if tools else []}  # never carries the credential

    def _conn_rows(self) -> list[dict[str, Any]]:
        if self.identity_store is None:
            return list(self._mcp_memory.values())
        with self.identity_store.lock:
            return [dict(r) for r in self.identity_store.conn.execute(
                "SELECT * FROM workspace_mcp_connections ORDER BY created_at, connection_id")]

    def _conn_row(self, cid: str) -> dict[str, Any] | None:
        return next((r for r in self._conn_rows() if r["connection_id"] == cid), None)

    async def ws_mcp_presets(self, request: Request) -> Response:
        return JSONResponse({"presets": list(self.MCP_PRESETS), "stub": False})

    async def ws_mcp_connections(self, request: Request) -> Response:
        return JSONResponse({"connections": [self._public_connection(c) for c in self._conn_rows()], "stub": False})

    async def ws_mcp_connect(self, request: Request) -> Response:
        body = await _body(request)
        preset = next((p for p in self.MCP_PRESETS if p["preset_id"] == body.get("preset_id")), None)
        url = str(body.get("url") or (preset or {}).get("url") or "").strip()
        bad = self._valid_mcp_url(url)
        if bad:
            return JSONResponse({"error": {"code": "INVALID_INPUT", "message": bad}}, status_code=422)
        credential = body.get("credential")
        project = request.headers.get("x-amber-project") or ""
        by = str(body.get("connected_by") or "unknown")
        tenant: str | None = None
        if self.identity_store is not None and project:
            with self.identity_store.lock:
                row = self.identity_store.conn.execute("SELECT tenant_id FROM projects WHERE project_id=?", (project,)).fetchone()
            tenant = row[0] if row else None
            if tenant is None:
                return JSONResponse({"error": {"code": "NOT_FOUND", "message": "project not found"}}, status_code=404)
        secret_id = None
        if credential:
            if self.vault is None or tenant is None:
                return JSONResponse({"error": {"code": "UNAVAILABLE", "message":
                                     "no credential vault: set AMBER_IDENTITY_DB and AMBER_VAULT_KEYS and name a project (X-Amber-Project)"}},
                                    status_code=503)
            cid_hint = uuid.uuid4().hex[:12]
            secret_id = self.vault.put(tenant, project, f"mcp:{cid_hint}", str(credential).encode(), owner_user_id=by, scopes=["mcp"])
        cid = "mcp_" + uuid.uuid4().hex[:12]
        row = {"connection_id": cid, "tenant_id": tenant or "", "project_id": project, "preset_id": preset["preset_id"] if preset else "custom",
               "url": url, "secret_id": secret_id, "created_by": by, "created_at": time.time(), "state": "DISCONNECTED",
               "detail": "not checked yet", "tools_json": "[]", "checked_at": None}
        if self.identity_store is not None and tenant is not None:
            with self.identity_store.lock:
                self.identity_store.conn.execute(
                    "INSERT INTO workspace_mcp_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    (cid, tenant, project, row["preset_id"], url, secret_id, by, row["created_at"], "DISCONNECTED",
                     "not checked yet", "[]", None))
        else:
            self._mcp_memory[cid] = row
        return JSONResponse(self._public_connection(row), status_code=201)

    async def ws_mcp_check(self, request: Request) -> Response:
        """Probe a stored connection with RemoteMCPClient (initialize + tools/list) and record state + discovered tools."""
        from amber_connectors_sdk.remote_mcp import RemoteMCPClient, RemoteMCPError

        row = self._conn_row(request.path_params["connection_id"])
        if row is None:
            return JSONResponse({"error": {"code": "NOT_FOUND", "message": "connection not found"}}, status_code=404)

        async def token() -> str | None:
            if not row["secret_id"] or self.vault is None:
                return None
            return self.vault.get(row["tenant_id"], row["project_id"], row["secret_id"]).decode()

        client = RemoteMCPClient(row["connection_id"], [row["url"]], credentials=token, timeout_s=10.0)
        tools: list[str] = []
        try:
            report = await client.check_health()
            if report.state == "CONNECTED":
                tools = sorted(t.name for t in await client.list_tools())
            state, detail = report.state, report.detail
        except RemoteMCPError as exc:
            state, detail = client.state, str(exc)[:300]
        except Exception as exc:  # vault errors (revoked/tampered) and anything else: reported, never raised to the UI
            state, detail = "ERROR", f"{type(exc).__name__}: {str(exc)[:200]}"
        row.update(state=state, detail=detail[:300], tools_json=json.dumps(tools), checked_at=time.time())
        if self.identity_store is not None:
            with self.identity_store.lock:
                self.identity_store.conn.execute(
                    "UPDATE workspace_mcp_connections SET state=?, detail=?, tools_json=?, checked_at=? WHERE connection_id=?",
                    (row["state"], row["detail"], row["tools_json"], row["checked_at"], row["connection_id"]))
        return JSONResponse(self._public_connection(row))

    # -- per-job workspace views
    async def ws_plan_review(self, request: Request) -> Response:
        """Proposed steps, missing information and approval gates, from the compiled DAG (before/while executing)."""
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)

        def _r(c: Any) -> dict[str, Any]:
            job = _job_row(c.execute("SELECT * FROM jobs WHERE job_id=?", (job_id,)).fetchone())
            nodes = [_node_row(r) for r in c.execute("SELECT * FROM dag_nodes WHERE job_id=? ORDER BY node_id", (job_id,))]
            edges = [(r[0], r[1]) for r in c.execute("SELECT from_node, to_node FROM dag_edges WHERE job_id=?", (job_id,))]
            tickets = [_hitl_row(r) for r in c.execute(
                "SELECT * FROM hitl_requests WHERE job_id=? AND status='OPEN' ORDER BY created_at", (job_id,))]
            return {"job": job, "nodes": nodes, "edges": edges, "tickets": tickets}
        d = await self._read(_r)
        steps = [{"node_id": n["node_id"], "node_type": n["node_type"], "status": n["status"],
                  "side_effecting": n["side_effecting"],
                  "needs_approval": n["node_type"].startswith("hitl") or n["side_effecting"]} for n in d["nodes"]]
        gates = [{"node_id": s["node_id"], "node_type": s["node_type"], "status": s["status"], "kind":
                  "approval_node" if s["node_type"].startswith("hitl") else "side_effect"}
                 for s in steps if s["needs_approval"]]
        missing = [{"hitl_id": t["hitl_id"], "title": t["title"], "question": t["question"]}
                   for t in d["tickets"] if t["trigger_type"] == "MISSING_DATA"]
        spec = d["job"]["goal_spec"]
        return JSONResponse({"job_id": job_id, "goal_text": d["job"]["goal_text"], "status": d["job"]["status"],
                             "plan_version": d["job"]["plan_version"], "max_usd": d["job"]["max_usd"],
                             "deadlines": {k: spec.get(k) for k in ("order_by_date", "required_on_site_date")},
                             "approvers": (spec.get("approval_policy") or {}).get("approvers") or [],
                             "steps": steps, "edges": [{"from": a, "to": b} for a, b in d["edges"]],
                             "approval_gates": gates, "missing_info": missing,
                             "ready_to_execute": not missing and d["job"]["status"] not in ("FAILED", "CANCELLED")})

    async def ws_approval_packets(self, request: Request) -> Response:
        """Exact-effect packets: the rendered outbound effects each OPEN ticket would authorise, plus linked evidence."""
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        rows = await self._read(lambda c: [_hitl_row(r) for r in c.execute(
            "SELECT * FROM hitl_requests WHERE job_id=? ORDER BY created_at, hitl_id", (job_id,))])
        packets = []
        for t in rows:
            diff = t["proposed_diff"] if isinstance(t["proposed_diff"], dict) else {}
            effects = [e for e in (diff.get("effects") or []) if isinstance(e, dict)]
            packets.append({"hitl_id": t["hitl_id"], "status": t["status"], "title": t["title"], "question": t["question"],
                            "trigger_type": t["trigger_type"], "severity": t["severity"], "actionable": t["actionable"],
                            "decision_nonce": t["decision_nonce"], "citation_ids": t["citation_ids"] or [],
                            "source": "elicitation" if t["trigger_type"] == "MISSING_DATA" else "approval",
                            "effects": effects})
        return JSONResponse({"packets": packets})

    async def ws_timeline(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        rows = await self._read(lambda c: [_event_row(r) for r in c.execute(
            "SELECT * FROM event_log WHERE job_id=? ORDER BY seq", (job_id,))])
        return JSONResponse({"entries": [e for e in map(_timeline_entry, rows) if e is not None]})

    async def ws_evidence_search(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        q = (request.query_params.get("q") or "").strip().lower()
        cits = await self._job_citations(job_id)
        hits = []
        for c in cits:
            hay = " ".join(str(c.get(k) or "") for k in ("quoted_text", "source_label", "citation_id", "anchor_type")).lower()
            art = c.get("artifact") or {}
            hay += " " + str(art.get("logical_name") or "").lower()
            if not q or q in hay:
                hits.append({"citation_id": c["citation_id"], "anchor_type": c.get("anchor_type"),
                             "quoted_text": c.get("quoted_text"), "source_label": c.get("source_label"),
                             "artifact_id": c.get("artifact_id"), "page": c.get("page"), "bbox": c.get("bbox"),
                             "coordinate_space": c.get("coordinate_space"), "blob_url": c.get("blob_url"),
                             "node_ids": c.get("node_ids"), "verified": c.get("verified"),
                             "span": c.get("span") if c.get("anchor_type") == "EMAIL_SPAN" else None})
        return JSONResponse({"query": q, "total": len(cits), "hits": hits})

    async def ws_completion(self, request: Request) -> Response:
        job_id = request.path_params["job_id"]
        await self._require_job(job_id)

        def _r(c: Any) -> dict[str, Any]:
            from amber_harness.completion import completion
            out = completion(c, job_id)
            ledger = c.execute("SELECT mode, status, COUNT(*) FROM idempotency_ledger WHERE job_id=? GROUP BY mode, status",
                               (job_id,)).fetchall()
            return {"outcome": out, "ledger": [(m, s, n) for m, s, n in ledger]}
        d = await self._read(_r)

        def n(mode: str) -> int:
            return sum(k for m, s, k in d["ledger"] if m == mode and s == "COMMITTED")

        unavailable = {"count": None, "source": "unavailable", "reason": "needs provider receipts (#39)"}
        return JSONResponse({"job_id": job_id, "outcome": d["outcome"]["outcome"],
                             "states": {"drafted": {"count": n("DRAFT"), "source": "ledger"},
                                        "issued": {"count": n("COMMIT"), "source": "ledger"},
                                        "accepted": unavailable, "delivered": unavailable,
                                        "handed_off": {"count": len(d["outcome"]["handed_off"]), "source": "ledger"}},
                             "met": d["outcome"]["met"], "handed_off": d["outcome"]["handed_off"]})

    async def ws_audit_export(self, request: Request) -> Response:
        """JSON/Markdown audit export from the proof exporter (E0): timeline, chains, receipts, trace, cost."""
        from amber_harness.proof_export import build_proof, render_markdown

        job_id = request.path_params["job_id"]
        await self._require_job(job_id)
        fmt = (request.query_params.get("format") or "json").lower()
        if fmt not in ("json", "markdown", "md"):
            return JSONResponse({"error": {"code": "INVALID_INPUT", "message": "format must be json or markdown"}}, status_code=422)
        path = self.engine.store.path
        if path == ":memory:":
            return JSONResponse({"error": {"code": "UNAVAILABLE", "message": "in-memory store cannot be exported"}}, status_code=503)
        proof = await asyncio.to_thread(build_proof, path, job_id)
        if fmt == "json":
            return Response(json.dumps(proof, indent=2, sort_keys=True, default=str), media_type="application/json",
                            headers={"Content-Disposition": f'attachment; filename="audit_{job_id}.json"'})
        return Response(render_markdown(proof), media_type="text/markdown; charset=utf-8",
                        headers={"Content-Disposition": f'attachment; filename="audit_{job_id}.md"'})

    # -- job composer: the registered create_procurement_job tool is the only write path
    async def ws_create_job(self, request: Request) -> Response:
        body = await _body(request)
        keep = ("goal_text", "client_request_id", "project_ref", "goal_overrides", "max_usd", "dry_run")
        return await self._tool("create_procurement_job", {k: body[k] for k in keep if k in body})

    # ------------------------------------------------------------------ writes: the registered inbound MCP tools
    async def _tool(self, name: str, args: dict[str, Any], *, server: Any = None) -> Response:
        try:
            result = await (server or self.server).call_tool(name, args)
        except Exception as exc:  # ToolError for argument-shape problems the handler never saw
            log.warning("REST -> %s refused: %s", name, exc)
            return JSONResponse({"error": {"code": "INVALID_INPUT", "message": str(exc)[:400]}}, status_code=422)
        env = getattr(result, "structured_content", None)
        if env is None:  # a hard transport-level failure: surface it, never fabricate an envelope
            return JSONResponse({"error": {"code": "INTERNAL", "message": "tool returned no structured content"}}, status_code=500)
        code = (env.get("error") or {}).get("code")
        status = 200 if env.get("status") != "ERROR" else HTTP_STATUS.get(code, 500)
        return JSONResponse(env, status_code=status)

    async def resolve(self, request: Request) -> Response:
        body = await _body(request)
        keep = ("decision_nonce", "decision", "resolved_by", "option_id", "comment", "constraint_patch")
        return await self._tool("resolve_hitl_approval",
                                {"hitl_id": request.path_params["hitl_id"], **{k: body[k] for k in keep if k in body}})

    async def steer(self, request: Request) -> Response:
        body = await _body(request)
        keep = ("instruction", "confirm", "requested_by")
        return await self._tool("steer_job", {"job_id": request.path_params["job_id"], **{k: body[k] for k in keep if k in body}})

    async def submit_event(self, request: Request) -> Response:
        body = await _body(request)
        keep = ("event_kind", "dedupe_key", "payload", "artifact_refs")
        return await self._tool("submit_external_event",
                                {"job_id": request.path_params["job_id"], **{k: body[k] for k in keep if k in body}})


# ----------------------------------------------------------------------------- economics
def economics_of(spans: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate telemetry spans (amberd LLM spans + specialist usage on MCP_CALL spans) with deterministic Python."""
    by_type: dict[str, list[float]] = defaultdict(list)
    outcomes: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    by_model: dict[str, dict[str, Any]] = {}
    per_job: dict[str, dict[str, Any]] = defaultdict(lambda: {"amberd_cost_usd": 0.0, "specialist_cost_usd": 0.0, "llm_calls": 0})

    def model_row(name: str) -> dict[str, Any]:
        return by_model.setdefault(name, {"calls": 0, "input_tokens": 0, "output_tokens": 0, "cache_read_tokens": 0,
                                          "cache_write_tokens": 0, "cost_usd": 0.0, "source": set()})
    for s in spans:
        job = per_job[s["trace_id"]]
        attrs = s.get("attrs") or {}
        if s["span_kind"] == "NODE":
            outcome = attrs.get("outcome", "UNKNOWN")
            outcomes[s["name"]][outcome] += 1
            if outcome == "SUCCEEDED" and s["duration_ms"] is not None:
                by_type[s["name"]].append(float(s["duration_ms"]))
        elif s["span_kind"] == "LLM":
            m = model_row(s["model"] or "unknown")
            m["calls"] += 1
            for k in ("input_tokens", "output_tokens", "cache_read_tokens", "cache_write_tokens"):
                m[k] += s[k]
            m["cost_usd"] += s["cost_usd"]
            m["source"].add("amberd")
            job["amberd_cost_usd"] += s["cost_usd"]
            job["llm_calls"] += 1
        elif s["span_kind"] == "MCP_CALL" and (u := attrs.get("specialist_usage")) and u.get("llm_calls"):
            m = model_row("+".join(u.get("models") or ["unknown"]))
            m["calls"] += u["llm_calls"]
            m["input_tokens"] += u.get("input_tokens", 0)
            m["output_tokens"] += u.get("output_tokens", 0)
            m["cost_usd"] += u.get("cost_usd", 0.0)
            m["source"].add("specialist")
            job["specialist_cost_usd"] += u.get("cost_usd", 0.0)
            job["llm_calls"] += u["llm_calls"]
    for m in by_model.values():
        m["cost_usd"] = round(m["cost_usd"], 8)
        m["source"] = sorted(m["source"])
    runs = []
    for job_id, j in sorted(per_job.items()):
        total = round(j["amberd_cost_usd"] + j["specialist_cost_usd"], 8)
        runs.append({"job_id": job_id, "llm_calls": j["llm_calls"], "amberd_cost_usd": round(j["amberd_cost_usd"], 8),
                     "specialist_cost_usd": round(j["specialist_cost_usd"], 8), "total_cost_usd": total})
    costs = [r["total_cost_usd"] for r in runs]
    return {
        "basis": "telemetry_spans",
        "percentile_method": "linear interpolation between closest ranks (numpy 'linear'): h=(n-1)*p/100",
        "latency_ms_by_node_type": {k: {**summarize(v), "outcomes": dict(outcomes[k])} for k, v in sorted(by_type.items())},
        "tokens_by_model": dict(sorted(by_model.items())),
        "cost_per_run": {"runs": runs, "mean_usd": round(sum(costs) / len(costs), 8) if costs else None,
                         "total_usd": round(sum(costs), 8)},
        "span_count": len(spans),
    }


# ----------------------------------------------------------------------------- plumbing
def _sse(event: str, data: Any, *, event_id: int | None = None) -> bytes:
    head = f"id: {event_id}\n" if event_id is not None else ""
    return f"{head}event: {event}\ndata: {json.dumps(data, separators=(',', ':'))}\n\n".encode()


def _int_param(request: Request, name: str, default: int) -> int:
    raw = request.query_params.get(name)
    if raw is None:
        return default
    try:
        return max(int(raw), -1 if name == "after_seq" else 1)  # a page limit below 1 would index an empty page
    except ValueError:
        raise EngineError("INVALID_INPUT", f"{name} must be an integer") from None


async def _body(request: Request) -> dict[str, Any]:
    try:
        body = await request.json()
    except ValueError:
        raise EngineError("INVALID_INPUT", "request body must be JSON") from None
    if not isinstance(body, dict):
        raise EngineError("INVALID_INPUT", "request body must be a JSON object")
    return body


async def _engine_error(request: Request, exc: Exception) -> Response:
    code = getattr(exc, "code", "INTERNAL")
    return JSONResponse({"error": {"code": code, "message": str(exc)}}, status_code=HTTP_STATUS.get(code, 500))


def build_api(engine: Engine, server: MCPServer, *, economics_dir: str | Path | None = None,
              identity_store: Any = None, registry: Any = None, vault: Any = None, gmail_server: Any = None) -> Starlette:
    api = Api(engine, server, economics_dir, identity_store=identity_store, registry=registry, vault=vault,
              gmail_server=gmail_server)
    routes = [
        Route("/health", api.health),
        Route("/jobs", api.list_jobs),
        Route("/jobs/{job_id}", api.job_detail),
        Route("/jobs/{job_id}/dag", api.dag),
        Route("/jobs/{job_id}/nodes/{node_id}", api.node_detail),
        Route("/jobs/{job_id}/events", api.events),
        Route("/jobs/{job_id}/hitl", api.hitl),
        Route("/jobs/{job_id}/ledger", api.ledger),
        Route("/jobs/{job_id}/artifacts", api.artifacts),
        Route("/jobs/{job_id}/citations", api.citations),
        Route("/jobs/{job_id}/telemetry", api.telemetry),
        Route("/jobs/{job_id}/stream", api.stream),
        Route("/jobs/{job_id}/reports/{report_kind}", api.report),
        Route("/jobs/{job_id}/steer", api.steer, methods=["POST"]),
        Route("/jobs/{job_id}/external-events", api.submit_event, methods=["POST"]),
        Route("/hitl/{hitl_id}/resolve", api.resolve, methods=["POST"]),
        Route("/artifacts/{artifact_id}/blob", api.artifact_blob),
        Route("/economics", api.economics),
        Route("/economics/report", api.economics_report),
        Route("/workspace/sources", api.ws_sources),
        Route("/workspace/next-actions", api.ws_next_actions),
        Route("/workspace/projects", api.ws_projects),
        Route("/workspace/capabilities", api.ws_capabilities),
        Route("/workspace/connections/health", api.ws_connection_health),
        Route("/workspace/reconciliation", api.ws_reconciliation),
        Route("/workspace/quarantine", api.ws_quarantine),
        Route("/workspace/quarantine/{quarantine_id}/assign", api.ws_quarantine_resolve, methods=["POST"]),
        Route("/workspace/quarantine/{quarantine_id}/dismiss", api.ws_quarantine_resolve, methods=["POST"]),
        Route("/workspace/mcp/connections/{connection_id}/check", api.ws_mcp_check, methods=["POST"]),
        Route("/workspace/mcp/presets", api.ws_mcp_presets),
        Route("/workspace/mcp/connections", api.ws_mcp_connections),
        Route("/workspace/mcp/connections", api.ws_mcp_connect, methods=["POST"]),
        Route("/jobs", api.ws_create_job, methods=["POST"]),
        Route("/jobs/{job_id}/plan-review", api.ws_plan_review),
        Route("/jobs/{job_id}/approval-packets", api.ws_approval_packets),
        Route("/jobs/{job_id}/timeline", api.ws_timeline),
        Route("/jobs/{job_id}/evidence/search", api.ws_evidence_search),
        Route("/jobs/{job_id}/completion", api.ws_completion),
        Route("/jobs/{job_id}/audit-export", api.ws_audit_export),
    ]
    return Starlette(routes=routes, exception_handlers={EngineError: _engine_error})


def mount_api(mcp_app: Starlette, api: Starlette) -> Starlette:
    """Serve ``api`` at ``/api`` from the MCP app itself: one process, one port, one auth wrapper, one lifespan."""
    from starlette.routing import Mount

    mcp_app.router.routes.insert(0, Mount("/api", app=api))
    return mcp_app
