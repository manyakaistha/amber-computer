#!/usr/bin/env python
"""Run a connected, synthetic, simulated-days procurement resilience demonstration.

This driver uses the same development-world launcher and scripted approvals as seed_alpha.
It kills the daemon twice: once inside an in-flight send (provider accepted, ledger not yet committed)
and once while work is parked. It also replays a duplicate vendor email and a superseded approval.
It sends no real messages. Output is retained in a new directory; no API/model key is used.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import secrets
import sqlite3
import sys
import tempfile
from contextlib import ExitStack
from pathlib import Path
from urllib.parse import urlparse

import yaml
from amber_connectors_sdk.proc import HARD_KILL_RETURNCODE, hard_kill
from amber_harness.clock import advance_clock_file
from amber_harness.proof_export import build_proof, write_proof

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "evals"))
from demo import amberd_client  # noqa: E402
from seed_alpha import SeedWorld, approve, receive, start_job, submit_context, ticket, until_state  # noqa: E402
from test_wave2_procurement_e2e import AMBERD, call  # noqa: E402


REMINDER_NODE = "remind:V-B"


class ResilienceWorld(SeedWorld):
    chaos: str | None = None  # AMBER_CHAOS_KILL for the next daemon start only

    def make_amberd(self):
        proc = super().make_amberd()
        if self.chaos:
            proc.env = {**proc.env, "AMBER_CHAOS_KILL": self.chaos}
        return proc

    def start(self, proc):
        if proc.module == "mcp_bid_leveler":
            self.leveler = proc
        if proc.module == "amberd.cli":
            config = self.path / "config" / "servers.yaml"
            data = yaml.safe_load(config.read_text())
            row = next(r for r in data["servers"] if r["server"] == "mcp-bid-leveler")
            row.update(failure_threshold=1, breaker_seconds=3)
            config.write_text(yaml.safe_dump(data))
        return super().start(proc)


def rows(path, sql, *args):
    with sqlite3.connect(path, timeout=15) as conn:
        return conn.execute(sql, args).fetchall()


def record(steps, message):
    steps.append(message)
    print(message, flush=True)


def outbound(world):
    return rows(world.mail, "SELECT count(*) FROM mail_messages WHERE direction='OUTBOUND'")[0][0]


def check(value, message):
    if not value:
        raise RuntimeError(message)


async def wait_title(client, world, job, prefix):
    state = await until_state(client, job, lambda s: any(t["title"].startswith(prefix) for t in s["open_hitl"]), world=world)
    return next(t for t in state["open_hitl"] if t["title"].startswith(prefix))


async def drive(world, token, steps):
    world.chaos = f"after_send@{REMINDER_NODE}"
    url = world.start_amberd()
    world.amberd_port = urlparse(url).port
    async with amberd_client(url, token) as client:
        job = await start_job(client, request_id="reliability-demo")
        await submit_context(client, job)
        await approve(client, await ticket(client, world, job, "Approve RFQs"))
        await until_state(client, job, lambda s: s["node_counts"].get("WAITING", 0) >= 4, world=world)
        check(rows(world.mail, "SELECT count(*) FROM mail_messages WHERE direction='OUTBOUND'") == [(4,)], "expected four RFQs")
        record(steps, "Day 0: four sandbox RFQs sent after scripted approval; quotes awaited.")
        for vendor, name in (("V-A", "email_VA_quote.eml"), ("V-C", "email_VC_quote.eml"), ("V-D", "email_VD_nobid.eml")):
            await receive(client, job, vendor, name, **({"disposition": "NO_BID"} if vendor == "V-D" else {}))
        advance_clock_file(world.clock_file, days=3)
        reminder = await wait_title(client, world, job, "Approve reminder to V-B")
        check(outbound(world) == 4, "reminder sent before approval")
        record(steps, "Day 3: vendor silence produced a reminder approval ticket; nothing was sent before approval.")
        try:
            await approve(client, reminder)
        except Exception:  # noqa: BLE001 - the daemon may die before it answers; the persisted rows decide
            pass
    daemon = world.amberd_proc.proc
    check(daemon.wait(30) == HARD_KILL_RETURNCODE, "daemon did not die inside the reminder send")
    check(outbound(world) == 5, "the provider did not record the in-flight reminder")
    check(rows(world.harness, "SELECT status FROM idempotency_ledger WHERE job_id=? AND node_id=?", job, REMINDER_NODE) == [("PREPARED",)],
          "ledger committed the reminder before the crash")
    record(steps, "Crash 1 (in flight): the daemon was SIGKILLed after the mail provider accepted the reminder and before the ledger commit.")
    world.chaos = None
    world.restart_amberd()
    async with amberd_client(url, token) as client:
        await until_state(client, job, lambda s: any(w[0] == "await_quote_2:V-B" and w[1] == "OPEN" for w in rows(world.harness, "SELECT node_id,status FROM waits WHERE job_id=?", job)), world=world)
        check(outbound(world) == 5, "reminder was resent after restart")
        via = [json.loads(p)["via"] for (p,) in rows(world.harness, "SELECT payload FROM event_log WHERE job_id=? AND node_id=? AND event_type='SIDE_EFFECT_COMMITTED'", job, REMINDER_NODE)]
        check(via == ["reconcile"], f"reminder was not adopted by reconciliation: {via}")
        check(rows(world.harness, "SELECT status FROM idempotency_ledger WHERE job_id=? AND node_id=?", job, REMINDER_NODE) == [("COMMITTED",)], "reminder ledger row not committed")
        record(steps, "Restart 1: reconciliation found the delivered reminder by its idempotency key and committed it; still exactly one reminder.")
        advance_clock_file(world.clock_file, days=2)
        escalation = await wait_title(client, world, job, "Vendor silent: V-B")
        check(outbound(world) == 5, "unexpected additional mail")
        record(steps, "Day 5: vendor silence opened an escalation; no extra email was sent.")
        await call(client, AMBERD, "resolve_hitl_approval", {"hitl_id": escalation["hitl_id"], "decision_nonce": escalation["decision_nonce"], "decision": "approve", "option_id": "keep_waiting", "resolved_by": "script:reliability-demo"})
        await receive(client, job, "V-B", "email_VB_quote.eml")
        old = await ticket(client, world, job, "Approve V-C Rev A")
        advance_clock_file(world.clock_file, days=1)
        hard_kill(world.leveler.proc.pid)
        check(world.leveler.proc.wait(10) == HARD_KILL_RETURNCODE, "specialist hard kill failed")
        world.leveler.log.close()
        await receive(client, job, "V-B", "email_VB_revB.eml", rev="B")
        await wait_title(client, world, job, "Specialist unavailable: mcp-bid-leveler")
        check(rows(world.harness, "SELECT status FROM hitl_requests WHERE hitl_id=?", old["hitl_id"]) == [("SUPERSEDED",)], "old award was not superseded")
        check(rows(world.erp, "SELECT count(*) FROM purchase_orders") == [(0,)], "PO created during outage")
        record(steps, "Day 6: revision superseded the prior award; the stopped bid-leveler opened an outage ticket and parked work.")
        await call(client, AMBERD, "resolve_hitl_approval", {"hitl_id": old["hitl_id"], "decision_nonce": old["decision_nonce"], "decision": "approve", "resolved_by": "script:reliability-demo"}, error="STALE_NONCE")
        check(rows(world.harness, "SELECT status FROM hitl_requests WHERE hitl_id=?", old["hitl_id"]) == [("SUPERSEDED",)], "stale approval changed the ticket")
        check(rows(world.erp, "SELECT count(*) FROM purchase_orders") == [(0,)], "stale approval created a PO")
        record(steps, "Replaying the superseded Rev A approval was refused (STALE_NONCE); no PO was created.")
        events = rows(world.harness, "SELECT count(*) FROM event_log WHERE job_id=?", job)
        duplicate = await receive(client, job, "V-B", "email_VB_quote.eml")
        check(duplicate.get("duplicate") is True, f"redelivered email was not recognised as a duplicate: {duplicate}")
        check(rows(world.harness, "SELECT count(*) FROM event_log WHERE job_id=?", job) == events, "duplicate email changed the event log")
        record(steps, "A late redelivery of the original V-B quote email was absorbed as a duplicate; the event log did not change.")
    daemon = world.amberd_proc.proc
    hard_kill(daemon.pid)
    check(daemon.wait(10) == HARD_KILL_RETURNCODE, "daemon hard kill failed")
    record(steps, "Daemon killed at the parked outage boundary; persisted files retained.")
    world.leveler.start()
    world.restart_amberd()
    await asyncio.sleep(3.2)
    async with amberd_client(url, token) as client:
        state = await until_state(client, job, lambda s: any(t["title"].startswith("Specialist unavailable: mcp-bid-leveler") for t in s["open_hitl"]), world=world)
        for blocker in state["open_hitl"]:
            if blocker["title"].startswith("Specialist unavailable: mcp-bid-leveler"):
                await approve(client, blocker)
        current = await ticket(client, world, job, "Approve V-B Rev B")
        record(steps, "After restart, scripted acknowledgement of the recovered specialist led to a fresh Rev B award ticket.")
        await approve(client, current)
        await until_state(client, job, lambda s: s["status"] == "SUCCEEDED", world=world)
    result = rows(world.erp, "SELECT vendor_id,amount_usd,status FROM purchase_orders")
    check(result == [("V-B", 1294350, "DRAFT")], f"unexpected purchase orders: {result}")
    proof = build_proof(world.harness, job, mail_db=world.mail, erp_db=world.erp)
    for name in ("repeated_logical_sends", "committed_effects_without_consumed_receipt", "committed_effects_without_provider_row", "provider_rows_without_ledger_row"):
        check(proof["checks"][name] == 0, f"proof check failed: {name}")
    write_proof(proof, world.path / "proof")
    record(steps, "Restart: scripted award approval produced one V-B draft PO; proof checks show no duplicate logical sends or receipt/provider mismatches.")
    return job


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dir", help="new or empty output directory; default creates a unique temporary directory")
    args = parser.parse_args()
    path = Path(args.dir).resolve() if args.dir else Path(tempfile.mkdtemp(prefix="amber-reliability-"))
    if path.exists() and any(path.iterdir()):
        parser.error(f"output directory is not empty: {path}")
    path.mkdir(parents=True, exist_ok=True)
    for key in list(os.environ):
        if key.startswith("AMBER_") or key in ("ANTHROPIC_API_KEY", "OPENAI_API_KEY", "GROQ_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"):
            os.environ.pop(key)
    token = secrets.token_urlsafe(24)
    steps = []
    result = {"status": "FAILED", "mode": "synthetic fixtures, sandbox services, deterministic replay, scripted approvals", "steps": steps}
    try:
        with ExitStack() as cleanup:
            world = ResilienceWorld(path, cleanup, token, economics_dir=path / "economics")
            world.clock_file = path / "clock.json"
            world.clock_file.write_text('{"offset_seconds": 0}')
            world.start_specialists()
            world.start_extra_servers()
            result["job_id"] = asyncio.run(drive(world, token, steps))
        result["status"] = "PASSED"
    except Exception as exc:
        result["error"] = f"{type(exc).__name__}: {exc}"
    (path / "scenario.json").write_text(json.dumps(result, indent=2) + "\n")
    (path / "scenario.md").write_text("# Reliability demonstration\n\n" + result["mode"] + "\n\n" + "\n".join(f"- {s}" for s in steps) + "\n\nStatus: " + result["status"] + ("\n\nError: " + result["error"] if "error" in result else "") + "\n")
    print(json.dumps({"output_dir": str(path), **result}, indent=2))
    return 0 if result["status"] == "PASSED" else 1


if __name__ == "__main__":
    raise SystemExit(main())
