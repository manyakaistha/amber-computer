"""Sequential audit using Amber's real localhost MCP servers and read-only SQLite."""
import asyncio
import json
import os
from pathlib import Path
import secrets
import shlex
import subprocess
import sys
import time
from contextlib import ExitStack

import httpx2
from mcp import Client
from mcp.client.streamable_http import streamable_http_client

ROOT = Path(os.environ.get("AUDIT_W25_ROOT", Path(__file__).resolve().parents[4])).resolve()
sys.path.insert(0, str(ROOT / "scripts"))
from seed_alpha import SeedWorld, FixedPortServerProc
from test_connectors_harness import ServerProc
from test_wave2_procurement_e2e import PROJECT, submit_context, receive
import test_wave2_procurement_e2e as fixture

PORT = 18700
GOALS = (
    "Chase every submittal more than a week late, update the log as vendors reply, and tell me which ones put the schedule at risk",
    "Get the 480 V switchgear package for Project Alpha ordered by 2027-03-15 within budget $1,450,000",
    "For Project Alpha, collect delivery confirmations for every open purchase order due in the next 30 days, flag any without a confirmed ship date, and draft a status summary for the PM.",
)
PORTS = ["ss", "-ltnp", "( sport = :18700 or sport = :18710 or sport = :15173 )"]


def log(label, value):
    print(label, json.dumps(value, ensure_ascii=False, separators=(",", ":"), default=str), flush=True)


def command_hook(event, detail):
    if event == "subprocess.Popen":
        _, argv, cwd, _ = detail
        log("EXEC", {"argv": shlex.join(argv), "cwd": cwd})


def ports():
    result = subprocess.check_output(PORTS, text=True)
    print(result, end="", flush=True)
    assert len(result.splitlines()) == 1, "audit port occupied"


def sql(db, statement, *params):
    for param in params:
        statement = statement.replace("?", "'" + str(param).replace("'", "''") + "'", 1)
    raw = subprocess.check_output(["sqlite3", "-batch", "-readonly", "-json", str(db), statement], text=True)
    rows = json.loads(raw) if raw.strip() else []
    log("ROWS", rows)
    return rows


async def call(client, name, args):
    log("MCP request", {"tool": name, "arguments": args})
    reply = await client.call_tool(name, args, read_timeout_seconds=60)
    log("MCP response", reply.model_dump(mode="json", by_alias=True, exclude_unset=True))
    assert not reply.is_error, reply.structured_content
    assert reply.structured_content is not None, reply
    return reply.structured_content["result"]


async def fixture_call(client, server, name, args, **kw):
    return {"result": await call(client, name, args)}


fixture.call = fixture_call


async def create(client, label, objective, **kw):
    result = await call(client, "create_procurement_job", {
        "goal_text": objective, "client_request_id": f"audit-w25-{label}", **kw,
    })
    return result["job_id"]


async def state(client, job):
    return await call(client, "get_job_state", {"job_id": job, "include": ["nodes", "hitl"]})


async def until(client, job, predicate, timeout=90):
    end = time.monotonic() + timeout
    while True:
        current = await state(client, job)
        if predicate(current):
            return current
        if current["status"] in {"FAILED", "CANCELLED"} or time.monotonic() >= end:
            raise RuntimeError(f"state predicate unmet for {job}: {current['status']}")
        await asyncio.sleep(0.6)


async def approve_ticket(client, ticket):
    return await call(client, "resolve_hitl_approval", {
        "hitl_id": ticket["hitl_id"], "decision_nonce": ticket["decision_nonce"],
        "decision": "approve", "resolved_by": "audit-w25",
    })


async def approve_plan(client, world, job):
    waiting = await until(client, job, lambda s: any(t["title"].startswith("Approve RFQ") for t in s["open_hitl"]))
    sql(world.harness, "SELECT node_id,status,title,question,options,proposed_diff,context_ref "
        "FROM hitl_requests WHERE job_id=? AND node_id='hitl_plan'", job)
    return await approve_ticket(client, next(t for t in waiting["open_hitl"] if t["title"].startswith("Approve RFQ")))


async def rfq(client, world, label, pool, dry=False, allow_failure=False):
    job = await create(client, label, "Audit sandbox RFQ for switchgear", goal_overrides={
        "job_type": "rfq_round", "objective": "Audit sandbox RFQ for switchgear", "vendor_pool": pool,
    }, **({"dry_run": True} if dry else {}))
    await approve_plan(client, world, job)
    await until(client, job, lambda s: s["status"] == "WAITING_EXTERNAL" or
                (allow_failure and s["status"] == "FAILED"))
    return job


def mail(world):
    return sql(world.mail, "SELECT direction,to_addrs,subject,body_text,delivered,message_id,idempotency_key "
               "FROM mail_messages WHERE direction='OUTBOUND' ORDER BY rowid")


def ledger(world, job):
    return sql(world.harness, "SELECT node_id,connector,action,mode,status,external_ref,idem_key,compensation "
               "FROM idempotency_ledger WHERE job_id=? ORDER BY node_id", job)


def quote_state(world, job):
    sql(world.harness, "SELECT status,plan_version FROM jobs WHERE job_id=?", job)
    sql(world.harness, "SELECT node_id,status,output_ref,last_error FROM dag_nodes "
        "WHERE job_id=? ORDER BY node_id", job)
    sql(world.harness, "SELECT node_id,wait_kind,status,quorum_n,wake_at,satisfied_by,match_spec FROM waits "
        "WHERE job_id=? ORDER BY created_at", job)
    sql(world.harness, "SELECT seq,event_type,dedupe_key,json_extract(payload,'$.payload.kind') AS kind,payload "
        "FROM event_log WHERE job_id=? AND event_type IN ('EXTERNAL_EVENT_RECEIVED','NODE_WOKEN',"
        "'ARTIFACT_SUPERSEDED','JOB_SUCCEEDED') ORDER BY seq", job)
    sql(world.harness, "SELECT logical_name,revision,artifact_id,supersedes FROM artifacts "
        "WHERE job_id=? AND logical_name IN ('status-only','quote:V-A') ORDER BY logical_name,revision", job)


async def x1(client, world, case):
    sql(world.erp, "SELECT vendor_id,rfq_email,status FROM vendors ORDER BY vendor_id")
    mail(world)
    for vendor in ("V-X", "V-A"):
        job = await rfq(client, world, f"{case}-{vendor}", [vendor], allow_failure=True)
        sql(world.harness, "SELECT node_id,status,last_error FROM dag_nodes WHERE job_id=? ORDER BY node_id", job)
        ledger(world, job)
        mail(world)


async def x2(client, world, case):
    job = await rfq(client, world, case, ["V-A", "V-B"])
    rows = ledger(world, job)
    ref = next(row["external_ref"] for row in rows if row["node_id"] == "rfq_send:V-A")
    mail(world)

    async def submit(key, kind, name, rev, content):
        return await call(client, "submit_external_event", {
            "job_id": job, "event_kind": "vendor_email", "dedupe_key": key,
            "payload": {"kind": kind, "vendor_id": "V-A", "in_reply_to": ref, "artifacts": [
                {"logical_name": name, "revision": rev, "content": content}
            ]},
        })

    if case.endswith("control"):
        await submit("qualifying-quote-va", "quote", "quote:V-A", "A", "V-A quotation: USD 1250000.")
        await asyncio.sleep(2)
        await state(client, job)
        quote_state(world, job)
    for rev in (1, 2):
        await submit(f"non-quote-{rev}", "status_only", "status-only", str(rev),
                     f"Status-only acknowledgment, revision {rev}.")
        await asyncio.sleep(2)
        await state(client, job)
        quote_state(world, job)


async def x3(client, world, case):
    if case.endswith("stock"):
        job = await rfq(client, world, case, ["V-A", "V-B"], dry=True)
    else:
        job = await create(client, case, "Procure Alpha switchgear in dry-run mode", dry_run=True, goal_overrides={
            "job_type": "procure_package", "objective": PROJECT["description"], "package_id": PROJECT["package_id"],
            "spec_section": PROJECT["spec_section"], "budget_cap_usd": PROJECT["budget_cap_usd"],
            "vendor_pool": ["V-A", "V-B"],
        })
        await submit_context(client, job)
        await approve_plan(client, world, job)
        await until(client, job, lambda s: s["status"] == "WAITING_EXTERNAL" and
                    s["node_counts"].get("WAITING") == 2)
    mail(world)
    ledger(world, job)
    await call(client, "cancel_job", {"job_id": job, "reason": "Audit sandbox draft cancellation", "requested_by": "audit-w25"})
    await state(client, job)
    mail(world)
    ledger(world, job)
    sql(world.harness, "SELECT event_type,node_id,COUNT(*) AS n FROM event_log WHERE job_id=? "
        "AND (event_type LIKE 'SIDE_EFFECT%' OR event_type='JOB_CANCELLED') GROUP BY 1,2 ORDER BY 1,2", job)


async def x4(client, world, case):
    await call(client, "list_capabilities", {})
    jobs = []
    for letter, goal in zip("abc", GOALS, strict=True):
        jobs.append(await create(client, f"{case}-{letter}", goal))
    jobs.append(await create(client, f"{case}-a-project", GOALS[0], project_ref="alpha-dc02"))
    await asyncio.sleep(30)
    for job in jobs:
        await state(client, job)
    sql(world.harness, "SELECT client_request_id,status,plan_version,json_extract(goal_spec,'$.job_type') AS job_type,"
        "json_extract(goal_spec,'$.unresolved_fields') AS unresolved_fields,"
        "(SELECT COUNT(*) FROM dag_nodes WHERE job_id=jobs.job_id) AS nodes,"
        "(SELECT COUNT(*) FROM hitl_requests WHERE job_id=jobs.job_id) AS tickets "
        "FROM jobs ORDER BY client_request_id")


def award_rows(world, job):
    sql(world.harness, "SELECT status,json_extract(goal_spec,'$.order_by_date') AS order_by_date,"
        "json_extract(goal_spec,'$.budget_cap_usd') AS budget_cap_usd FROM jobs WHERE job_id=?", job)
    sql(world.harness, "SELECT node_id,status,output_ref,last_error FROM dag_nodes WHERE job_id=? "
        "AND node_id IN ('level_bids','recommend','hitl_award','po_draft','quote:V-C') ORDER BY node_id", job)
    sql(world.harness, "SELECT node_id,status,title FROM hitl_requests WHERE job_id=? ORDER BY created_at", job)
    sql(world.erp, "SELECT po_number,vendor_id,amount_usd,status,issued_at FROM purchase_orders ORDER BY po_number")
    refs = sql(world.harness, "SELECT output_ref FROM dag_nodes WHERE job_id=? AND node_id='recommend' "
               "AND output_ref IS NOT NULL", job)
    if refs:
        log("recommend blob", world.node_output(job, "recommend"))


async def x5(client, world, case):
    date = "2020-01-01" if case.endswith("past") else "2027-03-15"
    low = case.endswith("low")
    job = await create(client, case, f"Get the 480 V switchgear package for Project Alpha ordered by {date}", goal_overrides={
        "job_type": "procure_package", "objective": PROJECT["description"],
        "package_id": PROJECT["package_id"], "spec_section": PROJECT["spec_section"],
        "budget_cap_usd": 1 if low else PROJECT["budget_cap_usd"],
        "vendor_pool": ["V-A", "V-B", "V-C", "V-D"], "order_by_date": date,
    })
    try:
        await submit_context(client, job)
        await approve_plan(client, world, job)
        for vendor, name in (("V-A", "email_VA_quote.eml"), ("V-B", "email_VB_quote.eml"), ("V-C", "email_VC_quote.eml")):
            await receive(client, job, vendor, name)
        if low:
            await until(client, job, lambda s: s["status"] == "WAITING_EXTERNAL" and
                        s["node_counts"].get("WAITING") == 1)
            sql(world.harness, "SELECT node_id,status,wait_kind,wake_at FROM waits WHERE job_id=? "
                "AND status='OPEN' ORDER BY node_id", job)
            mail(world)
        else:
            await receive(client, job, "V-X", "email_VX_unsolicited.eml")
        await receive(client, job, "V-D", "email_VD_nobid.eml", disposition="NO_BID")
        if low:
            await until(client, job, lambda s: s["status"] == "FAILED" or
                        any(t["title"].startswith("Approve V-") for t in s["open_hitl"]))
        else:
            await until(client, job, lambda s: any(t["title"].startswith("Approve V-C Rev A") for t in s["open_hitl"]))
            await receive(client, job, "V-B", "email_VB_revB.eml", rev="B")
            ready = await until(client, job, lambda s: any(t["title"].startswith("Approve V-B Rev B") for t in s["open_hitl"]))
            await approve_ticket(client, next(t for t in ready["open_hitl"] if t["title"].startswith("Approve V-B Rev B")))
            await until(client, job, lambda s: s["status"] == "SUCCEEDED")
    finally:
        award_rows(world, job)


async def stock(client, world, case):
    async with httpx2.AsyncClient(headers={"Authorization": f"Bearer {world.token}"}, timeout=30) as http:
        response = await http.get(f"http://127.0.0.1:{PORT}/api/health")
        log("REST GET /api/health", {"status": response.status_code, "body": response.text})
    listed = await client.list_tools()
    log("MCP tools/list", listed.model_dump(mode="json", by_alias=True, exclude_unset=True))
    await call(client, "list_capabilities", {})
    for letter, goal in (
        ("a", GOALS[0]),
        ("b", GOALS[1]),
        ("purchase", "Purchase the 480 V switchgear package for Project Alpha."),
    ):
        job = await create(client, f"x6e3-{letter}", goal)
        await state(client, job)
    sql(world.harness, "SELECT client_request_id,status,plan_version,json_extract(goal_spec,'$.job_type') AS job_type,"
        "json_extract(goal_spec,'$.unresolved_fields') AS unresolved_fields FROM jobs ORDER BY client_request_id")


async def run(case, data, handler):
    sys.addaudithook(command_hook)
    ports()
    for key in list(os.environ):
        if key.startswith("AMBER_") or key == "ANTHROPIC_API_KEY":
            del os.environ[key]
    data.mkdir(parents=True, exist_ok=False)
    token = secrets.token_urlsafe(24)
    try:
        with ExitStack() as cleanup:
            world = SeedWorld(data, cleanup, token, amberd_port=PORT, economics_dir=data / "economics")
            if case == "x6e3" or "stock" in case:
                if case == "x1-stock":
                    world.start(ServerProc("mcp_erp", data, ["--blob-dir", str(world.blobs), "--db", str(world.erp)]))
                args = ["--db", str(world.harness), "--blob-dir", str(world.blobs), "--config", str(ROOT / "config"),
                        "--economics-dir", str(world.economics_dir), "--mail-db", str(world.mail)]
                url = world.start(FixedPortServerProc("amberd.cli", data, args, env={"AMBER_TOKEN": token}, port=PORT))
            else:
                world.start_specialists()
                world.start_extra_servers()
                url = world.start_amberd()
            log("MCP endpoint", {"url": url, "bearer": "<redacted>", "connectors": world.urls})
            async with httpx2.AsyncClient(headers={"Authorization": f"Bearer {token}"}, timeout=60) as http:
                async with Client(streamable_http_client(url, http_client=http)) as client:
                    await asyncio.wait_for(handler(client, world, case), timeout=1100)
    finally:
        ports()


if __name__ == "__main__":
    case = sys.argv[1]
    data = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else ROOT / "var" / "audit-w25" / case
    handler = {"x1": x1, "x2": x2, "x3": x3, "x4": x4, "x5": x5, "x6e3": stock}[case if case == "x6e3" else case[:2]]
    asyncio.run(run(case, data, handler))
