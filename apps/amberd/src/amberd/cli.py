"""amberd: the one process that owns harness.db (inbound MCP server + scheduler).

    amberd serve --db var/harness.db --mail-db var/mail.db --config config --port 8700
    amberd serve --transport stdio ...      # Claude Desktop

All logging goes to stderr (E-47: stdout belongs to the stdio transport).
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import os
import sys
from collections.abc import Mapping
from pathlib import Path
from typing import Any

from amber_connectors_sdk.protocols import ConnectorUnavailable
from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_connectors_sdk.tools import ToolFailure
from amber_harness.budget_guard import guard_model_endpoints
from amber_harness.clock import FileClock
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.outbound import (
    PROCUREMENT_SERVERS, ContractMismatch, McpEndpoint, McpLedgeredConnector, McpScheduleConnector,
    endpoints_from_config, outbound_handlers,
)
from amber_harness.submittal_nodes import McpErpSubmittalConnector
from amber_harness.store import HarnessStore
from amber_harness.telemetry import Pricing
from amber_harness.templates import load_templates

from amberd.server import build_server, load_servers_cfg

log = logging.getLogger("amberd")


def standalone_mail(mail_db: str, erp_db: str | None, *, eval_fixtures: bool = False):
    """The standalone (no ``mcp-email`` endpoint) mail connector, behind the same ERP-directory recipient guard as the
    connected email server, fail-closed: with no ``erp_db`` every send is refused. ``eval_fixtures`` alone keeps the
    bare sandbox mail (its templates address ``.invalid`` placeholders) and is never the default (R-25)."""
    mail = SandboxMail(mail_db)
    if eval_fixtures and not erp_db:
        log.warning("amberd standalone mail is UNGUARDED: --eval-fixtures without --erp-db")
        return mail
    from mcp_email.guard import GuardedMail, RecipientPolicy  # one enforcement point with the connected server

    class _DenyAll(RecipientPolicy):
        def check(self, to_addrs: list[str]) -> list[str]:
            raise ToolFailure("INVALID_INPUT", "RECIPIENT_NOT_AN_ERP_VENDOR: standalone amberd has no --erp-db; "
                                               f"refusing to send to {to_addrs}")

    return GuardedMail(mail, RecipientPolicy(erp_db) if erp_db else _DenyAll(None))


def install_identity(engine: Engine, environ: Mapping[str, str] | None = None) -> Any:
    """#54: with ``AMBER_IDENTITY_DB`` set, give the engine its E1 authority (per-actor RBAC + stored mandates for revisions
    and deferred plans), the model-budget guard (project budget + job cap) and the mandate gate in front of the email
    connector (checked again at every dispatch). Returns the mandate gate; with no identity configured it does nothing and
    returns None, so the unconfigured behavior is unchanged."""
    env = os.environ if environ is None else environ
    if not env.get("AMBER_IDENTITY_DB"):
        return None
    from amber_harness.authority_adapter import IdentityAuthority
    from amber_harness.budget_guard import BudgetGuard
    from amber_harness.outbound import ApprovedMailConnector, mandate_gate_from_env

    from amberd.identity.budgets import Budgets

    gate = mandate_gate_from_env(env)
    store = gate.store

    def scope_of_job(job_id: str) -> tuple[str, str] | None:
        row = store.resource_scope("job", job_id)
        return None if row is None else (row["tenant_id"], row["project_id"])

    engine.authority = IdentityAuthority(store, gate.authorizer)
    engine.budget_guard = BudgetGuard(engine, project=Budgets(store), scope_of_job=scope_of_job)
    inner = engine.connectors.get("email")
    if inner is not None and not isinstance(inner, ApprovedMailConnector):
        engine.connectors["email"] = ApprovedMailConnector(inner, engine, gate)
    return gate


# ---------------------------------------------------------------------------------------------------- Gmail (E2 #36, #54)
class _EngineSink:
    """``mcp_gmail.sync.EventSink`` over the engine: a correlated reply becomes a ``vendor_email`` external event."""

    def __init__(self, engine: Engine) -> None:
        self.engine = engine

    async def submit(self, **ev: Any) -> Any:
        return await self.engine.submit_external_event(**ev)


class OutboundMirror:
    """Mirrors every COMMITTED vendor email into the Gmail store's ``outbound`` / ``vendors`` tables, so a reply is correlated
    to its job from the REAL send (Message-ID, recipients, job, project): no hand seeding.

    Installed OUTERMOST on ``engine.connectors["email"]`` (``install_gmail_mirror``). It runs AFTER the provider answered and is
    never on the send's critical path: a mirror failure (or a 10s stall) is logged, kept in ``failures`` (reported by Gmail
    health as an error) and never fails, delays beyond the bound, or re-sends the email. Idempotent: ``record_outbound`` is
    ``ON CONFLICT(message_id) DO NOTHING`` and ``upsert_vendor`` an upsert, so the same key replays to no duplicate rows.
    The recipients of an approved send are by construction ERP-directory parties (the recipient guard), so they become the
    project's authorized senders for correlation. A send recovered through ``lookup`` (crash between send and commit) carries no
    recipients: it is recorded as a failure, never guessed.
    """

    def __init__(self, inner: Any, engine: Engine, db: str, environ: Mapping[str, str]) -> None:
        self.inner, self.engine, self.db, self.env = inner, engine, db, environ
        self.name = getattr(inner, "name", "email")
        self.failures: list[dict[str, Any]] = []
        self.mirrored = 0
        self._id_store: Any = None
        self._workspace: Any = None

    def __getattr__(self, name: str) -> Any:  # probe / operator_release / anything else of the wrapped connector
        return getattr(self.inner, name)

    def _project(self, job_id: str) -> str:
        if self.env.get("AMBER_IDENTITY_DB"):
            if self._id_store is None:
                from amberd.identity.store import IdentityStore
                self._id_store = IdentityStore(self.env["AMBER_IDENTITY_DB"])
            with self._id_store.lock:
                row = self._id_store.resource_scope("job", job_id)
            if row is not None:
                return row["project_id"]
        from amberd.workspace_store import DEFAULT_PROJECT, WorkspaceStore, workspace_db_path

        if self._workspace is None:
            self._workspace = WorkspaceStore(workspace_db_path(self.engine.store.path))
        with self._workspace.lock:
            row = self._workspace.conn.execute("SELECT project_id FROM job_projects WHERE job_id=?", (job_id,)).fetchone()
        return row[0] if row else DEFAULT_PROJECT

    def _write(self, rec: Any, addresses: tuple[str, ...]) -> None:
        from mcp_gmail.store import GmailStore

        store = GmailStore(self.db)  # its own connection, in this worker thread
        try:
            with store.tx():
                store.record_outbound(rec)
                for a in addresses:
                    store.upsert_vendor(rec.project_id, a)
        finally:
            store.close()

    async def _mirror(self, args: dict[str, Any], key: str, result: dict[str, Any]) -> None:
        from mcp_gmail.correlate import OutboundRecord

        mid = result.get("external_ref") or result.get("message_id")
        if not mid:
            raise ValueError("the provider answered with no Message-ID")
        job = await self.engine.store.read(lambda c: (c.execute("SELECT job_id FROM idempotency_ledger WHERE idem_key=?", (key,)).fetchone() or [None])[0])
        if job is None:
            raise ValueError(f"no ledger row for key {key[:12]}")
        addrs = tuple(dict.fromkeys(a.lower() for a in [*args.get("to_addrs", ()), *args.get("cc_addrs", ())]))
        rec = OutboundRecord(str(mid), job, self._project(job), addrs, result.get("thread_id"))
        await asyncio.to_thread(self._write, rec, addrs)
        self.mirrored += 1

    def _fail(self, what: str, e: BaseException | str) -> None:
        msg = f"{what}: {e}"[:300]
        log.warning("gmail outbound mirror failed (the send is unaffected): %s", msg)
        self.failures.append({"error": msg})

    async def act(self, action: str, args: dict[str, Any], *, idempotency_key: str, mode: str) -> dict[str, Any]:
        result = await self.inner.act(action, args, idempotency_key=idempotency_key, mode=mode)
        if mode == "COMMIT" and result.get("status") != "DRAFTED":
            try:
                await asyncio.wait_for(self._mirror(args, idempotency_key, result), 10)
            except Exception as e:  # noqa: BLE001 - never fail or re-send a committed email because of the mirror
                self._fail(f"message {result.get('external_ref') or result.get('message_id')}", f"{type(e).__name__}: {e}")
        return result

    async def lookup(self, action: str, *, idempotency_key: str) -> dict[str, Any] | None:
        found = await self.inner.lookup(action, idempotency_key=idempotency_key)
        if found is not None:
            self._fail(f"message {found.get('external_ref') or found.get('message_id')}",
                       "recovered through lookup after a crash: its recipients are unknown, so a reply to it will be quarantined")
        return found


def install_gmail_mirror(engine: Engine, environ: Mapping[str, str] | None = None) -> OutboundMirror | None:
    """With ``AMBER_GMAIL_DB`` set, mirror committed vendor emails into the Gmail store. Idempotent; None when unconfigured."""
    env = os.environ if environ is None else environ
    if not env.get("AMBER_GMAIL_DB"):
        return None
    existing = getattr(engine, "gmail_mirror", None)
    if existing is not None:
        return existing
    inner = engine.connectors.get("email")
    if inner is None:
        return None
    engine.gmail_mirror = OutboundMirror(inner, engine, env["AMBER_GMAIL_DB"], env)  # type: ignore[attr-defined]
    engine.connectors["email"] = engine.gmail_mirror
    return engine.gmail_mirror


class GmailRuntime:
    """The durable Gmail store, its MCP tools, the specialist-registry probe and the background sync, all one lifecycle.

    Enabled by ``AMBER_GMAIL_DB`` (the sqlite file ``python -m mcp_gmail`` uses). ``AMBER_GMAIL_TOKEN_KEY`` (Fernet key) is
    needed for sync; ``AMBER_GMAIL_MCP_ENDPOINTS`` (comma list, default Google's remote Gmail MCP), ``AMBER_GMAIL_CORRELATION_SECRET``
    and ``AMBER_GMAIL_SYNC_SECONDS`` (default 30) tune it. No Google call happens unless a mailbox is connected.

    Threads: ``GmailStore`` is a plain sqlite connection, so the LOOP thread owns ``self.store`` (MCP tools, event dispatch,
    quarantine lookup) and every sync pass runs in a worker thread on its OWN store + ingestor, closed in that thread.
    """

    def __init__(self, db: str, engine: Engine | None, environ: Mapping[str, str], *, interval: float | None = None) -> None:
        from mcp_gmail.store import GmailStore
        from mcp_gmail.sync import MailboxIngestor

        self.db, self.engine, self.env = db, engine, environ
        self.interval = interval if interval is not None else float(environ.get("AMBER_GMAIL_SYNC_SECONDS", "30"))
        self.store = GmailStore(db)
        self.config_error: str | None = None
        try:
            self.ing = self._ingestor(self.store)
        except KeyError as e:
            self.config_error = f"{e.args[0]} is not set: the Gmail store is readable but no mailbox can be synced"
            self.ing = MailboxIngestor(self.store, None, None)  # type: ignore[arg-type]
        from mcp_gmail.server import build_server

        self.server = build_server(self.ing)
        self.running = False
        self.last_error: str | None = None
        self.last_pass_at: str | None = None
        self.last_dispatch: dict[str, Any] = {"delivered": 0, "failed": []}
        self.passes = 0
        self._task: asyncio.Task | None = None
        self._stop: asyncio.Event | None = None

    def _ingestor(self, store: Any) -> Any:
        from mcp_gmail.__main__ import _ingestor
        from mcp_gmail.transport import UrllibTransport

        return _ingestor(store, UrllibTransport())

    # ---- lookups used by IdentityAuth (loop thread)
    def quarantine_project(self, quarantine_id: str) -> str | None:
        try:
            qid = int(quarantine_id)
        except (TypeError, ValueError):
            return None
        row = self.store.c.execute("SELECT project_id FROM quarantine WHERE quarantine_id=?", (qid,)).fetchone()
        return None if row is None else row[0]

    # ---- one pass
    def _sync_pass(self) -> list[dict[str, Any]]:
        from mcp_gmail.oauth import iso, utcnow
        from mcp_gmail.store import GmailStore

        store = GmailStore(self.db)
        try:
            ing = self._ingestor(store)
            out = []
            for c in store.connections():
                mid = c["mailbox_id"]
                try:
                    rep = ing.sync_mailbox(mid)
                    out.append({"mailbox_id": mid, "ingested": rep.ingested, "skipped": rep.skipped, "error": rep.error})
                except Exception as e:  # noqa: BLE001 - one broken mailbox must not stop the others, and must show as an error
                    msg = f"{type(e).__name__}: {e}"[:300]
                    store.set_status(mid, "SYNC_ERROR", now=iso(utcnow()), error=msg, alert=("SYNC_ERROR", msg))
                    out.append({"mailbox_id": mid, "ingested": 0, "skipped": None, "error": msg})
            return out
        finally:
            store.close()

    async def once(self) -> None:
        from mcp_gmail.oauth import iso, utcnow

        try:
            if self.config_error is None:
                await asyncio.to_thread(self._sync_pass)
            if self.engine is not None:
                self.last_dispatch = await self.ing.dispatch_pending(_EngineSink(self.engine))
            self.last_error = self.config_error
        except Exception as e:  # noqa: BLE001 - the loop survives; the health endpoint reports it
            self.last_error = f"{type(e).__name__}: {e}"[:300]
            log.warning("gmail sync pass failed: %s", self.last_error)
        self.passes += 1
        self.last_pass_at = iso(utcnow())

    async def run(self, stop: asyncio.Event) -> None:
        self.running = True
        try:
            while not stop.is_set():
                await self.once()
                try:
                    await asyncio.wait_for(stop.wait(), self.interval)
                except TimeoutError:
                    pass
        finally:
            self.running = False

    def start(self) -> None:
        self._stop = asyncio.Event()
        self._task = asyncio.create_task(self.run(self._stop), name="gmail-sync")

    async def close(self) -> None:
        """Stop the loop, wait (bounded) for the in-flight pass, then close the store. No orphaned task."""
        if self._stop is not None:
            self._stop.set()
        if self._task is not None:
            try:
                await asyncio.wait_for(asyncio.shield(self._task), 30)
            except TimeoutError:
                self._task.cancel()
                await asyncio.gather(self._task, return_exceptions=True)
        self.store.close()

    def state(self) -> dict[str, Any]:
        """What the health endpoint reports about the runtime itself (the store reports the mailboxes)."""
        failed = list(self.last_dispatch.get("failed", []))
        mirror = getattr(self.engine, "gmail_mirror", None)
        mfail = list(mirror.failures) if mirror is not None else []
        err = self.last_error or (f"{len(mfail)} sent email(s) were not mirrored into the Gmail store: {mfail[0]['error']}" if mfail else None) or (f"{len(failed)} event(s) could not be delivered to the engine: {failed[0]['error']}" if failed else None)
        return {"running": self.running, "interval_seconds": self.interval, "passes": self.passes, "last_pass_at": self.last_pass_at,
                "last_error": err, "undeliverable_events": failed,
                "outbound_mirror": {"installed": mirror is not None, "mirrored": mirror.mirrored if mirror else 0, "failures": mfail}}


async def build_registry(endpoints: Mapping[str, Any] | None, gmail: GmailRuntime | None) -> Any:
    """``SpecialistRegistry`` of what this amberd depends on, manifests from the frozen contract (health only: amberd does not
    route through it). Probes: an outbound endpoint is live when its pinned session is up and its breaker closed, ready when it
    has had no failure; ``mcp-gmail`` is live while the sync loop runs and ready while it has no error."""
    from amber_connectors_sdk.registry import (
        CAPABILITY_CATALOG, InteropError, SpecialistManifest, SpecialistRegistry, SpecialistTool,
    )
    from amber_connectors_sdk.tools import contract_input_schema, contract_output_schema

    registry = SpecialistRegistry()

    async def refuse(tool: str, args: dict[str, Any], trace: Any) -> dict[str, Any]:
        raise InteropError("SPECIALIST_ERROR", "amberd registers specialists for health only; it does not route through the registry")

    def manifest(server: str) -> SpecialistManifest:
        tools = tuple(SpecialistTool(c.tool, contract_input_schema(server, c.tool), contract_output_schema(server, c.tool),
                                     c.side_effect, c.idempotency, c.reconcile_tool)
                      for (srv, _), c in sorted(CAPABILITY_CATALOG.items()) if srv == server)
        return SpecialistManifest(server, "1", tools)

    def probe(fn: Any) -> Any:
        async def p() -> bool:
            return bool(fn())
        return p

    wanted: list[tuple[str, Any, Any]] = [(n, probe(lambda ep=ep: ep.pinned and not ep.breaker_open), probe(lambda ep=ep: ep.healthy))
                                         for n, ep in (endpoints or {}).items()]
    if gmail is not None:
        wanted.append(("mcp-gmail", probe(lambda: gmail.running), probe(lambda: gmail.state()["last_error"] is None)))
    for name, live, ready in wanted:
        try:
            await registry.register(manifest(name), refuse, liveness=live, readiness=ready)
        except Exception as e:  # noqa: BLE001 - a server the contract has no manifest for is simply not listed
            log.warning("specialist %s not registered for health: %s", name, e)
    return registry


async def serve(a: argparse.Namespace) -> None:
    cfg = Path(a.config)
    servers = load_servers_cfg(cfg / "servers.yaml")
    endpoints = endpoints_from_config(servers)

    async def pin(endpoint: McpEndpoint) -> None:
        try:
            hashes = await endpoint.pin()
            log.info("Pinned %s (%d tools)", endpoint.server, len(hashes))
            if endpoint.server == "mcp-erp" and "amend_po" not in hashes:
                log.info("mcp-erp has no PO lifecycle tools: start it with --enable-lifecycle to run the amend_po job type "
                         "(without it po.amend_approval fails closed)")
        except (ConnectorUnavailable, ContractMismatch) as exc:
            log.warning("Outbound MCP %s unavailable: %s", endpoint.server, exc)

    await asyncio.gather(*(pin(endpoint) for endpoint in endpoints.values()))
    store = HarnessStore(a.db, blob_dir=a.blob_dir)
    mail = None if "mcp-email" in endpoints else standalone_mail(a.mail_db, a.erp_db, eval_fixtures=a.eval_fixtures)
    connectors = {"email": mail if mail is not None else McpLedgeredConnector(endpoints["mcp-email"])}
    if "mcp-erp" in endpoints:
        connectors["erp"] = McpErpSubmittalConnector(endpoints["mcp-erp"])
    if "mcp-schedule" in endpoints:
        connectors["schedule"] = McpScheduleConnector(endpoints["mcp-schedule"])
    clock = FileClock(a.clock_file) if a.clock_file else None  # demo: another process advances "days" through the file
    engine = Engine(store, handlers={**BUILTIN_HANDLERS, **outbound_handlers(endpoints)}, connectors=connectors,
                    clock=clock, pricing=Pricing.load(cfg / "pricing.yaml"), retry_base_seconds=a.retry_base_seconds)
    from amberd.sandbox_faults import install_sandbox_faults

    install_sandbox_faults(engine, endpoints=endpoints)  # opt-in AMBER_SANDBOX_FAULTS (demo only); refuses real-mail config
    guarded = guard_model_endpoints(engine, endpoints)  # dispatch-layer budget refusal, keyed on the target server (#54)
    log.info("budget guard on model-using specialists: %s", sorted(guarded))
    if install_identity(engine) is not None:
        log.warning("amberd identity wired: per-actor plan authority, mandate gate at dispatch, project model budgets")
    install_gmail_mirror(engine)  # after install_identity: outermost on the email connector
    boot = await engine.start()
    log.warning("amberd up: owner=%s reclaimed=%d verified_jobs=%d", engine.owner, len(boot["reclaimed"]),
                len(boot["verified_jobs"]))
    templates = load_templates(cfg / "templates")
    if not PROCUREMENT_SERVERS <= endpoints.keys():
        templates.pop("procure_package", None)
    server = build_server(engine, templates=templates, servers_cfg=servers, endpoints=endpoints,
                          allow_eval_fixtures=a.eval_fixtures)
    stop = asyncio.Event()
    runner = asyncio.create_task(engine.run_forever(stop), name="scheduler")
    try:
        if a.transport == "stdio":
            await server.run_stdio_async()
        else:
            await _serve_http(server, a.host, a.port, engine=engine, economics_dir=a.economics_dir, endpoints=endpoints)
    finally:
        stop.set()
        await asyncio.wait([runner], timeout=5)
        await engine.close()
        await asyncio.gather(*(endpoint.close() for endpoint in endpoints.values()))
        if mail is not None:
            mail.close()


async def _serve_http(server, host: str, port: int, *, engine: Engine | None = None,
                      economics_dir: str | None = None, endpoints: Mapping[str, Any] | None = None) -> None:
    """Serve Streamable HTTP (+ the Mission Control ``/api`` read API), behind static bearer auth when AMBER_TOKEN is set.

    Opt-in wiring read from the environment (nothing configured => nothing constructed): ``AMBER_IDENTITY_DB`` (E1/E8),
    ``AMBER_GMAIL_DB`` (Gmail store, MCP tools, registry probe and background sync; see ``GmailRuntime``) and
    ``AMBER_NOTIFICATIONS_DB`` (the ``NotificationLog`` sqlite file ``/api/workspace/notifications`` reads)."""
    import uvicorn

    from amberd.auth import BearerAuth, token_from_env
    from amberd.rest import build_api, mount_api

    token = token_from_env(os.environ)
    app = server.streamable_http_app(host=host)
    from amberd.auth import identity_auth_from_env  # enterprise path: opt-in via AMBER_IDENTITY_DB (issue #35)

    id_store = vault = None
    if os.environ.get("AMBER_IDENTITY_DB"):  # E8 (#42): the workspace API shares the identity store (+ vault if keyed)
        from amberd.identity.store import IdentityStore
        from amberd.identity.vault import Keyring, Vault

        id_store = IdentityStore(os.environ["AMBER_IDENTITY_DB"])
        if os.environ.get("AMBER_VAULT_KEYS"):
            vault = Vault(id_store, Keyring.from_env(os.environ))
    if engine is not None:
        install_gmail_mirror(engine)  # idempotent (serve() already did)
    gmail = GmailRuntime(os.environ["AMBER_GMAIL_DB"], engine, os.environ) if os.environ.get("AMBER_GMAIL_DB") else None
    notifications = os.environ.get("AMBER_NOTIFICATIONS_DB") or None
    if notifications:  # create the log (and its table) so the read-only API reads an empty log, not a missing file
        from mcp_notifications.notifier import NotificationLog

        NotificationLog(notifications).close()
    registry = None
    try:
        if engine is not None:
            if endpoints or gmail is not None:
                registry = await build_registry(endpoints, gmail)
            app = mount_api(app, build_api(engine, server, economics_dir=economics_dir, identity_store=id_store, vault=vault,
                                           gmail_server=gmail.server if gmail else None, registry=registry,
                                           notifications=notifications, gmail_runtime=gmail))
        identity_app = identity_auth_from_env(app, os.environ, engine, store=id_store,
                                              quarantine_project=gmail.quarantine_project if gmail else None)
        if identity_app is not None:
            app = identity_app
            log.warning("amberd HTTP auth enabled: tenant/project identity + RBAC")
        elif token is None:
            log.warning("amberd HTTP auth disabled: AMBER_TOKEN is unset (local open mode)")
        else:
            app = BearerAuth(app, token)
            log.warning("amberd HTTP auth enabled: static bearer token required")
        if gmail is not None:
            gmail.start()
            log.warning("amberd Gmail runtime: db=%s sync every %ss%s", gmail.db, gmail.interval,
                        f" (SYNC DISABLED: {gmail.config_error})" if gmail.config_error else "")
        await uvicorn.Server(uvicorn.Config(app, host=host, port=port, log_level="warning")).serve()
    finally:
        if gmail is not None:
            await gmail.close()


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(stream=sys.stderr, level=logging.WARNING, format="%(asctime)s %(name)s %(message)s")
    p = argparse.ArgumentParser(prog="amberd")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve")
    s.add_argument("--db", default="var/harness.db")
    s.add_argument("--blob-dir", help="Blob directory shared by the configured MCP servers")
    s.add_argument("--mail-db", default="var/mail.db")
    s.add_argument("--erp-db", help="ERP db whose vendors/project_parties are the only allowed standalone mail recipients")
    s.add_argument("--eval-fixtures", action="store_true",
                   help="EVAL ONLY: admit the rfq_round fixture job type (and, without --erp-db, unguarded sandbox mail)")
    s.add_argument("--config", default="config")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8700)
    s.add_argument("--transport", choices=["http", "stdio"], default="http")
    s.add_argument("--economics-dir", default="var/economics", help="Directory of T-17 <run>/report.json files for /api/economics/report")
    s.add_argument("--retry-base-seconds", type=float, default=2.0)
    s.add_argument("--clock-file", help="DEMO/EVAL: a JSON file ({\"offset_seconds\": N} or {\"now\": iso}) that sets the engine"
                                        " clock, advanced by scripts/demo.py /demo/advance. Default: the system clock")
    a = p.parse_args(argv)
    asyncio.run(serve(a))
    return 0


if __name__ == "__main__":
    sys.exit(main())
