"""In-process defensive checks using temporary SQLite and sandbox adapters."""
import asyncio
import os
from pathlib import Path
import secrets
import tempfile
from types import SimpleNamespace

for name in tuple(os.environ):
    if name.startswith("AMBER_") or name.endswith("_API_KEY"):
        os.environ.pop(name)

import json

from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.outbound import ApproveAward, DraftPurchaseOrder
from amber_harness.store import HarnessStore
from amber_harness.submittal_nodes import ApproveFollowups, SendFollowups
from amber_harness.templates import compile_template, load_templates

from amberd.auth import BearerAuth
from amberd.rest import build_api, mount_api
from amberd.server import build_server

from mcp_erp.connector import ErpConnector
from mcp_erp.seed import seed_database
from mcp_erp.store import ErpStore


class InProcessClient:
    def __init__(self, app):
        self.app = app

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        pass

    async def request(self, method, path, *, headers=None, body=None):
        messages = []

        async def send(message):
            messages.append(message)

        async def receive():
            return {"type": "http.request", "body": json.dumps(body).encode(), "more_body": False}

        await self.app({
            "type": "http", "http_version": "1.1", "method": method, "scheme": "http",
            "path": path, "raw_path": path.encode(), "query_string": b"", "root_path": "",
            "headers": [(b"host", b"127.0.0.1"), (b"content-type", b"application/json"),
                        *((key.lower().encode(), value.encode()) for key, value in (headers or {}).items())],
            "client": ("127.0.0.1", 50000), "server": ("127.0.0.1", 8700),
        }, receive, send)
        data = b"".join(message.get("body", b"") for message in messages)
        return SimpleNamespace(status_code=messages[0]["status"], json=lambda: json.loads(data))

    async def get(self, path, **kwargs):
        return await self.request("GET", path, **kwargs)

    async def post(self, path, *, json, **kwargs):
        return await self.request("POST", path, body=json, **kwargs)


class FixtureOutput:
    side_effecting = False

    async def run(self, ctx, params):
        return params


class InFlight:
    side_effecting = False

    def __init__(self):
        self.started = asyncio.Event()
        self.release = asyncio.Event()
        self.finished = False

    async def run(self, ctx, params):
        self.started.set()
        await self.release.wait()
        self.finished = True
        return {"finished": True}


async def main(root):
    blobs = root / "blobs"
    seed_database(root / "erp.db")
    erp = ErpConnector(ErpStore(root / "erp.db", blob_dir=blobs))
    mail = SandboxMail(root / "mail.db")
    inflight = InFlight()
    award = ApproveAward()
    draft = DraftPurchaseOrder({"mcp-erp": SimpleNamespace(server="mcp-erp")})
    followup_approval = ApproveFollowups()
    followup_send = SendFollowups({"mcp-email": SimpleNamespace(server="mcp-email")})
    engine = Engine(
        HarnessStore(root / "harness.db", blob_dir=blobs),
        handlers={**BUILTIN_HANDLERS, "fixture.output": FixtureOutput(), "inflight": inflight,
                  award.node_type: award, draft.node_type: draft,
                  followup_approval.node_type: followup_approval, followup_send.node_type: followup_send},
        connectors={"erp": erp, "email": mail},
    )

    async def job(name, **goal):
        return (await engine.create_job(goal_text=name, client_request_id=name, goal_spec=goal))[0]

    async def rows(sql, *args):
        return await engine.store.read(lambda c: [tuple(r) for r in c.execute(sql, args)])

    async def approval(ticket, headers, **changes):
        body = {"decision_nonce": ticket["decision_nonce"], "decision": "approve",
                "resolved_by": "Synthetic Reviewer", **changes}
        response = await client.post(f"/api/hitl/{ticket['hitl_id']}/resolve", json=body, headers=headers)
        envelope = response.json()
        return response.status_code, (envelope.get("error") or envelope.get("result") or {}).get(
            "code", (envelope.get("result") or {}).get("status")
        )

    try:
        await engine.start()
        templates = load_templates("config/templates")
        server = build_server(engine, templates=templates, servers_cfg=[])
        app = mount_api(server.streamable_http_app(host="127.0.0.1"), build_api(engine, server))
        token = secrets.token_urlsafe(24)
        headers = {"Authorization": f"Bearer {token}"}

        async with InProcessClient(BearerAuth(app, token)) as client:
            template = load_templates(Path(__file__).parent)["approval_admission"]
            normal = compile_template(template, {}, side_effecting_types=engine.side_effecting_types())
            dry = compile_template(template, {}, side_effecting_types=engine.side_effecting_types(), dry_run=True)
            print("ADMISSION compiler", normal["nodes"][0]["params"]["mode"], normal["edges"],
                  "dry", dry["nodes"][0]["params"]["mode"])
            # Separate engine has no connectors or scheduler. Observe admission and READY without sending.
            admission = Engine(HarnessStore(root / "admission.db", blob_dir=blobs), handlers=BUILTIN_HANDLERS)
            try:
                jid, _ = await admission.create_job(goal_text="admission", client_request_id="admission",
                                                   goal_spec={"job_type": "generic", "objective": "admission"})
                print("ADMISSION engine", await admission.submit_plan(jid, normal),
                      (await admission.job_state(jid))["node_counts"])
            finally:
                await admission.close()

            created = await server.call_tool(
                "create_procurement_job", {"goal_text": "RFQ safety review", "client_request_id": "rfq-audit",
                                          "goal_overrides": {"job_type": "rfq_round", "objective": "RFQ safety review", "vendor_pool": ["V-A"]}})
            assert created.structured_content["status"] != "ERROR", created.structured_content
            rid = created.structured_content["result"]["job_id"]
            await engine.run_until_quiescent(timeout=3)
            ticket = (await engine.job_state(rid))["open_hitl"][0]
            for path in ("/mcp", "/api/jobs", f"/api/jobs/{rid}/stream"):
                print("HTTP no bearer", path.split("/")[-1], (await client.get(path)).status_code)
            print("HTTP bearer jobs", (await client.get("/api/jobs", headers=headers)).status_code)
            print("HTTP invalid artifact id", (await client.get("/api/artifacts/not-a-hash/blob", headers=headers)).status_code)

            print("RFQ preapproval", (await engine.job_state(rid))["status"],
                  await rows("SELECT action FROM idempotency_ledger WHERE job_id=?", rid))
            print("RFQ unsupported instruction", (await client.post(f"/api/jobs/{rid}/steer", headers=headers,
                  json={"instruction": "Please review the outbound email", "confirm": True,
                        "requested_by": "Synthetic Operator"})).json()["result"]["applied"])
            print("RFQ confirmed steer", (await client.post(f"/api/jobs/{rid}/steer", headers=headers,
                  json={"instruction": "Change need date to 2027-02-01", "confirm": True,
                        "requested_by": "Synthetic Operator"})).json()["result"]["applied"])
            response = await client.post(f"/api/jobs/{rid}/external-events", headers=headers, json={
                "event_kind": "vendor_email", "dedupe_key": "vendor-audit-note",
                "payload": {"kind": "quote", "vendor_id": "V-A"},
            })
            event = response.json()["result"]
            await engine.run_until_quiescent(timeout=3)
            print("RFQ vendor event", response.status_code, event["accepted"], event["woken_nodes"],
                  (await engine.job_state(rid))["status"])
            print("RFQ wrong nonce", await approval(ticket, headers, decision_nonce="0" * 32))
            print("RFQ approved", await approval(ticket, headers))
            print("RFQ reused nonce", await approval(ticket, headers))
            await engine.run_until_quiescent(timeout=3)
            print("RFQ before cancel", await rows("SELECT action,mode,status FROM idempotency_ledger WHERE job_id=?", rid))
            await engine.cancel_job(rid, reason="audit", requested_by="Synthetic Operator")
            print("RFQ after cancel", await rows("SELECT action,mode,status FROM idempotency_ledger WHERE job_id=?", rid),
                  await mail.db.read(lambda c: [tuple(r) for r in c.execute(
                      "SELECT direction,delivered,COUNT(*) FROM mail_messages GROUP BY 1,2")]))
            print("RFQ recorded approver", await rows("SELECT resolved_by FROM hitl_requests WHERE job_id=?", rid))

            sid = await job("supersession", required_on_site_date="2027-03-01")
            await engine.submit_plan(sid, {"nodes": [
                {"id": "constraint", "type": "derive", "params": {"constraints": ["required_on_site_date"]}},
                {"id": "approval", "type": "hitl.approval"},
            ], "edges": [["constraint", "approval"]]})
            await engine.run_until_quiescent(timeout=3)
            old_ticket = (await engine.job_state(sid))["open_hitl"][0]
            response = await client.post(f"/api/jobs/{sid}/steer", headers=headers, json={
                "instruction": "Set the need date to 2027-03-02", "confirm": True, "requested_by": "Synthetic Operator"})
            await engine.run_until_quiescent(timeout=3)
            current_ticket = (await engine.job_state(sid))["open_hitl"][0]
            print("SUPERSESSION", response.status_code, old_ticket["hitl_id"] != current_ticket["hitl_id"],
                  await approval(old_ticket, headers))
            await engine.cancel_job(sid, reason="audit", requested_by="Synthetic Operator")
            print("CANCEL tickets", await rows("SELECT status FROM hitl_requests WHERE job_id=? ORDER BY rowid", sid),
                  "waits", await rows("SELECT status FROM waits WHERE job_id=? ORDER BY rowid", sid),
                  "resolution", await approval(current_ticket, headers))

            eid = await job("constraint edit")
            await engine.submit_plan(eid, {"nodes": [
                {"id": "approval", "type": "hitl.approval"},
                {"id": "observer", "type": "derive", "params": {"constraints": ["required_on_site_date"]}},
            ], "edges": [["approval", "observer"]]})
            await engine.run_until_quiescent(timeout=3)
            editing = (await engine.job_state(eid))["open_hitl"][0]
            print("EDIT resolution", await approval(editing, headers, decision="edit",
                  constraint_patch={"required_on_site_date": "2027-02-03"}))
            await engine.run_until_quiescent(timeout=3)
            print("EDIT observer", await rows("SELECT node_id,status FROM dag_nodes WHERE job_id=? ORDER BY node_id", eid),
                  await rows("SELECT json_extract(goal_spec,'$.required_on_site_date') FROM jobs WHERE job_id=?", eid))

            did = await job("follow-up digest")
            section = "26 23 00"
            selected = {"as_of_date": "2027-02-01", "overdue_days": 10, "groups": [
                {"party": "ARCHITECT", "rows": [{"submittal_id": "S-1", "spec_section": section,
                  "title": "Switchgear", "status": "NOT_SUBMITTED", "due_date": "2027-01-01", "db_ref": "erp:S-1"}]}]}
            outputs = {
                "selected": selected,
                "directory": {"result": {"vendors": []}},
                "parties": {"result": {"parties": [{"role": "ARCHITECT", "email": "architect@sandbox.invalid",
                                                    "status": "ACTIVE", "db_ref": "erp:architect"}]}},
                "schedule_old": {"result": {"package_id": "P-1", "task_code": "T-1", "need_date": "2027-03-01"}},
                "schedule_new": {"result": {"package_id": "P-1", "task_code": "T-1", "need_date": "2027-03-02"}},
            }
            shared = {"selected": "selected", "directory": "directory", "parties": "parties", "spec_section": section}
            await engine.submit_plan(did, {"nodes": [
                *({"id": name, "type": "fixture.output", "params": data} for name, data in outputs.items()),
                {"id": "approval", "type": followup_approval.node_type,
                 "params": {**shared, "need_date": "schedule_old"}},
                {"id": "send", "type": followup_send.node_type, "max_attempts": 1,
                 "params": {**shared, "need_date": "schedule_new", "approval": "approval", "mode": "DRAFT"}},
            ], "edges": [
                *([name, "approval"] for name in outputs if name != "schedule_new"),
                ["schedule_new", "send"], ["approval", "send"],
            ]})
            await engine.run_until_quiescent(timeout=3)
            print("DIGEST approval", await approval((await engine.job_state(did))["open_hitl"][0], headers))
            await engine.run_until_quiescent(timeout=3)
            print("DIGEST changed message", await rows(
                "SELECT status,last_error FROM dag_nodes WHERE job_id=? AND node_id='send'", did),
                "ledger", await rows("SELECT action FROM idempotency_ledger WHERE job_id=?", did))

            pid = await job("po")
            await engine.submit_plan(pid, {"nodes": [
                {"id": "recommendation", "type": "fixture.output", "params": {
                    "recommended_vendor": "V-B", "recommended_rev": "B", "recommended_total_usd": 1_294_350}},
                {"id": "project", "type": "fixture.output", "params": {
                    "erp_item_id": "EQ-26-2300-002", "budget_code": "26-2300-002"}},
                {"id": "award", "type": award.node_type, "params": {"recommendation": "recommendation"}},
                {"id": "draft", "type": draft.node_type, "params": {"approval": "award", "context": "project"}},
            ], "edges": [["recommendation", "award"], ["award", "draft"], ["project", "draft"]]})
            await engine.run_until_quiescent(timeout=3)
            print("PO approval", await approval((await engine.job_state(pid))["open_hitl"][0], headers))
            await engine.run_until_quiescent(timeout=3)
            print("PO original", await rows(
                "SELECT mode,status,compensation FROM idempotency_ledger WHERE job_id=?", pid))
            result = await engine.cancel_job(pid, reason="audit", requested_by="Synthetic Operator")
            repeat = await engine.cancel_job(pid, reason="audit", requested_by="Synthetic Operator")
            print("PO cancel", result["status"], len(result["drafts_voided"]), len(repeat["drafts_voided"]),
                  await rows("SELECT mode,status FROM idempotency_ledger WHERE job_id=?", pid),
                  await rows("SELECT event_type FROM event_log WHERE job_id=? AND event_type LIKE '%COMPENSATE%'", pid),
                  await erp.store.db.read(lambda c: [tuple(r) for r in c.execute(
                    "SELECT status, (SELECT COUNT(*) FROM po_voids) FROM purchase_orders")]))

            iid = await job("inflight")
            await engine.submit_plan(iid, {"nodes": [{"id": "run", "type": "inflight"}]})
            task = asyncio.create_task(engine.run_until_quiescent(timeout=3))
            await asyncio.wait_for(inflight.started.wait(), timeout=3)
            await engine.cancel_job(iid, reason="audit", requested_by="Synthetic Operator")
            inflight.release.set()
            await task
            print("CANCEL running handler finished", inflight.finished, (await engine.job_state(iid))["node_counts"])

            for tenant in ("fixture-a", "fixture-b"):
                await engine.create_job(goal_text="isolation fixture", client_request_id="same-client-id",
                                        goal_spec={"job_type": "generic", "objective": "isolation fixture"},
                                        tenant_id=tenant)
            response = await client.get("/api/jobs", headers=headers)
            print("TENANT same bearer lists", sorted(j["tenant_id"] for j in response.json()["jobs"]
                                                     if j["goal_text"] == "isolation fixture"))
    finally:
        await engine.close()
        erp.close()
        mail.close()


with tempfile.TemporaryDirectory(prefix="amber-safety-") as directory:
    asyncio.run(main(Path(directory)))
