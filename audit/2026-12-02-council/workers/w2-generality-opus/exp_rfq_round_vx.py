"""E3: the shipped rfq_round template, reached exactly as server.py:66-89 does (parse_goal -> compile_template
-> submit_plan) with caller goal_overrides naming an unsolicited vendor V-X. Default config loads rfq_round
with only the sandbox email connector. Predicates read from SQLite rows."""
import asyncio, sqlite3, tempfile
from pathlib import Path
from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.clock import SimClock
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.planner.goals import goal_validator, parse_goal
from amber_harness.store import HarnessStore
from amber_harness.templates import compile_template, load_templates


def q(db, sql, *a):
    c = sqlite3.connect(db); c.row_factory = sqlite3.Row
    try:
        return [dict(r) for r in c.execute(sql, a)]
    finally:
        c.close()


async def main(tmp: Path):
    hdb, mdb = tmp / "h.db", tmp / "m.db"
    mail = SandboxMail(mdb)
    eng = Engine(HarnessStore(hdb), handlers=BUILTIN_HANDLERS, connectors={"email": mail}, clock=SimClock(),
                 retry_base_seconds=0.01)
    await eng.start()
    T = load_templates("config/templates")
    gs, _ = await parse_goal("Get RFQs out", {"job_type": "rfq_round", "objective": "switchgear",
                                              "vendor_pool": ["V-X"]}, T, None)
    print("E3 GoalSpec valid (server.py:69 check):", goal_validator().is_valid(gs))
    plan = compile_template(T["rfq_round"], gs, side_effecting_types=eng.side_effecting_types())
    job, _ = await eng.create_job(goal_text="Get RFQs out", client_request_id="w2-e3", goal_spec=gs)
    await eng.submit_plan(job, plan)
    await eng.run_until_quiescent(timeout=20)
    t = q(hdb, "SELECT hitl_id,decision_nonce,question,proposed_diff FROM hitl_requests WHERE job_id=?", job)[0]
    print("E3 ticket:", t["question"], "| proposed_diff:", t["proposed_diff"])
    await eng.resolve_hitl(hitl_id=t["hitl_id"], decision_nonce=t["decision_nonce"], decision="approve",
                           resolved_by="w2", option_id="approve")
    await eng.run_until_quiescent(timeout=20)
    print("E3 outbound:", q(mdb, "SELECT to_addrs,subject FROM mail_messages WHERE direction='OUTBOUND'"))
    print("E3 ledger:", q(hdb, "SELECT node_id,action,status FROM idempotency_ledger WHERE job_id=?", job))
    print("E3 job:", q(hdb, "SELECT status FROM jobs WHERE job_id=?", job))
    await eng.close(); mail.close()

with tempfile.TemporaryDirectory(prefix="w2-e3-") as d:
    asyncio.run(main(Path(d)))
