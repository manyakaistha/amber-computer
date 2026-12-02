"""Exp2: (A) mcp.call guard is a name denylist; (B) dry_run rfq_round -> approve plan -> cancel_job: what reaches the mail provider?"""
import asyncio, json, sqlite3, tempfile
from pathlib import Path
from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.outbound import outbound_handlers
from amber_harness.store import HarnessStore
from amber_harness.templates import load_templates, compile_template

def rows(db, q):
    c = sqlite3.connect(f"file:{db}?mode=ro", uri=True); c.row_factory = sqlite3.Row
    try: return [dict(r) for r in c.execute(q)]
    finally: c.close()

async def A():
    d = Path(tempfile.mkdtemp(prefix="w2-exp2a-"))
    mail = SandboxMail(d / "mail.db")
    eng = Engine(HarnessStore(d / "harness.db"), handlers={**BUILTIN_HANDLERS, **outbound_handlers({})}, connectors={"email": mail}, retry_base_seconds=0.01)
    out = {}
    try:
        await eng.start()
        for server, tool in [("mcp-email", "send_email"), ("mcp-erp", "update_submittal"), ("mcp-vault", "vault_put"), ("mcp-vault", "vault_supersede")]:
            jid, _ = await eng.create_job(goal_text="a", client_request_id=f"A-{server}-{tool}", goal_spec={"job_type": "x"})
            await eng.submit_plan(jid, {"nodes": [{"id": "n", "type": "mcp.call", "params": {"server": server, "tool": tool, "args": {}, "max_attempts": 1}, "max_attempts": 1}], "edges": []})
            await eng.run_until_quiescent(timeout=10)
            err = rows(d / "harness.db", f"select last_error from dag_nodes where job_id='{jid}'")
            out[f"{server}.{tool}"] = err[0]["last_error"] if err else None
    finally:
        await eng.close(); mail.close()
    return out

async def B():
    d = Path(tempfile.mkdtemp(prefix="w2-exp2b-"))
    mail = SandboxMail(d / "mail.db")
    eng = Engine(HarnessStore(d / "harness.db"), handlers=BUILTIN_HANDLERS, connectors={"email": mail}, retry_base_seconds=0.01)
    out = {}
    try:
        await eng.start()
        t = load_templates("config/templates")["rfq_round"]
        gs = {"job_type": "rfq_round", "objective": "audit-dryrun", "vendor_pool": ["V-A", "V-B"]}
        plan = compile_template(t, gs, dry_run=True, side_effecting_types=eng.side_effecting_types())
        out["plan_modes"] = {n["id"]: n["params"].get("mode") for n in plan["nodes"]}
        jid, _ = await eng.create_job(goal_text="a", client_request_id="B", goal_spec=gs)
        await eng.submit_plan(jid, plan)
        await eng.run_until_quiescent(timeout=10)
        st = await eng.job_state(jid)
        tk = st["open_hitl"][0]
        await eng.resolve_hitl(hitl_id=tk["hitl_id"], decision_nonce=tk["decision_nonce"], decision="approve", resolved_by="audit-human")
        await eng.run_until_quiescent(timeout=10)
        out["before_cancel_mail"] = rows(d / "mail.db", "select to_addrs,subject,delivered from mail_messages")
        out["before_cancel_ledger"] = rows(d / "harness.db", "select mode,status,action from idempotency_ledger")
        r = await eng.cancel_job(jid, reason="audit", requested_by="audit-human")
        out["cancel_result"] = r
        out["after_cancel_mail"] = rows(d / "mail.db", "select to_addrs,subject,delivered,idempotency_key from mail_messages")
        out["after_cancel_ledger"] = rows(d / "harness.db", "select mode,status,action from idempotency_ledger")
        out["after_cancel_tickets"] = rows(d / "harness.db", "select trigger_type,status,title from hitl_requests")
        out["events_after_cancel"] = rows(d / "harness.db", "select event_type,count(*) n from event_log where event_type like 'SIDE_EFFECT%' or event_type='JOB_CANCELLED' group by 1")
        r2 = await eng.cancel_job(jid, reason="audit-again", requested_by="audit-human")
        out["second_cancel_result"] = r2
    finally:
        await eng.close(); mail.close()
    return out

async def main():
    print(json.dumps({"A_mcp_call_guard": await A(), "B_dryrun_cancel": await B()}, indent=1, default=str))
asyncio.run(main())
