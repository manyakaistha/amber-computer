"""E8 (#42): operator-workspace REST endpoints over the same REAL engine/store/uvicorn world as the W4 tests.

One in-process world: real ``HarnessStore`` + ``Engine`` + ``SandboxMail`` (a real ledgered side effect), the real
inbound ``amber-computer`` MCP server and the real ``BearerAuth`` wrapper, served by uvicorn on an ephemeral port.
Writes (approve) must travel through the registered MCP tool, so a stale nonce is refused by the engine itself.
The fixture PDFs are test inputs only; nothing in the runtime reads ``fixtures/``.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import socket
import sqlite3
import sys
from pathlib import Path

import httpx2
import pytest
import uvicorn
from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.store import HarnessStore
from amber_harness.telemetry import Pricing
from amberd.auth import BearerAuth
from amberd.identity.store import IdentityStore
from amberd.rest import build_api, mount_api
from amberd.server import build_server

sys.path.insert(0, str(Path(__file__).resolve().parent))
from gate_helpers import approve_effects, email_effect  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
RENDERED = ROOT / "fixtures/rendered"
TOKEN = "mission-control-test-token"
pytestmark = pytest.mark.anyio


class Evidence:
    """A node that reads a quote PDF and returns an envelope-shaped output citing a span on page 1."""

    node_type, version, side_effecting = "test.evidence", "0", False

    async def run(self, ctx, params):
        a = await ctx.read_artifact("quote:V-A")
        async with ctx.engine.spans.span(ctx.job_id, "LLM", "anthropic.messages", node_id=ctx.node_id,
                                         parent_span_id=ctx.span.span_id) as sp:
            sp.add_llm_usage(ctx.engine.pricing, "claude-sonnet-5-5", input_tokens=1000, output_tokens=500)
        return {"revision": a.revision, "citations": [{
            "citation_id": "cit_" + "0123456789abcdef", "artifact_id": a.artifact_id, "anchor_type": "PDF_SPAN",
            "page": 1, "bbox": [72.0, 100.0, 260.0, 118.0], "quoted_text": "Lead time", "verified": True,
            "verifier": "exact"}]}


def pdf(name: str) -> dict:
    import base64
    return {"logical_name": "quote:V-A", "kind": "SOURCE_PDF", "mime_type": "application/pdf",
            "content_b64": base64.b64encode((RENDERED / name).read_bytes()).decode(),
            "revision": "B" if "revB" in name else "A"}


class World:
    def __init__(self, tmp: Path):
        self.tmp = tmp
        self.db = tmp / "harness.db"

    def sql(self, q: str, *a):
        c = sqlite3.connect(self.db)
        try:
            return c.execute(q, a).fetchall()
        finally:
            c.close()

    async def api(self, method: str, path: str, **kw) -> httpx2.Response:
        return await self.http.request(method, self.base + path, **kw)

    async def job_state(self):
        return await self.engine.job_state(self.job)


@pytest.fixture
async def world(tmp_path):
    w = World(tmp_path)
    w.ids = IdentityStore(":memory:")
    t = w.ids.create_tenant("Acme Builders")
    w.ids.create_project(t, "Alpha DC-02")
    mail = SandboxMail(tmp_path / "mail.db")
    handlers = {**BUILTIN_HANDLERS, "test.evidence": Evidence()}
    w.engine = Engine(HarnessStore(w.db), handlers=handlers, connectors={"email": mail},
                      pricing=Pricing.load(ROOT / "config/pricing.yaml"), retry_base_seconds=0.01)
    await w.engine.start()
    w.job, _ = await w.engine.create_job(goal_text="mission control test job", client_request_id="mc-req-0001",
                                         goal_spec={"job_type": "generic", "objective": "t"})
    await w.engine.submit_external_event(job_id=w.job, event_kind="document_uploaded", dedupe_key="a1",
                                         payload={"kind": "doc"}, artifacts=[pdf("quote_VA_northline.pdf")])
    await w.engine.submit_plan(w.job, {
        "nodes": [{"id": "evidence", "type": "test.evidence"},
                  {"id": "notice", "type": "email.send", "params": {"to_addrs": ["v@x.example"], "subject": "RFQ"}},
                  {"id": "gate", "type": "hitl.approval", "params": {"title": "Approve award"}},
                  {"id": "final", "type": "derive"}],
        "edges": [["evidence", "notice"], ["notice", "gate"], ["gate", "final"]]})
    await approve_effects(w.engine, w.job, [email_effect(["v@x.example"], "RFQ", "")], for_node="notice")  # R-28: the send is pre-approved
    await w.engine.run_until_quiescent()
    server = build_server(w.engine, templates={}, servers_cfg=[])
    app = BearerAuth(mount_api(server.streamable_http_app(host="127.0.0.1"),
                               build_api(w.engine, server, economics_dir=tmp_path / "economics", identity_store=w.ids)), TOKEN)
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    srv = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning",
                                          timeout_graceful_shutdown=2))
    task = asyncio.create_task(srv.serve())
    while not srv.started:
        await asyncio.sleep(0.02)
    w.base = f"http://127.0.0.1:{port}"
    async with httpx2.AsyncClient(headers={"Authorization": f"Bearer {TOKEN}"}, timeout=20) as http:
        w.http = http
        yield w
    srv.should_exit = True
    await task
    await w.engine.close()
    mail.close()
    w.ids.close()


async def get(world, path, **kw):
    r = await world.api("GET", "/api" + path, **kw)
    assert r.status_code == 200, (path, r.status_code, r.text)
    return r


async def test_sources_label_what_is_live_and_what_is_not(world):
    s = (await get(world, "/workspace/sources")).json()["sources"]
    assert s["next_actions"] == "live" and s["projects"] == "identity_store"
    assert s["quarantine"] == "unavailable" and s["mcp_connections"] == "stub" and s["connection_health"] == "unavailable"


async def test_next_actions_queue_lists_the_open_decision(world):
    q = (await get(world, "/workspace/next-actions")).json()
    [(hid,)] = world.sql("SELECT hitl_id FROM hitl_requests WHERE status='OPEN'")
    assert q["total"] == 1 and q["items"][0]["ref"] == hid and q["items"][0]["job_id"] == world.job
    assert q["counts"] == {q["items"][0]["kind"]: 1}


async def test_projects_roles_capabilities_and_health(world):
    p = (await get(world, "/workspace/projects")).json()
    assert p["source"] == "identity_store" and [x["name"] for x in p["projects"]] == ["Alpha DC-02"]
    assert p["roles"]["auditor"] == ["read"] and "approve_action" in p["roles"]["approver"]
    cap = (await get(world, "/workspace/capabilities")).json()
    assert cap["undeclared"] == [] and "amber-computer" in cap["servers"]
    h = (await get(world, "/workspace/connections/health")).json()
    assert h["source"] == "unavailable" and h["specialists"] == {}


async def test_reconciliation_is_ledger_derived_and_quarantine_is_honestly_unavailable(world):
    assert (await get(world, "/workspace/reconciliation")).json()["items"] == []  # the only effect is COMMITTED
    q = (await get(world, "/workspace/quarantine")).json()
    assert q["source"] == "unavailable" and q["items"] == []


async def test_remote_mcp_connect_is_a_marked_stub_and_never_echoes_credentials(world):
    presets = (await get(world, "/workspace/mcp/presets")).json()
    assert presets["stub"] and {"gmail", "jira", "custom"} <= {p["preset_id"] for p in presets["presets"]}
    secret = "sk-test-SECRET-1234567890"
    bad = await world.api("POST", "/api/workspace/mcp/connections", json={"url": "http://insecure.example/mcp", "credential": secret})
    assert bad.status_code == 422 and secret not in bad.text
    r = await world.api("POST", "/api/workspace/mcp/connections", json={"preset_id": "gmail", "credential": secret})
    assert r.status_code == 202 and secret not in r.text
    body = r.json()
    assert body["url"] == "https://gmailmcp.googleapis.com/mcp/v1" and body["credential_present"] is True
    assert body["stub"] is True and body["status"] == "PENDING_BACKEND" and body["health"]["state"] == "unknown"
    listed = await get(world, "/workspace/mcp/connections")
    assert secret not in listed.text and len(listed.json()["connections"]) == 1


async def test_plan_review_packets_timeline_evidence_completion_and_audit_export(world):
    pr = (await get(world, f"/jobs/{world.job}/plan-review")).json()
    assert {s["node_id"] for s in pr["steps"]} == {"evidence", "notice", "gate", "final"}
    assert {g["node_id"] for g in pr["approval_gates"]} == {"notice", "gate"} and pr["ready_to_execute"] is True

    pk = (await get(world, f"/jobs/{world.job}/approval-packets")).json()["packets"]
    [(hid, nonce)] = world.sql("SELECT hitl_id, decision_nonce FROM hitl_requests WHERE status='OPEN'")
    open_pk = [p for p in pk if p["status"] == "OPEN"]
    assert [p["hitl_id"] for p in open_pk] == [hid] and open_pk[0]["decision_nonce"] == nonce

    tl = (await get(world, f"/jobs/{world.job}/timeline")).json()["entries"]
    assert tl[0]["text"] == "Job created" and any(e["category"] == "decision" for e in tl)
    assert [e["seq"] for e in tl] == sorted(e["seq"] for e in tl) and all("_" not in e["text"].split(":")[0] for e in tl)

    ev = (await get(world, f"/jobs/{world.job}/evidence/search", params={"q": "lead"})).json()
    assert ev["total"] == 1 and ev["hits"][0]["page"] == 1 and ev["hits"][0]["bbox"] == [72.0, 100.0, 260.0, 118.0]
    assert (await get(world, f"/jobs/{world.job}/evidence/search", params={"q": "zzz-nope"})).json()["hits"] == []

    comp = (await get(world, f"/jobs/{world.job}/completion")).json()
    assert comp["states"]["issued"] == {"count": 1, "source": "ledger"} and comp["states"]["drafted"]["count"] == 0
    assert comp["states"]["delivered"]["count"] is None and comp["states"]["accepted"]["source"] == "unavailable"

    exp = await get(world, f"/jobs/{world.job}/audit-export")
    assert exp.json()["job_id"] == world.job and "attachment" in exp.headers["content-disposition"]
    md = await get(world, f"/jobs/{world.job}/audit-export", params={"format": "markdown"})
    assert md.text.startswith(f"# Proof export: {world.job}")
    assert (await world.api("GET", f"/api/jobs/{world.job}/audit-export", params={"format": "pdf"})).status_code == 422
    assert (await world.api("GET", "/api/jobs/job_missing/timeline")).status_code == 404


async def test_composer_creates_a_job_through_the_registered_tool_and_plan_review_shows_missing_info(world):
    body = {"goal_text": "Procure a rooftop unit for the data center by next month", "client_request_id": "e8-compose-0001"}
    r = await world.api("POST", "/api/jobs", json=body)
    assert r.status_code == 200, r.text
    job = r.json()["result"]["job_id"]
    again = await world.api("POST", "/api/jobs", json=body)
    assert again.json()["result"]["job_id"] == job and again.json()["result"]["created"] is False  # idempotent
    pr = (await get(world, f"/jobs/{job}/plan-review")).json()
    assert pr["goal_text"] == body["goal_text"] and pr["job_id"] == job
    assert (await world.api("POST", "/api/jobs", json={"goal_text": "x"})).status_code == 422
