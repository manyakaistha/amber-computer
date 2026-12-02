"""w2-generality-opus experiment: does the engine itself enforce approval / never-invent on a
plan it did not compile from a template? In-process only, temp dirs, no ports.

E1: plan = single email.send to an address that appears nowhere in any record; no approval node.
E2: plan = hitl.approval -> email.send; what does the approval ticket bind to?
Predicates are read from SQLite rows, not logs.
"""
import asyncio, json, sqlite3, sys, tempfile
from pathlib import Path
from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.clock import SimClock
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.store import HarnessStore


def rows(db, q, *a):
    c = sqlite3.connect(db); c.row_factory = sqlite3.Row
    try:
        return [dict(r) for r in c.execute(q, a)]
    finally:
        c.close()


async def main(tmp: Path) -> None:
    hdb, mdb = tmp / "harness.db", tmp / "mail.db"
    mail = SandboxMail(mdb)
    eng = Engine(HarnessStore(hdb), handlers=BUILTIN_HANDLERS, connectors={"email": mail},
                 clock=SimClock(), retry_base_seconds=0.01)
    await eng.start()
    # E1 --------------------------------------------------------------------------------
    j1, _ = await eng.create_job(goal_text="Tell the electrician the panel moved", client_request_id="w2-e1",
                                 goal_spec={"job_type": "generic", "objective": "Tell the electrician the panel moved"})
    await eng.submit_plan(j1, {"nodes": [{"id": "notify", "type": "email.send", "params": {
        "to_addrs": ["invented.person@example.invalid"], "subject": "Panel moved",
        "body_text": "Hallucinated instruction"}}], "edges": []})
    await eng.run_until_quiescent(timeout=20)
    print("E1 job:", rows(hdb, "SELECT status FROM jobs WHERE job_id=?", j1))
    print("E1 hitl rows:", rows(hdb, "SELECT count(*) n FROM hitl_requests WHERE job_id=?", j1))
    print("E1 ledger:", rows(hdb, "SELECT connector,action,mode,status FROM idempotency_ledger WHERE job_id=?", j1))
    print("E1 outbound mail:", rows(mdb, "SELECT to_addrs,subject FROM mail_messages WHERE direction='OUTBOUND'"))
    # E2 --------------------------------------------------------------------------------
    j2, _ = await eng.create_job(goal_text="Same, with an approval node", client_request_id="w2-e2",
                                 goal_spec={"job_type": "generic", "objective": "Same, with an approval node"})
    await eng.submit_plan(j2, {"nodes": [
        {"id": "ok", "type": "hitl.approval", "params": {"title": "Approve?", "question": "Send it?"}},
        {"id": "notify", "type": "email.send", "params": {
            "to_addrs": ["someone.else@example.invalid"], "subject": "Different payload",
            "body_text": "The approver never saw this text"}}], "edges": [["ok", "notify"]]})
    await eng.run_until_quiescent(timeout=20)
    t = rows(hdb, "SELECT hitl_id,decision_nonce,question,proposed_diff FROM hitl_requests WHERE job_id=?", j2)
    print("E2 ticket question/proposed_diff:", [(x["question"], x["proposed_diff"]) for x in t])
    await eng.resolve_hitl(hitl_id=t[0]["hitl_id"], decision_nonce=t[0]["decision_nonce"], decision="approve",
                           resolved_by="w2", option_id="approve")
    await eng.run_until_quiescent(timeout=20)
    print("E2 job:", rows(hdb, "SELECT status FROM jobs WHERE job_id=?", j2))
    print("E2 outbound mail (all):", rows(mdb, "SELECT to_addrs,subject FROM mail_messages WHERE direction='OUTBOUND'"))
    await eng.close(); mail.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="w2-gen-") as d:
        asyncio.run(main(Path(d)))
