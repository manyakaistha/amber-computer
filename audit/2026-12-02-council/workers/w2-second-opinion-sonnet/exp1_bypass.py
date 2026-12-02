"""Exp1: does a plan with a COMMIT side effect and no approval node get refused (compile / submit / dispatch)? In-process, temp dbs."""
import asyncio, json, sqlite3, sys, tempfile
from pathlib import Path
from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.store import HarnessStore
from amber_harness.templates import load_templates, compile_template

HERE = Path(__file__).parent

def rows(db, q):
    c = sqlite3.connect(f"file:{db}?mode=ro", uri=True); c.row_factory = sqlite3.Row
    try: return [dict(r) for r in c.execute(q)]
    finally: c.close()

async def scenario(name, plan_fn):
    d = Path(tempfile.mkdtemp(prefix="w2-exp1-"))
    mail = SandboxMail(d / "mail.db")
    eng = Engine(HarnessStore(d / "harness.db"), handlers=BUILTIN_HANDLERS, connectors={"email": mail}, retry_base_seconds=0.05)
    out = {"scenario": name}
    try:
        await eng.start()
        jid, _ = await eng.create_job(goal_text="audit", client_request_id=f"w2-{name}", goal_spec={"job_type": "x", "objective": "audit", "vendor_pool": ["V-A", "V-B"]})
        try:
            plan = plan_fn(eng)
            out["compile"] = "ok"
        except Exception as e:
            out["compile"] = f"REFUSED {type(e).__name__}: {e}"; return out
        try:
            await eng.submit_plan(jid, plan); out["submit"] = "ok"
        except Exception as e:
            out["submit"] = f"REFUSED {type(e).__name__}: {e}"; return out
        await eng.run_until_quiescent(timeout=20)
        st = await eng.job_state(jid)
        out["job_status"] = st["status"]; out["node_counts"] = st["node_counts"]
        out["hitl_tickets"] = rows(d / "harness.db", "select count(*) n from hitl_requests")[0]["n"]
        out["ledger"] = rows(d / "harness.db", "select connector,action,mode,status from idempotency_ledger")
        out["mail"] = rows(d / "mail.db", "select to_addrs,delivered,direction from mail_messages")
        out["node_errors"] = rows(d / "harness.db", "select node_id,status from dag_nodes")
    finally:
        await eng.close(); mail.close()
    return out

def via_template(eng):
    t = load_templates(HERE / "scratch_templates")["unapproved_send"]
    gs = {"job_type": "unapproved_send", "objective": "audit", "vendor_pool": ["V-A", "V-B"]}
    return compile_template(t, gs, side_effecting_types=eng.side_effecting_types())

def unknown_type(eng):
    return {"nodes": [{"id": "n", "type": "does.not.exist", "params": {}}], "edges": []}

def mcp_call_email(eng):
    return {"nodes": [{"id": "n", "type": "mcp.call", "params": {"server": "mcp-email", "tool": "send_email", "args": {}}}], "edges": []}

async def main():
    res = [await scenario("unapproved_template", via_template),
           await scenario("unknown_node_type", unknown_type),
           await scenario("mcp_call_denylisted_send", mcp_call_email)]
    print(json.dumps(res, indent=1, default=str))
asyncio.run(main())
