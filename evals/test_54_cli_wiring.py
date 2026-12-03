"""#54: amberd's own lifecycle wires the Gmail store, specialist registry, notifications and the dispatch-layer budget guard.

Real code under test: ``amberd.cli.serve`` (the function ``amberd serve`` runs) IN-PROCESS on a free port with real HTTP
(``cli._serve_http`` -> ``build_api`` + ``mount_api`` + ``identity_auth_from_env`` + ``uvicorn``), a real ``Engine``/SQLite,
real ``mcp-erp`` / ``mcp-email`` / ``mcp-schedule`` / ``mcp-schedule-risk`` subprocesses, the real ``GmailRuntime`` sync
loop and the real remote-Gmail-MCP client (``mcp_gmail.remote_client``) talking to the local mock remote Streamable-HTTP
Gmail server (``mcp_gmail.mock_gmail_mcp``). No Google, no model, no real mail.

Gmail proof flow: ``chase_late_submittals`` with ``await_replies`` (the job flow that natively consumes an inbound
``vendor_email``): vendor reply -> mock remote Gmail MCP -> ``GmailRuntime`` sync -> correlation -> outbox -> engine external
event -> ``submittals.replies`` -> cited finding -> approval ticket -> ONE ERP ``update_submittal`` through the ledger.

The send side is real too: ``OutboundMirror`` (installed on the engine's email connector by ``cli``) mirrors each COMMITTED
chaser's Message-ID, recipients, job and project into the Gmail store, so correlation works purely from the real send.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import shutil
import socket
import sqlite3
import sys
import time
from contextlib import ExitStack
from pathlib import Path
from typing import Any

import httpx2
import pytest
import uvicorn
import yaml
from mcp import Client

import amberd.cli as cli
from amberd.identity.models import Role
from amberd.identity.store import IdentityStore

from amber_harness.budget_guard import MODEL_SERVERS, BudgetExceeded, guard_model_endpoints
from amber_harness.outbound import _call
from mcp_gmail.correlate import OutboundRecord
from mcp_gmail.mock_gmail import MockGmail, make_email
from mcp_gmail.mock_gmail_mcp import MockGmailMcp
from mcp_gmail.oauth import TokenCipher
from mcp_gmail.remote_client import SealedCredentials
from mcp_gmail.store import GmailStore
from mcp_notifications.notifier import NotificationLog

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_connectors_harness import ROOT, ServerProc, call, rows  # noqa: E402
from test_job2_late_submittals_e2e import AMBERD, GOAL, mail_rows, start_job  # noqa: E402
from test_r1_reply_loop import ReplyWorld, erp_ledger, erp_log, node_done, submit_window  # noqa: E402
from test_wave2_procurement_e2e import approve, ticket, until_state  # noqa: E402

pytestmark = [pytest.mark.anyio]
OPS = "ops-a@amber.example"
ENV_KEYS = ("AMBER_GMAIL_DB", "AMBER_GMAIL_TOKEN_KEY", "AMBER_GMAIL_MCP_ENDPOINTS", "AMBER_GMAIL_SYNC_SECONDS",
            "AMBER_GMAIL_CORRELATION_SECRET", "AMBER_NOTIFICATIONS_DB", "AMBER_IDENTITY_DB", "AMBER_TOKEN",
            "AMBER_ALLOW_STATIC_TOKEN", "AMBER_VAULT_KEYS", "AMBER_ADAPTIVE_PLANNER", "AMBER_CATALOG_PLANNER",
            "AMBER_LLM_PROVIDERS", "ANTHROPIC_API_KEY", "OPENAI_API_KEY")


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch):
    for k in ENV_KEYS:
        monkeypatch.delenv(k, raising=False)


# ============================================================================================ in-process amberd
class Amberd:
    """``cli.serve`` on a free port. Start it AFTER any mock server (they build uvicorn servers too): amberd's own
    uvicorn.Server is identified by its port, never by order."""

    def __init__(self, tmp: Path, monkeypatch, *, servers_urls: dict[str, str] | None = None) -> None:
        self.tmp = tmp
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        self.base = f"http://127.0.0.1:{self.port}"
        config = tmp / "config"
        (config / "templates").mkdir(parents=True)
        for f in (ROOT / "config/templates").iterdir():
            shutil.copy(f, config / "templates" / f.name)
        shutil.copy(ROOT / "config/pricing.yaml", config / "pricing.yaml")
        servers = yaml.safe_load((ROOT / "config/servers.yaml").read_text())
        for row in servers["servers"]:
            if row["server"] in (servers_urls or {}):
                row.update(url=servers_urls[row["server"]], enabled=True)
        (config / "servers.yaml").write_text(yaml.safe_dump(servers))
        self.ns = argparse.Namespace(db=str(tmp / "harness.db"), blob_dir=str(tmp / "blobs"), mail_db=str(tmp / "mail.db"),
                                     erp_db=None, eval_fixtures=False, config=str(config), host="127.0.0.1", port=self.port,
                                     transport="http", economics_dir=str(tmp / "economics"), retry_base_seconds=0.02,
                                     clock_file=None)
        self.servers: list[uvicorn.Server] = []
        outer = self

        class Capturing(uvicorn.Server):
            def __init__(self, config: uvicorn.Config, *a: Any, **k: Any) -> None:
                super().__init__(config, *a, **k)
                if config.port == outer.port:
                    outer.servers.append(self)

        monkeypatch.setattr(uvicorn, "Server", Capturing)
        self.task: asyncio.Task | None = None

    async def up(self) -> Amberd:
        self.task = asyncio.create_task(cli.serve(self.ns))
        for _ in range(400):
            if self.task.done():
                self.task.result()
            if self.servers and self.servers[0].started:
                return self
            await asyncio.sleep(0.05)
        raise TimeoutError("amberd did not start")

    async def stop(self) -> None:
        for s in self.servers:
            s.should_exit = True
        await asyncio.wait_for(self.task, 40)

    def http(self, key: str | None = None, project: str | None = None) -> httpx2.AsyncClient:
        h = {"Authorization": f"Bearer {key}"} if key else {}
        if project:
            h["X-Amber-Project"] = project
        return httpx2.AsyncClient(base_url=self.base, headers=h, timeout=30)


async def eventually(fn, *, timeout: float = 30.0, what: str = "condition"):
    deadline = time.monotonic() + timeout
    last: Any = None
    while time.monotonic() < deadline:
        last = await fn()
        if last:
            return last
        await asyncio.sleep(0.15)
    raise AssertionError(f"timed out waiting for {what}: last={last!r}")


def gmail_env(monkeypatch, tmp: Path, mcp: MockGmailMcp, key: bytes, *, db: str = "gmail.db") -> Path:
    path = tmp / db
    monkeypatch.setenv("AMBER_GMAIL_DB", str(path))
    monkeypatch.setenv("AMBER_GMAIL_TOKEN_KEY", key.decode())
    monkeypatch.setenv("AMBER_GMAIL_MCP_ENDPOINTS", f"{mcp.url_v1},{mcp.url_v1self}")
    monkeypatch.setenv("AMBER_GMAIL_SYNC_SECONDS", "0.2")
    return path


def connect_mailbox(path: Path, key: bytes, gmail: MockGmail, mcp: MockGmailMcp, *, project: str, tenant: str = "t1") -> str:
    store = GmailStore(path)
    try:
        creds = SealedCredentials(store, TokenCipher(key))
        return creds.register(tenant_id=tenant, project_id=project, mailbox_address=OPS, access_token=gmail.issue_access_token(OPS),
                              endpoints=(mcp.url_v1, mcp.url_v1self))
    finally:
        store.close()


def grows(path: Path, sql: str, *a: Any) -> list[tuple]:
    c = sqlite3.connect(path)
    try:
        return [tuple(r) for r in c.execute(sql, a).fetchall()]
    finally:
        c.close()


# ===================================================================== owner proof 2: vendor reply -> ERP, on the real path
async def test_vendor_reply_through_remote_gmail_mcp_updates_the_erp_only_after_approval(tmp_path, monkeypatch):
    with ExitStack() as cleanup:
        world = ReplyWorld(tmp_path, cleanup)
        world.start_servers()
        gmail = MockGmail()
        mcp = MockGmailMcp(gmail).start()
        cleanup.callback(mcp.stop)
        key = TokenCipher.generate_key()
        gpath = gmail_env(monkeypatch, tmp_path, mcp, key)
        connect_mailbox(gpath, key, gmail, mcp, project="default")  # unmapped jobs are project "default"
        notif = tmp_path / "notifications.db"
        monkeypatch.setenv("AMBER_NOTIFICATIONS_DB", str(notif))
        amberd = Amberd(tmp_path, monkeypatch, servers_urls=world.urls)
        await amberd.up()
        mcp_url = amberd.base + "/mcp"
        try:
            async with Client(mcp_url) as c, Client(world.urls["mcp-erp"]) as erp:
                va = next(v for v in (await call(erp, "mcp-erp", "list_vendors", {"prequalified_only": True}))["result"]["vendors"]
                          if v["vendor_id"] == "V-A")
                job = (await start_job(c, request_id="cli-wiring-gmail-1", overrides={**GOAL}))["job_id"]
                await submit_window(c, job, await_replies=True)
                await approve(c, await ticket(c, world, job, "Approve 5 submittal follow-up"))
                await node_done(world, job, "chase")
                chase = world.node_output(job, "chase")
                chaser = next(s for s in chase["sent"] if s["party"] == "V-A")
                chaser_id, a = chaser["message_id"], chaser["submittal_ids"][0]
                assert va["rfq_email"] in chaser["to_addrs"]

                # ---- the REAL send was mirrored into the Gmail store by amberd itself (no seeding in this test)
                assert grows(gpath, "SELECT message_id, job_id, project_id FROM outbound WHERE message_id=?", chaser_id) == [(chaser_id, job, "default")]
                assert len(grows(gpath, "SELECT message_id FROM outbound")) == len(chase["sent"]) == 5
                assert grows(gpath, "SELECT address FROM vendors WHERE address=?", va["rfq_email"].lower()) == [(va["rfq_email"].lower(),)]

                before_erp, before_mail = erp_log(world), len(mail_rows(world))
                assert erp_ledger(world) == []
                body = f"Hello,\n{a} has been submitted today.\nRegards, V-A"
                gmail.deliver(OPS, make_email(frm=va["rfq_email"], to=[OPS], subject="Re: submittal follow-up", body=body,
                                              message_id="<reply-gmail-1@v-a.example>", in_reply_to=chaser_id))
                t = await ticket(c, world, job, "Approve 1 submittal log update")

                # ---- ingestion became cited job evidence, and the wait advanced
                msg = grows(gpath, "SELECT disposition, job_id, reason FROM messages")
                assert msg == [("CORRELATED", job, None)], msg
                assert grows(gpath, "SELECT status FROM event_outbox") == [("DELIVERED",)]
                [ev] = [e for (pl,) in rows(world.harness, "SELECT payload FROM event_log WHERE job_id=? AND event_type='EXTERNAL_EVENT_RECEIVED'", job)
                        if (e := json.loads(pl))["event_kind"] == "vendor_email"]
                assert ev["event_kind"] == "vendor_email" and ev["dedupe_key"] == "email:<reply-gmail-1@v-a.example>"
                assert ev["payload"]["in_reply_to"] == chaser_id and ev["payload"]["source"] == "gmail"
                arts = rows(world.harness, "SELECT kind, source_ref FROM artifacts WHERE job_id=? AND kind='SOURCE_EMAIL' AND source_ref LIKE 'gmail:%'", job)
                assert len(arts) == 1, "the raw Gmail message must be a job artifact"
                assert rows(world.harness, "SELECT status FROM dag_nodes WHERE job_id=? AND node_id='replies'", job) == [("SUCCEEDED",)]
                [(diff,)] = rows(world.harness, "SELECT proposed_diff FROM hitl_requests WHERE hitl_id=?", t["hitl_id"])
                packet = json.loads(diff)
                [finding] = [f for f in packet["findings"] if f["submittal_id"] == a]
                cit = finding["citation"]
                assert finding["kind"] == "SUBMITTED" and cit["message_id"] == "<reply-gmail-1@v-a.example>"
                lo, hi = cit["span"]
                assert body[lo:hi].strip() == cit["quote"] and a in cit["quote"]
                raw = GmailStore(gpath).get_blob(grows(gpath, "SELECT raw_sha256 FROM messages")[0][0])
                assert cit["quote"].encode() in raw, "the cited span must be text of the preserved raw message"
                [eff] = packet["effects"]
                assert (eff["connector"], eff["action"], eff["args"]["submittal_id"]) == ("erp", "update_submittal", a)
                assert eff["args"]["patch"]["status"] == "SUBMITTED" and eff["args"]["patch"]["last_activity_at"] == ev["payload"]["received_at"]

                # ---- ZERO provider writes before approval: ERP rows, ledger, receipts, mail
                assert erp_log(world) == before_erp and erp_ledger(world) == []
                assert rows(world.harness, "SELECT COUNT(*) FROM dispatch_receipts WHERE effect_node_id='log_update'") == [(0,)]
                assert len(mail_rows(world)) == before_mail

                # ---- health is truthful while this runs
                async with amberd.http() as h:
                    health = (await h.get("/api/workspace/connections/health")).json()
                    assert health["status"] == "ok" and health["gmail"]["status"] == "ok", health
                    assert health["gmail"]["mailboxes"][0]["health"] == "ok" and health["gmail"]["runtime"]["running"]
                    assert health["specialists"]["mcp-gmail"]["routable"] and health["specialists"]["mcp-erp"]["routable"]
                    assert (await h.get("/api/workspace/sources")).json()["sources"]["gmail_sync"] == "live"

                # ---- approve: exactly ONE write, visible in ERP row, ledger, receipt
                await approve(c, t)
                await until_state(c, job, lambda s: s["status"] == "SUCCEEDED", world=world)
                after = {r[0]: r for r in erp_log(world)}
                old = {r[0]: r for r in before_erp}
                assert after[a][1] == "SUBMITTED" and after[a][3] == ev["payload"]["received_at"]
                assert {k: v for k, v in after.items() if k != a} == {k: v for k, v in old.items() if k != a}
                assert erp_ledger(world) == [("update_submittal", "COMMIT", "COMMITTED", a)]
                assert rows(world.harness, "SELECT r.status, l.status FROM dispatch_receipts r JOIN idempotency_ledger l"
                                           " ON l.idem_key=r.consumed_idem_key AND l.request_hash=r.request_hash"
                                           " WHERE r.effect_node_id='log_update'") == [("CONSUMED", "COMMITTED")]
                assert len(mail_rows(world)) == before_mail
                assert grows(gpath, "SELECT COUNT(*) FROM messages") == [(1,)]
                # a reply to an unknown Message-ID is never applied to a job: an authorized vendor's is buffered, a stranger's
                # (here even replying to a REAL chaser id) is quarantined
                gmail.deliver(OPS, make_email(frm=va["rfq_email"], to=[OPS], subject="Re: ?", body=f"{a} will be submitted by 2027-04-01",
                                              message_id="<reply-gmail-2@v-a.example>", in_reply_to="<never-sent@amber.local>"))
                gmail.deliver(OPS, make_email(frm="stranger@elsewhere.example", to=[OPS], subject="Re: chaser", body=f"{a} submitted",
                                              message_id="<reply-gmail-3@elsewhere.example>", in_reply_to=chaser_id))

                async def two_more():
                    r = grows(gpath, "SELECT provider_message_id, disposition, job_id FROM messages WHERE message_id IN (?,?) ORDER BY message_id",
                              "<reply-gmail-2@v-a.example>", "<reply-gmail-3@elsewhere.example>")
                    return r if len(r) == 2 else None
                got = await eventually(two_more, what="two uncorrelatable replies ingested")
                assert [(d, j) for _, d, j in got] == [("BUFFERED", None), ("QUARANTINED", None)], got
                assert grows(gpath, "SELECT COUNT(*) FROM event_outbox WHERE status='PENDING'") == [(0,)]
                assert erp_ledger(world) == [("update_submittal", "COMMIT", "COMMITTED", a)]
        finally:
            await amberd.stop()
        # clean shutdown: no orphaned sync task or thread left in this process
        assert not [t for t in asyncio.all_tasks() if t.get_name() == "gmail-sync" and not t.done()]


# ======================================================================================= health: errors are errors
async def test_health_reports_error_when_the_gmail_mcp_server_is_down_and_recovers_to_ok_never_stale_green(tmp_path, monkeypatch):
    gmail = MockGmail()
    mcp = MockGmailMcp(gmail).start()
    key = TokenCipher.generate_key()
    gpath = gmail_env(monkeypatch, tmp_path, mcp, key)
    connect_mailbox(gpath, key, gmail, mcp, project="default")
    amberd = Amberd(tmp_path, monkeypatch)
    await amberd.up()
    try:
        async with amberd.http() as h:
            async def health():
                return (await h.get("/api/workspace/connections/health")).json()

            ok = await eventually(lambda: _ok_after_pass(health), what="first successful sync pass")
            assert ok["gmail"]["mailboxes"][0]["last_sync_at"] and ok["source"] == "registry"
            mcp.stop()  # the remote Gmail MCP server goes away
            bad = await eventually(lambda: _error(health), what="error health after the server went down")
            box = bad["gmail"]["mailboxes"][0]
            assert bad["status"] == "error" and box["status"] == "SYNC_ERROR" and box["health"] == "error" and box["last_error"]
            assert any(al["code"] == "SYNC_ERROR" for al in box["alerts"]) and bad["gmail"]["errors"]
            assert (await h.get("/api/workspace/sources")).json()["sources"]["gmail_sync"] == "error"
            assert bad["specialists"]["mcp-gmail"]["routable"] is True, "the loop itself is alive; the error is the mailbox's"
            # the store row is the same truth the MCP tool reports
            assert grows(gpath, "SELECT status FROM connections") == [("SYNC_ERROR",)]
            mcp2 = MockGmailMcp(gmail).start()  # a new server on new ports: point the mailbox back at a live endpoint
            try:
                monkeypatch.setenv("AMBER_GMAIL_MCP_ENDPOINTS", f"{mcp2.url_v1},{mcp2.url_v1self}")  # read at each pass
                back = await eventually(lambda: _ok_after_pass(health), what="recovery to ok")
                assert back["gmail"]["mailboxes"][0]["last_error"] is None
            finally:
                mcp2.stop()
    finally:
        await amberd.stop()


async def _ok_after_pass(health):
    h = await health()
    g = h.get("gmail")
    return h if g and g["status"] == "ok" and g["runtime"]["passes"] >= 1 and g["mailboxes"] and g["mailboxes"][0]["last_sync_at"] else None


async def _error(health):
    h = await health()
    return h if h["status"] == "error" and h["gmail"]["status"] == "error" else None


async def test_health_is_unavailable_only_when_nothing_is_configured(tmp_path, monkeypatch):
    amberd = Amberd(tmp_path, monkeypatch)  # no Gmail, every outbound server disabled
    await amberd.up()
    try:
        async with amberd.http() as h:
            r = (await h.get("/api/workspace/connections/health")).json()
            assert r["source"] == "unavailable" and r["specialists"] == {}
            src = (await h.get("/api/workspace/sources")).json()["sources"]
            assert src["connection_health"] == "unavailable" and src["gmail_sync"] == "unavailable"
    finally:
        await amberd.stop()


async def test_gmail_configured_without_a_token_key_reports_error_not_unavailable(tmp_path, monkeypatch):
    monkeypatch.setenv("AMBER_GMAIL_DB", str(tmp_path / "gmail.db"))
    amberd = Amberd(tmp_path, monkeypatch)
    await amberd.up()
    try:
        async with amberd.http() as h:
            async def err():
                r = (await h.get("/api/workspace/connections/health")).json()
                return r if r.get("gmail", {}).get("status") == "error" and r["gmail"]["runtime"]["passes"] >= 1 else None
            bad = await eventually(err, what="config error surfaced")
            assert "AMBER_GMAIL_TOKEN_KEY" in bad["gmail"]["errors"][0]
            assert bad["source"] != "unavailable"
    finally:
        await amberd.stop()


# ============================================================================================== notifications
async def test_notifications_return_the_persisted_rows_when_configured(tmp_path, monkeypatch):
    path = tmp_path / "notifications.db"
    monkeypatch.setenv("AMBER_NOTIFICATIONS_DB", str(path))
    amberd = Amberd(tmp_path, monkeypatch)
    await amberd.up()
    try:
        async with amberd.http() as h:
            empty = (await h.get("/api/workspace/notifications")).json()
            assert empty["source"] == "live" and empty["items"] == []  # the log exists (created at boot), nothing recorded yet
            log = NotificationLog(path)
            log.claim("job_n1:AWAITING_APPROVAL:1", "slack")
            log.finish("job_n1:AWAITING_APPROVAL:1", "SENT", ref="1700000000.000100")
            log.close()
            got = (await h.get("/api/workspace/notifications")).json()
            assert got["source"] == "live" and [(i["job_id"], i["event"], i["channel"], i["state"], i["ref"]) for i in got["items"]] == [
                ("job_n1", "AWAITING_APPROVAL", "slack", "SENT", "1700000000.000100")]
            assert (await h.get("/api/workspace/sources")).json()["sources"]["notifications"] == "live"
    finally:
        await amberd.stop()


async def test_notifications_are_unavailable_when_not_configured(tmp_path, monkeypatch):
    amberd = Amberd(tmp_path, monkeypatch)
    await amberd.up()
    try:
        async with amberd.http() as h:
            assert (await h.get("/api/workspace/notifications")).json()["source"] == "unavailable"
    finally:
        await amberd.stop()


# ============================================================================== quarantine under IdentityAuth
async def test_quarantine_assign_works_under_identity_auth_scoped_to_the_project(tmp_path, monkeypatch):
    gmail = MockGmail()
    mcp = MockGmailMcp(gmail).start()
    key = TokenCipher.generate_key()
    gpath = gmail_env(monkeypatch, tmp_path, mcp, key)
    ids = IdentityStore(str(tmp_path / "identity.db"))
    ids.create_tenant("Acme", "tA")
    ids.create_project("tA", "Alpha", "pAlpha")
    ids.create_project("tA", "Beta", "pBeta")
    pm_a = ids.issue_api_key("tA", (u := ids.create_user("tA", "ann", "ann@x.example")))
    ids.grant("tA", u, "pAlpha", Role.PROJECT_MANAGER)
    pm_b = ids.issue_api_key("tA", (u2 := ids.create_user("tA", "bob", "bob@x.example")))
    ids.grant("tA", u2, "pBeta", Role.PROJECT_MANAGER)
    adm = ids.issue_api_key("tA", (u3 := ids.create_user("tA", "root", "root@x.example")))
    ids.grant("tA", u3, "pAlpha", Role.ADMIN)
    monkeypatch.setenv("AMBER_IDENTITY_DB", str(tmp_path / "identity.db"))
    connect_mailbox(gpath, key, gmail, mcp, project="pAlpha", tenant="tA")
    gs = GmailStore(gpath)
    gs.record_outbound(OutboundRecord("<rfq-q@amber.example>", "job_q", "pAlpha", ("vendor@acme.example",), None))
    gs.close()
    gmail.deliver(OPS, make_email(frm="stranger@elsewhere.example", to=[OPS], subject="hello", body="who are you",
                                  message_id="<stranger-1@elsewhere.example>"))
    amberd = Amberd(tmp_path, monkeypatch)
    await amberd.up()
    try:
        async with amberd.http(pm_a, "pAlpha") as a, amberd.http(pm_b, "pBeta") as b, amberd.http(adm, "pAlpha") as root:
            async def open_q():
                r = (await a.get("/api/workspace/quarantine")).json()
                return r["items"] if r.get("items") else None
            [q] = await eventually(open_q, what="quarantined message")
            assert q["reason"] == "UNKNOWN_SENDER" and q["project_id"] == "pAlpha"
            qid = q["quarantine_id"]
            # another project's PM cannot touch it (and nothing changes)
            denied = await b.post(f"/api/workspace/quarantine/{qid}/assign", json={"job_id": "job_q"})
            assert denied.status_code in (403, 404), denied.text
            assert grows(gpath, "SELECT status FROM quarantine") == [("OPEN",)]
            # the owning project's PM can: this was a 404 before quarantine_project was wired
            ok = await a.post(f"/api/workspace/quarantine/{qid}/assign", json={"job_id": "job_q", "reviewer": "forged"})
            assert ok.status_code == 200, ok.text
            [(status, job_id, who)] = grows(gpath, "SELECT status, assigned_job_id, resolved_by FROM quarantine")
            assert (status, job_id) == ("ASSIGNED", "job_q") and who != "forged", "reviewer is forced to the authenticated actor"
            # job_q is not an engine job, so the assigned event cannot be delivered: that must show as an error, not green
            async def undeliverable():
                r = (await root.get("/api/workspace/connections/health")).json()
                return r if "gmail" in r and r["gmail"]["status"] == "error" and r["gmail"]["runtime"]["undeliverable_events"] else None
            bad = await eventually(undeliverable, what="undeliverable event reported")
            assert grows(gpath, "SELECT status FROM event_outbox") == [("PENDING",)] and bad["status"] == "error"
            assert (await a.get("/api/workspace/connections/health")).status_code == 403, "registry health is admin-only"
    finally:
        await amberd.stop()
        mcp.stop()


# =========================================================================================== budget at dispatch
async def test_no_model_using_specialist_is_dispatched_once_the_budget_is_spent_whatever_the_node_type(tmp_path):
    from held_out.support import World
    from test_54_planner_budgets import UsageEndpoint

    class Bypass:
        """A node type nobody listed in MODEL_NODE_TYPES that still calls a model-using specialist."""

        node_type, version, side_effecting = "test.unlisted_model_node", "0", False

        def __init__(self, endpoints):
            self.endpoints = endpoints

        async def run(self, ctx, params):
            return (await _call(ctx, self.endpoints, params["server"], params["tool"], {}))["result"]

    w = World(tmp_path)
    try:
        for s in MODEL_SERVERS:
            w.endpoints[s] = UsageEndpoint(s, {"check_compliance": {"ok": True}, "extract_quote": {"ok": True}, "level_bids": {"ok": True}},
                                           cost=0.5)
        w.endpoints["mcp-schedule-risk"] = UsageEndpoint("mcp-schedule-risk", {"critical_path": {"ok": True}}, cost=0.0)
        assert sorted(guard_model_endpoints(w.engine, w.endpoints)) == sorted(MODEL_SERVERS)
        assert guard_model_endpoints(w.engine, w.endpoints) == [], "idempotent"
        w.engine.handlers["test.unlisted_model_node"] = Bypass(w.endpoints)
        await w.engine.start()
        job, _ = await w.engine.create_job(goal_text="x", client_request_id="req-54-dispatch-1", max_usd=0.4,
                                           goal_spec={"job_type": "generic", "objective": "x"})
        await w.engine.submit_plan(job, {"nodes": [
            {"id": "n1", "type": "test.unlisted_model_node", "params": {"server": "mcp-spec-compliance", "tool": "check_compliance"}},
            {"id": "n2", "type": "test.unlisted_model_node", "params": {"server": "mcp-bid-leveler", "tool": "extract_quote"}},
            {"id": "n3", "type": "test.unlisted_model_node", "params": {"server": "mcp-schedule-risk", "tool": "critical_path"}}],
            "edges": [["n1", "n2"], ["n2", "n3"]]})
        await w.engine.run_until_quiescent()
        c = sqlite3.connect(tmp_path / "harness.db")
        try:
            st = dict(c.execute("SELECT node_id, status FROM dag_nodes WHERE job_id=?", (job,)).fetchall())
            err = c.execute("SELECT last_error FROM dag_nodes WHERE job_id=? AND node_id='n2'", (job,)).fetchone()[0]
        finally:
            c.close()
        assert st["n1"] == "SUCCEEDED" and st["n2"] == "FAILED", st  # n1 ran (budget not spent), its usage spent it
        assert "BUDGET_EXCEEDED (JOB_BUDGET)" in err
        assert len(w.endpoints["mcp-spec-compliance"].calls) == 1 and w.endpoints["mcp-bid-leveler"].calls == [], \
            "the unlisted node type reached a model-using server after the budget was spent"
        # a non-model server is never blocked by the dispatch guard
        job2, _ = await w.engine.create_job(goal_text="y", client_request_id="req-54-dispatch-2", max_usd=0.4,
                                            goal_spec={"job_type": "generic", "objective": "y"})
        await w.engine.budget_guard.check_dispatch("mcp-schedule-risk")
        with pytest.raises(BudgetExceeded):  # model server with no bound job: fail closed, no call
            await w.engine.budget_guard.check_dispatch("mcp-bid-leveler")
        assert job2 != job
    finally:
        await w.close()


# ============================================================================================ mcp-erp lifecycle flag
async def test_demo_lifecycle_flag_enables_the_po_lifecycle_tools_and_default_is_unchanged(tmp_path):
    sys.path.insert(0, str(ROOT / "scripts"))
    import demo as demo_mod
    from amber_harness.mcp_pool import McpEndpoint
    from mcp_erp.seed import seed_database

    for enabled in (False, True):
        sub = tmp_path / f"lc{int(enabled)}"
        sub.mkdir()
        seed_database(sub / "erp.db")
        with ExitStack() as cleanup:
            world = demo_mod.DemoWorld(sub, cleanup, None)
            world.enable_lifecycle = enabled
            url = world.start(ServerProc("mcp_erp", sub, ["--blob-dir", str(sub / "blobs"), "--db", str(sub / "erp.db")]))
            ep = McpEndpoint("mcp-erp", url)
            try:
                hashes = await ep.pin()
            finally:
                await ep.close()
            assert ("amend_po" in hashes and "issue_po" in hashes) is enabled, sorted(hashes)
    assert "--enable-lifecycle" in (ROOT / "scripts/demo.py").read_text() and not [
        a for a in demo_mod.DemoWorld.__dict__ if a == "enable_lifecycle" and demo_mod.DemoWorld.enable_lifecycle]


# ======================================================================================== outbound mirror behaviour
async def test_outbound_mirror_is_idempotent_and_never_breaks_or_resends_the_email(tmp_path):
    class Inner:
        name = "email"

        def __init__(self):
            self.acts = 0

        async def act(self, action, args, *, idempotency_key, mode):
            self.acts += 1
            return {"message_id": "<m1@amber.local>", "external_ref": "<m1@amber.local>", "thread_id": "t1", "status": "SENT"}

        async def lookup(self, action, *, idempotency_key):
            return {"message_id": "<m2@amber.local>", "external_ref": "<m2@amber.local>", "status": "SENT"}

    class Store:
        path = str(tmp_path / "harness.db")

        async def read(self, fn):
            class C:
                def execute(self, *a):
                    class R:
                        def fetchone(self):
                            return ["job_1"]
                    return R()
            return fn(C())

    class Eng:
        store = Store()
        connectors: dict = {}

    good = cli.OutboundMirror(Inner(), Eng(), str(tmp_path / "g.db"), {})
    args = {"to_addrs": ["Rfq@V-A.example"], "cc_addrs": ["pm@gc.example"]}
    r1 = await good.act("send_rfq", args, idempotency_key="k1", mode="COMMIT")
    r2 = await good.act("send_rfq", args, idempotency_key="k1", mode="COMMIT")  # a retry of the same key
    assert r1 == r2 and good.failures == []
    assert grows(tmp_path / "g.db", "SELECT message_id, job_id, project_id, thread_id FROM outbound") == [("<m1@amber.local>", "job_1", "default", "t1")]
    assert sorted(a for (a,) in grows(tmp_path / "g.db", "SELECT address FROM vendors")) == ["pm@gc.example", "rfq@v-a.example"]
    await good.act("send_rfq", args, idempotency_key="k2", mode="DRAFT")  # drafts are not sends
    assert len(grows(tmp_path / "g.db", "SELECT 1 FROM outbound")) == 1

    broken_dir = tmp_path / "is_a_dir"
    broken_dir.mkdir()
    inner = Inner()
    bad = cli.OutboundMirror(inner, Eng(), str(broken_dir), {})
    res = await bad.act("send_rfq", args, idempotency_key="k3", mode="COMMIT")
    assert res["status"] == "SENT" and inner.acts == 1 and len(bad.failures) == 1, "a mirror failure must not fail or re-send the email"
    await bad.lookup("send_rfq", idempotency_key="k4")
    assert len(bad.failures) == 2 and "recipients are unknown" in bad.failures[1]["error"]
