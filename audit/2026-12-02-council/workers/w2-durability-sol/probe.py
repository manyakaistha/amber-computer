"""Targeted durability probes. All state lives in a temporary directory."""
import asyncio
import signal
import sqlite3
import subprocess
import sys
import tempfile
from pathlib import Path

import uvicorn

from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_connectors_sdk.tools import ToolFailure, register_tool
from amber_harness.clock import SimClock
from amber_harness.engine import Engine
from amber_harness.events import fold, projection_snapshot
from amber_harness.core import job_events, state_as_of
from amber_harness.mcp_pool import McpEndpoint
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.outbound import McpCall
from amber_harness.store import HarnessStore
from amber_schemas.validate import registry
from mcp.server import MCPServer


async def specialist_child(root, port):
    endpoint = McpEndpoint("mcp-doc-parser", f"http://127.0.0.1:{port}/mcp", timeout_s=15)
    node = McpCall({endpoint.server: endpoint})
    engine = Engine(HarnessStore(root / "call.db"), handlers={node.node_type: node})
    await engine.start()
    jid, _ = await engine.create_job(goal_text="probe", client_request_id="call", goal_spec={})
    await engine.submit_plan(jid, {"nodes": [{"id": "parse", "type": node.node_type,
        "params": {"server": endpoint.server, "tool": "parse_email",
                   "args": {"artifact_id": "sha256:" + "0" * 64}}}]})
    try:
        await engine.run_until_quiescent()
    finally:
        await endpoint.close()
        await engine.close()


async def until_file(path, proc):
    for _ in range(300):
        if path.exists():
            return
        if proc.poll() is not None:
            raise RuntimeError(f"{proc.args} exited {proc.returncode}")
        await asyncio.sleep(0.04)
    raise TimeoutError(path)


def rows(path, sql):
    with sqlite3.connect(f"file:{path}?mode=ro", uri=True) as conn:
        return conn.execute(sql).fetchall()


async def call_crash(root, port):
    server_name = "mcp-doc-parser"
    server = MCPServer(name=server_name)
    entered = root / "entered"
    release = asyncio.Event()

    async def slow(_args):
        entered.write_text("parse_email reached remote handler")
        await release.wait()
        raise ToolFailure("INVALID_INPUT", "probe completed and returned its error")
    for tool in registry()[server_name]:
        register_tool(server, server_name=server_name, tool=tool, fn=slow, description="Durability probe")
    host = uvicorn.Server(uvicorn.Config(server.streamable_http_app(), host="127.0.0.1", port=port,
                                        timeout_graceful_shutdown=3, access_log=False))
    server_task = asyncio.create_task(host.serve())
    control = McpEndpoint(server_name, f"http://127.0.0.1:{port}/mcp", timeout_s=3)
    child = None
    try:
        for _ in range(100):
            if host.started:
                break
            await asyncio.sleep(0.02)
        assert host.started
        await control.pin()
        for label in ("kill", "control"):
            directory = root / label
            directory.mkdir()
            if label == "control":
                entered.unlink()
                release.set()
            child = subprocess.Popen([sys.executable, __file__, "specialist", str(directory), str(port)])
            await until_file(entered, child)
            print(label, "remote:", entered.read_text(), flush=True)
            if label == "kill":
                child.kill()
            rc = await asyncio.to_thread(child.wait, 20)
            assert rc == (-signal.SIGKILL if label == "kill" else 0)
            db = directory / "call.db"
            spans = rows(db, "SELECT span_kind,name,status FROM telemetry_spans ORDER BY rowid")
            events = rows(db, "SELECT event_type FROM event_log ORDER BY seq")
            print(label, "exit:", rc, "spans:", spans, "events:", events, flush=True)
            if label == "kill":
                assert not spans and events[-1] == ("NODE_STARTED",)
                resume = Engine(HarnessStore(db), handlers={})
                try:
                    boot = await resume.start()
                    print("restart reclaimed:", [node for _, node in boot["reclaimed"]], flush=True)
                    assert len(boot["reclaimed"]) == 1
                    assert not await resume.store.read(lambda c: list(c.execute("SELECT * FROM telemetry_spans")))
                finally:
                    await resume.close()
            else:
                assert ("MCP_CALL", "mcp-doc-parser/parse_email", "ERROR") in spans
    finally:
        if child and child.poll() is None:
            child.kill()
            await asyncio.to_thread(child.wait)
        release.set()
        await control.close()
        host.should_exit = True
        await asyncio.wait_for(server_task, timeout=6)


async def days_and_dedupe(root):
    db = root / "days.db"
    clock = SimClock("2026-12-01T09:00:00Z")
    engine = Engine(HarnessStore(db), handlers=BUILTIN_HANDLERS, clock=clock)
    jid, _ = await engine.create_job(goal_text="probe", client_request_id="days", goal_spec={})
    await engine.submit_plan(jid, {"nodes": [
        {"id": "deadline", "type": "wait.event",
         "params": {"where": {"kind": "quote"}, "timeout_at": "2026-12-03T09:00:00.000000Z"}},
        {"id": "reply", "type": "wait.event", "params": {"where": {"kind": "confirmation"}}}
    ]})
    await engine.run_until_quiescent()
    early = await engine.submit_external_event(job_id=jid, event_kind="vendor_email", dedupe_key="probe",
                                               payload={"kind": "unrelated"})
    dupe = await engine.submit_external_event(job_id=jid, event_kind="vendor_email", dedupe_key="probe",
                                              payload={"kind": "confirmation"})
    print("unrelated woken:", early["woken_nodes"], "changed payload duplicate:",
          dupe["duplicate"], "same seq:", early["event_seq"] == dupe["event_seq"],
          "before restart:", (await engine.job_state(jid))["node_counts"])
    assert not early["woken_nodes"] and dupe["duplicate"] and early["event_seq"] == dupe["event_seq"]
    await engine.close()
    clock.advance(days=3)
    engine = Engine(HarnessStore(db), handlers=BUILTIN_HANDLERS, clock=clock)
    boot = await engine.start()
    assert jid in boot["verified_jobs"]
    await engine.run_until_quiescent()
    waits = await engine.store.read(lambda c: [tuple(r) for r in c.execute(
        "SELECT node_id,status FROM waits ORDER BY node_id")])
    print("after 3 simulated days and restart:", waits, "state:", (await engine.job_state(jid))["status"])
    assert waits == [("deadline", "TIMED_OUT"), ("reply", "OPEN")]
    new = await engine.submit_external_event(job_id=jid, event_kind="vendor_email", dedupe_key="new",
                                             payload={"kind": "confirmation", "details": "x" * 500})
    await engine.run_until_quiescent()
    state = await engine.job_state(jid)
    same = await engine.store.read(lambda c: fold(job_events(c, jid)) == state_as_of(c, jid) == projection_snapshot(c, jid))
    audit = await engine.audit_trace(jid, as_of_seq=state["last_event_seq"])
    summary = next(r["summary"] for r in audit["events"] if r["seq"] == new["event_seq"])
    print("matching event woken:", new["woken_nodes"], "terminal state:", state["status"],
          "full fold == checkpoint + tail == projected subset:", same,
          "audit event summary characters:", len(summary))
    assert state["status"] == "SUCCEEDED" and same and len(summary) == 300
    await engine.close()


class DraftMailProbe:
    node_type = "probe.draft"
    version = "0"
    side_effecting = True

    async def run(self, ctx, _params):
        args = {"to_addrs": ["probe@sandbox.invalid"], "subject": "draft", "body_text": ""}
        return await ctx.side_effect("email", "send_email", args, mode="DRAFT",
                                     compensation={"connector": "email", "action": "send_email", "args": args})


class SuspendCompensation:
    def __init__(self, mail, mark):
        self.mail = mail
        self.mark = mark

    async def lookup(self, *args, **kwargs):
        return await self.mail.lookup(*args, **kwargs)

    async def act(self, *args, **kwargs):
        if kwargs["mode"] == "COMMIT":
            self.mark.write_text("compensation dispatch entered")
            await asyncio.Future()
        return await self.mail.act(*args, **kwargs)


async def cancel_child(root):
    mail = SandboxMail(root / "mail.db")
    handler = DraftMailProbe()
    engine = Engine(HarnessStore(root / "cancel.db"), handlers={handler.node_type: handler},
                    connectors={"email": SuspendCompensation(mail, root / "compensating")})
    jid, _ = await engine.create_job(goal_text="probe", goal_spec={}, client_request_id="cancel")
    await engine.submit_plan(jid, {"nodes": [{"id": "draft", "type": handler.node_type}]})
    await engine.run_until_quiescent()
    assert (await engine.job_state(jid))["status"] == "SUCCEEDED"
    await engine.cancel_job(jid, reason="probe", requested_by="local-probe")


async def cancel_crash(root):
    child = subprocess.Popen([sys.executable, __file__, "cancel", str(root)])
    try:
        await until_file(root / "compensating", child)
        child.kill()
        assert await asyncio.to_thread(child.wait, 10) == -signal.SIGKILL
    finally:
        if child.poll() is None:
            child.kill()
            await asyncio.to_thread(child.wait)
    mail = SandboxMail(root / "mail.db")
    db = root / "cancel.db"
    jid, status = rows(db, "SELECT job_id,status FROM jobs")[0]
    engine = Engine(HarnessStore(db), handlers={}, connectors={"email": mail})
    await engine.start()
    await engine.run_until_quiescent()
    repeat = await engine.cancel_job(jid, reason="probe", requested_by="local-probe")
    ledger = rows(db, "SELECT mode,status FROM idempotency_ledger")
    effects = rows(root / "mail.db", "SELECT delivered FROM mail_messages")
    print("cancel kill: durable job status:", status, "retry compensations:", repeat["compensations_run"],
          "ledger:", ledger, "sandbox delivery flags:", effects)
    assert status == "CANCELLED" and not repeat["compensations_run"]
    assert ledger == [("DRAFT", "COMMITTED")] and effects == [(0,)]
    await engine.close()
    mail.close()


async def main():
    with tempfile.TemporaryDirectory(prefix="w2-durability-") as temp:
        root = Path(temp)
        await call_crash(root, int(sys.argv[1]))
        await days_and_dedupe(root)
        await cancel_crash(root)


if __name__ == "__main__":
    if sys.argv[1] == "specialist":
        asyncio.run(specialist_child(Path(sys.argv[2]), int(sys.argv[3])))
    elif sys.argv[1] == "cancel":
        asyncio.run(cancel_child(Path(sys.argv[2])))
    else:
        asyncio.run(main())
