"""One command that proves Amber's email server works against REAL mailboxes (or, with ``--dry-run``, a local real server).

    uv run --all-packages python scripts/verify_live_mail.py \\
        --agent-account-file ~/secrets/agent.acct --vendor-account-file ~/secrets/vendor.acct --out-dir <fresh dir>
    uv run --all-packages python scripts/verify_live_mail.py --dry-run          # local TLS SMTP/IMAP server, no network

Credentials are read ONLY from the account files named on the command line (key=value: host/imap_host/smtp_host, user,
password, ...; see docs/production/LIVE_MAIL.md). They are never taken from argv values or the environment and never
printed; the run ends by scanning every artifact it wrote for the passwords.

Flow (mailbox A = Amber's agent mailbox, B = the "vendor"):
  1. mcp-email (a real subprocess, ``--account-file A``) sends an RFQ A -> B under an idempotency key;
  2. the server is SIGKILLed by its own chaos hook right after the SMTP server accepted the message (before the journal
     could record it); it restarts; the reconcile probe must find the message in A's Sent folder and record it, no resend;
  3. B (this script, over B's SMTP) replies with a quote attachment from fixtures/rendered/;
  4. Amber's inbound poll on A receives the reply exactly once, even when polled twice and across a restart.
Output: ``live_mail_report.json`` + ``live_mail_report.md`` in ``--out-dir``. Exit 0 only if every check passed.
"""
from __future__ import annotations

import argparse
import asyncio
import email
import email.policy
import hashlib
import json
import os
import smtplib
import sqlite3
import subprocess
import sys
import tempfile
import time
import uuid
from collections.abc import Callable
from contextlib import closing
from dataclasses import dataclass, field
from datetime import UTC, datetime
from email.message import EmailMessage
from email.utils import format_datetime
from pathlib import Path
from typing import Any

import httpx2
from amber_connectors_sdk.blobs import BlobStore
from amber_connectors_sdk.proc import HARD_KILL_RETURNCODE
from mcp import Client
from mcp.client.streamable_http import streamable_http_client
from mcp_email.live import LiveAccount, LiveMailbox

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = ROOT / "fixtures" / "rendered" / "quote_VB_revB.pdf"
sys.path.insert(0, str(Path(__file__).resolve().parent))
from _mail_ports import free_port  # noqa: E402


@dataclass
class Check:
    id: str
    name: str
    proves: str
    ok: bool = False
    detail: str = ""
    ms: int = 0
    data: dict[str, Any] = field(default_factory=dict)


class Run:
    def __init__(self, out: Path, secrets: list[str]) -> None:
        self.out, self.secrets = out, [s for s in secrets if s]
        self.checks: list[Check] = []
        self.ids: dict[str, Any] = {}
        self.counts: dict[str, Any] = {}

    def check(self, cid: str, name: str, proves: str, fn: Callable[[], tuple[bool, str, dict[str, Any]]]) -> Check:
        c, t0 = Check(cid, name, proves), time.monotonic()
        try:
            c.ok, c.detail, c.data = fn()
        except Exception as e:  # noqa: BLE001 - the report must say what failed, minus anything secret-bearing
            c.ok, c.detail = False, f"{type(e).__name__}: {self.scrub(str(e))[:300]}"
        c.ms = int((time.monotonic() - t0) * 1000)
        self.checks.append(c)
        sys.stderr.write(f"[{'PASS' if c.ok else 'FAIL'}] {cid} {name} ({c.ms} ms) {self.scrub(c.detail)}\n")
        return c

    def scrub(self, s: str) -> str:
        for sec in self.secrets:
            s = s.replace(sec, "***")
        return s


# ------------------------------------------------------------------------------------------------ mailbox observers
def observer(acct: LiveAccount, scratch: Path) -> LiveMailbox:
    """A LiveMailbox used only for its IMAP login/Sent-folder discovery; its journal lives in a scratch dir."""
    scratch.mkdir(parents=True, exist_ok=True)
    return LiveMailbox(acct, scratch / "observer.live.db", blobs=BlobStore(scratch / "blobs"))


def count_key(mb: LiveMailbox, folder: str | None, key: str) -> int:
    """Messages in ``folder`` (None = the Sent folder) whose real X-Amber-Key header equals ``key``."""
    im = mb._imap()
    try:
        name = folder or mb._sent_folder(im)
        typ, _ = im.select('"' + name.replace('"', '\\"') + '"', readonly=True)
        if typ != "OK":
            raise ConnectionError(f"cannot open {name}")
        typ, data = im.uid("SEARCH", "HEADER", "X-Amber-Key", f'"{key}"')
        n = 0
        for uid in (data[0] or b"").split():
            typ, parts = im.uid("FETCH", uid.decode(), "(BODY.PEEK[HEADER.FIELDS (X-AMBER-KEY MESSAGE-ID)])")
            raw = b"".join(p[1] for p in parts if isinstance(p, tuple))
            if email.message_from_bytes(raw).get("X-Amber-Key", "").strip() == key:
                n += 1
        return n
    finally:
        try:
            im.logout()
        except Exception:  # noqa: BLE001
            pass


def header_in(mb: LiveMailbox, folder: str, key: str, name: str) -> str | None:
    im = mb._imap()
    try:
        im.select('"' + folder + '"', readonly=True)
        typ, data = im.uid("SEARCH", "HEADER", "X-Amber-Key", f'"{key}"')
        for uid in (data[0] or b"").split():
            typ, parts = im.uid("FETCH", uid.decode(), f"(BODY.PEEK[HEADER.FIELDS ({name.upper()})])")
            raw = b"".join(p[1] for p in parts if isinstance(p, tuple))
            v = email.message_from_bytes(raw).get(name)
            if v:
                return v.strip()
        return None
    finally:
        try:
            im.logout()
        except Exception:  # noqa: BLE001
            pass


def wait_for(fn: Callable[[], Any], want: Callable[[Any], bool], timeout: float, every: float = 2.0) -> Any:
    end, v = time.monotonic() + timeout, None
    while True:
        v = fn()
        if want(v) or time.monotonic() >= end:
            return v
        time.sleep(every)


# ------------------------------------------------------------------------------------------------ the server under test
class Server:
    def __init__(self, run: Run, work: Path, port: int, account_file: Path, erp: Path, chaos: Path, tag: str) -> None:
        self.run, self.port, self.tag = run, port, tag
        self.log_path = work / f"mcp_email_{tag}.stderr.log"
        self.cmd = [sys.executable, "-m", "mcp_email", "serve", "--db", str(work / "mail.db"), "--erp-db", str(erp),
                    "--blob-dir", str(work / "blobs"), "--chaos-file", str(chaos), "--account-file", str(account_file), "--allow-chaos-with-live",
                    "--port", str(port)]
        self.proc: subprocess.Popen[bytes] | None = None

    def start(self) -> None:
        env = {k: v for k in ("PATH", "HOME", "LANG", "TMPDIR", "SYSTEMROOT") if (v := os.environ.get(k))}
        self.proc = subprocess.Popen(self.cmd, stdout=subprocess.DEVNULL, stderr=self.log_path.open("wb"), env=env)
        end = time.monotonic() + 40
        import socket
        while time.monotonic() < end:
            if self.proc.poll() is not None:
                raise RuntimeError(f"mcp_email exited early (rc={self.proc.returncode}); see {self.log_path.name}")
            with socket.socket() as s:
                s.settimeout(0.5)
                if s.connect_ex(("127.0.0.1", self.port)) == 0:
                    return
            time.sleep(0.25)
        raise RuntimeError("mcp_email did not open its port in 40 s")

    def stop(self) -> None:
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(10)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait(10)

    async def call(self, tool: str, args: dict[str, Any]) -> dict[str, Any]:
        h = httpx2.AsyncClient(timeout=60)
        async with Client(streamable_http_client(f"http://127.0.0.1:{self.port}/mcp", http_client=h)) as c:
            r = await c.call_tool(tool, args)
            return dict(r.structured_content or {})

    def rpc(self, tool: str, args: dict[str, Any]) -> dict[str, Any]:
        return asyncio.run(self.call(tool, args))


def drain(s: Server, since: str | None = None) -> tuple[list[dict[str, Any]], str | None]:
    """Every inbound message after ``since``, following next_cursor page by page (a page is at most 200 messages)."""
    out: list[dict[str, Any]] = []
    cur = since
    while True:
        r = s.rpc("list_inbound", {"limit": 200, **({"since_cursor": cur} if cur else {})}).get("result", {})
        msgs = r.get("messages", [])
        if not msgs:
            return out, cur
        out += msgs
        cur = r["next_cursor"]


def journal(work: Path) -> sqlite3.Connection:
    c = sqlite3.connect(work / "mail.live.db", timeout=10)
    c.row_factory = sqlite3.Row
    return c


# ------------------------------------------------------------------------------------------------ main flow
def execute(a: argparse.Namespace) -> int:
    out = Path(a.out_dir) if a.out_dir else Path(tempfile.mkdtemp(prefix="amber-live-mail-"))
    out.mkdir(parents=True, exist_ok=True)
    work = out / "state"
    work.mkdir(exist_ok=True)
    sim = None
    if a.dry_run:
        from live_mail_sim import SimMailServer
        agent_u, vendor_u = "agent@amber-agent.invalid", "quotes@meridian-vendor.invalid"
        sim = SimMailServer({agent_u: "pw-" + uuid.uuid4().hex, vendor_u: "pw-" + uuid.uuid4().hex}).start()
        agent_f = sim.write_account_file(agent_u, out / "account_agent.dryrun")
        vendor_f = sim.write_account_file(vendor_u, out / "account_vendor.dryrun")
    else:
        agent_f, vendor_f = Path(a.agent_account_file), Path(a.vendor_account_file)
    try:
        return _flow(a, out, work, sim, agent_f, vendor_f)
    finally:
        if sim:
            sim.stop()


def _flow(a: argparse.Namespace, out: Path, work: Path, sim: Any, agent_f: Path, vendor_f: Path) -> int:
    A, B = LiveAccount.from_file(agent_f), LiveAccount.from_file(vendor_f)
    run = Run(out, [A.password, B.password])
    run_id = uuid.uuid4().hex[:12]
    key = hashlib.sha256(f"amber-live-mail-verify|{run_id}".encode()).hexdigest()
    run.ids.update({"run_id": run_id, "idempotency_key": key})
    mode = "dry-run (local TLS SMTP/IMAP server)" if a.dry_run else "LIVE (real mailboxes)"
    started = datetime.now(UTC)
    obs_a, obs_b = observer(A, work / "obs_a"), observer(B, work / "obs_b")

    # the recipient guard stays in the path: B's address is the ACTIVE prequalified ERP vendor V-B
    from mcp_erp.seed import seed_database
    erp = work / "erp.db"
    seed_database(erp)
    with closing(sqlite3.connect(erp)) as c:
        c.execute("UPDATE vendors SET rfq_email=? WHERE vendor_id='V-B'", (B.from_addr,))
        c.commit()
    chaos = work / "chaos.json"
    chaos.write_text(json.dumps({"kill_after_smtp_accept": 1}))
    port = free_port()
    ports = {"mcp_email": port}
    run.ids["ports"] = ports
    args = {"idempotency_key": key, "to_addrs": [B.from_addr], "subject": f"RFQ SWG-480V-DC02 live-mail check {run_id}",
            "body_text": f"SYNTHETIC RFQ for the live-mail check {run_id}. Please quote.", "mode": "COMMIT"}
    s1 = Server(run, work, port, agent_f, erp, chaos, "1")
    servers = [s1]
    st: dict[str, Any] = {}

    def c_accounts() -> tuple[bool, str, dict]:
        for label, acct in (("agent A", A), ("vendor B", B)):
            if not acct.password or not acct.user:
                return False, f"{label}: missing user/password", {}
        same = A.user.lower() == B.user.lower()
        return (not same), f"A={A.user} B={B.user} (distinct mailboxes: {not same}); TLS only, ports imap/smtp " \
                           f"A={A.imap_port}/{A.smtp_port} B={B.imap_port}/{B.smtp_port}", {}

    run.check("C01", "accounts_loaded", "both account files parse; the two mailboxes differ; implicit-TLS ports", c_accounts)

    def c_login() -> tuple[bool, str, dict]:
        res = {}
        for label, acct, mb in (("A", A, obs_a), ("B", B, obs_b)):
            im = mb._imap()
            folder = mb._sent_folder(im)
            im.logout()
            with smtplib.SMTP_SSL(acct.smtp_host, acct.smtp_port, timeout=acct.timeout, context=acct.tls_context()) as s:
                s.login(acct.user, acct.password)
            res[label] = {"sent_folder": folder}
        return True, f"IMAP+SMTP TLS login ok for A and B; Sent folders {res}", res

    run.check("C02", "tls_login_and_sent_folder_discovery", "certificates verify, app passwords work for IMAP and SMTP, "
              "the Sent folder is found by its \\Sent special-use flag", c_login)

    def c_baseline() -> tuple[bool, str, dict]:
        b, s = count_key(obs_b, "INBOX", key), count_key(obs_a, None, key)
        return b == 0 and s == 0, f"before send: B inbox={b}, A Sent={s} for this run's key", {"b_inbox": b, "a_sent": s}

    run.check("C03", "clean_baseline", "the run's unique key is not already in either mailbox", c_baseline)

    def c_guard() -> tuple[bool, str, dict]:
        s1.start()
        before = len(sim.data_transactions) if sim else None
        env = s1.rpc("send_email", {**args, "idempotency_key": hashlib.sha256(b"guard" + run_id.encode()).hexdigest(),
                                    "to_addrs": ["stranger@not-in-erp.invalid"]})
        refused = env.get("status") == "ERROR" and env["error"]["code"] == "INVALID_INPUT"
        after = len(sim.data_transactions) if sim else None
        ok = refused and before == after
        return ok, f"non-ERP recipient -> {env.get('error', {}).get('code')}; SMTP DATA count {before}->{after}", {}

    run.check("C04", "recipient_guard_blocks_non_vendor", "the ERP recipient guard still sits in front of the live path; "
              "nothing reaches SMTP", c_guard)

    def c_kill() -> tuple[bool, str, dict]:
        t0 = time.monotonic()
        try:
            env = s1.rpc("send_email", args)
            died = False
            detail = f"send returned {env.get('status')} (server survived)"
        except Exception as e:  # noqa: BLE001 - expected: the connection drops when the server SIGKILLs itself
            died = True
            detail = f"call failed as expected ({type(e).__name__})"
        rc = None
        try:
            rc = s1.proc.wait(20) if s1.proc else None
        except subprocess.TimeoutExpired:
            pass
        st["kill_ms"] = int((time.monotonic() - t0) * 1000)
        ok = died and rc == HARD_KILL_RETURNCODE
        return ok, f"{detail}; server returncode={rc} (SIGKILL={HARD_KILL_RETURNCODE}) after {st['kill_ms']} ms", {"returncode": rc}

    run.check("C05", "server_killed_after_smtp_accept", "the process died by its own SIGKILL after the SMTP 250 and before "
              "the journal recorded it (chaos hook kill_after_smtp_accept)", c_kill)

    def c_journal() -> tuple[bool, str, dict]:
        with closing(journal(work)) as j:
            row = j.execute("SELECT state, evidence, message_id, thread_id FROM sends WHERE idem_key=?", (key,)).fetchone()
        st["message_id"], st["thread_id"] = row["message_id"], row["thread_id"]
        run.ids["rfq_message_id"] = row["message_id"]
        ok = row["state"] == "SUBMITTING" and row["evidence"] is None
        w = f"; SMTP DATA transactions at the server: {len(sim.data_transactions)}" if sim else ""
        return ok, f"journal row state={row['state']} evidence={row['evidence']} (must be SUBMITTING/None){w}", {}

    run.check("C06", "journal_not_sent_at_restart", "the crash window is real: the provider accepted the message but "
              "Amber's journal did not say SENT", c_journal)

    s2 = Server(run, work, port, agent_f, erp, chaos, "2")
    servers.append(s2)

    def c_reconcile() -> tuple[bool, str, dict]:
        s2.start()
        n_before = len(sim.data_transactions) if sim else None
        t0, attempts, rr = time.monotonic(), 0, {}
        # Replay the SAME key first (the worst case for a resend bug), polling while the provider's Sent folder catches up.
        while True:
            attempts += 1
            replay = s2.rpc("send_email", args)
            if replay.get("status") == "OK":  # ALREADY_SENT (expected) or SENT (a resend bug): stop either way
                rr = replay["result"]
                break
            if time.monotonic() - t0 > a.timeout:  # still SEND_OUTCOME_UNKNOWN: no evidence appeared in time
                break
            time.sleep(0 if a.dry_run else 2)
        to_evidence_ms = int((time.monotonic() - t0) * 1000)
        lk = s2.rpc("lookup_send", {"idempotency_key": key}).get("result", {})
        with closing(journal(work)) as j:
            row = j.execute("SELECT state, evidence FROM sends WHERE idem_key=?", (key,)).fetchone()
        n_after = len(sim.data_transactions) if sim else None
        ok = (rr.get("status") == "ALREADY_SENT" and rr.get("message_id") == st["message_id"]
              and lk.get("found") is True and lk.get("message_id") == st["message_id"] and row["state"] == "SENT"
              and str(row["evidence"]).startswith("imap_sent_search:") and n_before == n_after)
        d = {"replay_status": rr.get("status"), "lookup": lk, "journal_state": row["state"], "evidence": row["evidence"],
             "probe_attempts": attempts, "ms_to_evidence": to_evidence_ms}
        return ok, (f"replay of the same key -> {rr.get('status')} after {attempts} attempt(s)/{to_evidence_ms} ms; "
                    f"lookup_send found={lk.get('found')}; journal {row['state']} via {row['evidence']}; "
                    f"SMTP DATA count {n_before}->{n_after}"), d

    run.check("C07", "reconcile_finds_sent_message_without_resend", "after the crash the Sent-folder probe records the message "
              "(IMAP UID SEARCH by Message-ID / X-Amber-Key) and a replay of the same key (issued FIRST) is answered ALREADY_SENT, "
              "not sent again", c_reconcile)

    def c_one_copy() -> tuple[bool, str, dict]:
        b = wait_for(lambda: count_key(obs_b, "INBOX", key), lambda n: n >= 1, a.timeout)
        time.sleep(0 if a.dry_run else 5)  # live: give a duplicate time to show itself
        b = count_key(obs_b, "INBOX", key)
        s = count_key(obs_a, None, key)
        run.counts.update({"b_inbox_copies": b, "a_sent_copies": s})
        extra = f"; SMTP DATA transactions for the RFQ key: {sum(1 for t in sim.data_transactions if t['x_amber_key'] == key)}" if sim else ""
        ok = b == 1 and s == 1 and (not sim or sum(1 for t in sim.data_transactions if t["x_amber_key"] == key) == 1)
        return ok, f"B inbox copies={b} (must be 1), A Sent copies={s} (must be 1){extra}", {"b": b, "s": s}

    run.check("C08", "vendor_inbox_has_exactly_one_rfq", "the crash + reconcile + replay produced exactly ONE delivered "
              "message (counted in B's real INBOX)", c_one_copy)

    def c_mid() -> tuple[bool, str, dict]:
        got = header_in(obs_b, "INBOX", key, "Message-ID")
        st["b_seen_mid"] = got
        return got == st["message_id"], f"Message-ID in B's copy {got!r} vs journal {st['message_id']!r}", {"seen": got}

    run.check("C09", "message_id_preserved_by_provider", "the provider kept Amber's Message-ID, so Message-ID is a valid "
              "idempotency key for this mailbox (unverified for Gmail until a live run says so)", c_mid)

    reply_id = f"<amber-vendor-reply-{run_id}@{B.domain()}>"
    quote = FIXTURE.read_bytes()
    run.ids["reply_message_id"] = reply_id

    def c_reply() -> tuple[bool, str, dict]:
        m = EmailMessage(policy=email.policy.SMTP)
        m["From"], m["To"] = B.from_addr, A.from_addr
        m["Subject"] = f"RE: RFQ SWG-480V-DC02 live-mail check {run_id}"
        m["Message-ID"], m["Date"] = reply_id, format_datetime(datetime.now(UTC))
        m["In-Reply-To"] = m["References"] = st.get("b_seen_mid") or st["message_id"]  # what B actually received
        m.set_content(f"SYNTHETIC quote reply for run {run_id}. Lump sum per attached quote.")
        m.add_attachment(quote, maintype="application", subtype="pdf", filename="quote_VB_revB.pdf")
        try:
            with smtplib.SMTP_SSL(B.smtp_host, B.smtp_port, timeout=B.timeout, context=B.tls_context()) as s:
                s.login(B.user, B.password)
                s.send_message(m)
        except smtplib.SMTPAuthenticationError:
            raise RuntimeError("vendor SMTP login refused") from None
        return True, f"vendor B sent {reply_id} ({len(quote)} B attachment) over B's SMTP", {"attachment_bytes": len(quote)}

    run.check("C10", "vendor_reply_sent", "the 'vendor' mailbox answers the RFQ with a quote attachment", c_reply)

    def c_inbound() -> tuple[bool, str, dict]:
        def poll() -> tuple[list[dict[str, Any]], str | None]:
            return drain(s2)
        first, cur = wait_for(poll, lambda r: any(m["message_id"] == reply_id for m in r[0]), a.timeout)
        hits = [m for m in first if m["message_id"] == reply_id]
        second, _ = poll()  # polled twice: a full re-read from the start
        hits2 = [m for m in second if m["message_id"] == reply_id]
        third, _ = drain(s2, cur)
        st["reply"] = hits[0] if hits else None
        run.counts.update({"inbound_reply_poll1": len(hits), "inbound_reply_poll2": len(hits2),
                           "inbound_new_after_cursor": len(third), "inbound_total_messages_in_A": len(second)})
        ok = (len(hits) == 1 and len(hits2) == 1 and len(third) == 0
              and bool(hits) and hits[0]["in_reply_to"] == (st.get("b_seen_mid") or st["message_id"])
              and hits[0]["thread_id"] == st["thread_id"])
        return ok, (f"reply seen {len(hits)}x then {len(hits2)}x on two full polls (must be 1 and 1; A holds {len(second)} "
                    f"message(s)); new after cursor {len(third)} (must be 0); thread/in_reply_to correlate to the RFQ: "
                    f"{bool(hits) and hits[0]['thread_id'] == st['thread_id']}"), {}

    run.check("C11", "inbound_exactly_once_when_polled_twice", "UID high-water mark + Message-ID dedupe: the reply is "
              "stored once however often the mailbox is polled", c_inbound)

    def c_attach() -> tuple[bool, str, dict]:
        aid = st["reply"]["eml_artifact_id"]
        raw = BlobStore(work / "blobs").get(aid)
        msg = email.message_from_bytes(raw, policy=email.policy.default)
        atts = [p for p in msg.iter_attachments()]
        sha = hashlib.sha256(atts[0].get_content()).hexdigest() if atts else None
        want = hashlib.sha256(quote).hexdigest()
        return sha == want, f"stored .eml has {len(atts)} attachment(s); sha256 {str(sha)[:16]} vs fixture {want[:16]}", {}

    run.check("C12", "quote_attachment_roundtrip", "the stored .eml blob carries the vendor's attachment byte-for-byte", c_attach)

    def c_restart() -> tuple[bool, str, dict]:
        with closing(journal(work)) as j:
            h0 = dict(j.execute("SELECT uidvalidity, last_uid FROM hwm WHERE folder='INBOX'").fetchone())
        s2.stop()
        s3 = Server(run, work, port, agent_f, erp, chaos, "3")
        servers.append(s3)
        s3.start()
        msgs, _ = drain(s3)
        hits = [m for m in msgs if m["message_id"] == reply_id]
        with closing(journal(work)) as j:
            h1 = dict(j.execute("SELECT uidvalidity, last_uid FROM hwm WHERE folder='INBOX'").fetchone())
            n_rows = j.execute("SELECT count(*) FROM inbound WHERE message_id=?", (reply_id,)).fetchone()[0]
        st["s3"] = s3
        run.counts["inbound_reply_after_restart"] = len(hits)
        return (len(hits) == 1 and n_rows == 1 and h0 == h1), f"after restart: reply x{len(hits)}, rows={n_rows}, hwm {h0}->{h1}", {}

    run.check("C13", "restart_keeps_high_water_mark", "UID high-water mark and dedupe survive a server restart", c_restart)

    if sim:
        def c_sim() -> tuple[bool, str, dict]:
            flags = [sorted(m.flags) for m in sim.boxes[A.user]["INBOX"].msgs]
            total = len(sim.data_transactions)
            ok = total == 2 and sim.auth_failures == 0 and all("\\Seen" not in f for f in flags)
            return ok, (f"SMTP DATA transactions total={total} (RFQ x1 + vendor reply x1); auth failures="
                        f"{sim.auth_failures}; A's INBOX flags={flags} (polling must not mark mail read)"), {}
        run.check("C14", "server_side_witness", "[dry-run only] the SMTP server saw exactly 2 DATA transactions and the "
                  "poll used BODY.PEEK (nothing marked \\Seen)", c_sim)

    s3 = st.get("s3")
    if s3:
        s3.stop()
    for s in servers:
        s.stop()

    def c_secrets() -> tuple[bool, str, dict]:
        blobs = [p for p in [*out.rglob("*.log"), *out.rglob("*.db"), *out.rglob("*.db-wal")] if p.is_file()]
        hay = [(p.name, p.read_bytes()) for p in blobs] + [("report", json.dumps(report_dict(run, mode, started)).encode())]
        leaks = [n for n, b in hay for s in run.secrets if s.encode() in b]
        return not leaks, f"scanned {len(hay)} artifacts (server logs, journal db, report) for both passwords; leaks={leaks}", {}

    run.check("C15", "no_credentials_in_artifacts", "neither password appears in any log, journal or report", c_secrets)

    rep = report_dict(run, mode, started)
    (out / "live_mail_report.json").write_text(json.dumps(rep, indent=2))
    (out / "live_mail_report.md").write_text(report_md(rep))
    sys.stderr.write(f"report: {out / 'live_mail_report.json'}\n")
    sys.stdout.write(f"{rep['verdict']} {sum(c['ok'] for c in rep['checks'])}/{len(rep['checks'])} checks; report in {out}\n")
    return 0 if rep["verdict"] == "PASS" else 1


def report_dict(run: Run, mode: str, started: datetime) -> dict[str, Any]:
    ok = all(c.ok for c in run.checks) and bool(run.checks)
    return {"verdict": "PASS" if ok else "FAIL", "mode": mode, "started": started.isoformat(timespec="seconds"),
            "finished": datetime.now(UTC).isoformat(timespec="seconds"), "ids": run.ids, "counts": run.counts,
            "checks": [{"id": c.id, "name": c.name, "ok": c.ok, "ms": c.ms, "proves": c.proves,
                        "detail": run.scrub(c.detail), "data": c.data} for c in run.checks]}


def report_md(r: dict[str, Any]) -> str:
    L = [f"# Amber live-mail verification: {r['verdict']}", "", f"- mode: {r['mode']}", f"- started: {r['started']}",
         f"- finished: {r['finished']}", f"- run id: `{r['ids'].get('run_id')}`",
         f"- RFQ Message-ID: `{r['ids'].get('rfq_message_id')}`", f"- reply Message-ID: `{r['ids'].get('reply_message_id')}`",
         f"- idempotency key: `{r['ids'].get('idempotency_key')}`", "", "## Counts", ""]
    L += [f"- {k}: {v}" for k, v in r["counts"].items()]
    L += ["", "## Checks", "", "| id | check | result | ms | detail |", "|---|---|---|---|---|"]
    for c in r["checks"]:
        L.append(f"| {c['id']} | {c['name']} | {'PASS' if c['ok'] else 'FAIL'} | {c['ms']} | {c['detail'].replace('|', '/')} |")
    L += ["", "## What each check proves", ""] + [f"- **{c['id']} {c['name']}**: {c['proves']}" for c in r["checks"]]
    return "\n".join(L) + "\n"


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--dry-run", action="store_true", help="use a local real TLS SMTP/IMAP server instead of real mailboxes")
    p.add_argument("--agent-account-file", help="mailbox A (Amber's agent mailbox): key=value file")
    p.add_argument("--vendor-account-file", help="mailbox B (the 'vendor'): key=value file")
    p.add_argument("--account-file", action="append", default=[],
                   help="alternative to the two flags above: give it twice, agent first then vendor")
    p.add_argument("--out-dir", help="where the report and state go (default: a fresh temp dir)")
    p.add_argument("--timeout", type=float, default=120.0, help="seconds to wait for real delivery (live mode)")
    a = p.parse_args(argv)
    if not a.dry_run:
        if len(a.account_file) == 2 and not (a.agent_account_file or a.vendor_account_file):
            a.agent_account_file, a.vendor_account_file = a.account_file
        if not (a.agent_account_file and a.vendor_account_file):
            p.error("live mode needs --agent-account-file and --vendor-account-file (or --account-file twice)")
    if a.dry_run:
        a.timeout = min(a.timeout, 30.0)
    return execute(a)


if __name__ == "__main__":
    sys.exit(main())
