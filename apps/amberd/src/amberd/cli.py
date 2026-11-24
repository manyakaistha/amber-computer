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
from pathlib import Path

from amber_connectors_sdk.protocols import ConnectorUnavailable
from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.outbound import (
    PROCUREMENT_SERVERS, ContractMismatch, McpEndpoint, McpErpConnector, McpLedgeredConnector, McpScheduleConnector,
    endpoints_from_config, outbound_handlers,
)
from amber_harness.store import HarnessStore
from amber_harness.telemetry import Pricing
from amber_harness.templates import load_templates

from amberd.server import build_server, load_servers_cfg

log = logging.getLogger("amberd")


async def serve(a: argparse.Namespace) -> None:
    cfg = Path(a.config)
    servers = load_servers_cfg(cfg / "servers.yaml")
    endpoints = endpoints_from_config(servers)

    async def pin(endpoint: McpEndpoint) -> None:
        try:
            hashes = await endpoint.pin()
            log.info("Pinned %s (%d tools)", endpoint.server, len(hashes))
        except (ConnectorUnavailable, ContractMismatch) as exc:
            log.warning("Outbound MCP %s unavailable: %s", endpoint.server, exc)

    await asyncio.gather(*(pin(endpoint) for endpoint in endpoints.values()))
    store = HarnessStore(a.db, blob_dir=a.blob_dir)
    mail = None if "mcp-email" in endpoints else SandboxMail(a.mail_db)
    connectors = {"email": mail if mail is not None else McpLedgeredConnector(endpoints["mcp-email"])}
    if "mcp-erp" in endpoints:
        connectors["erp"] = McpErpConnector(endpoints["mcp-erp"])
    if "mcp-schedule" in endpoints:
        connectors["schedule"] = McpScheduleConnector(endpoints["mcp-schedule"])
    engine = Engine(store, handlers={**BUILTIN_HANDLERS, **outbound_handlers(endpoints)}, connectors=connectors,
                    pricing=Pricing.load(cfg / "pricing.yaml"), retry_base_seconds=a.retry_base_seconds)
    boot = await engine.start()
    log.warning("amberd up: owner=%s reclaimed=%d verified_jobs=%d", engine.owner, len(boot["reclaimed"]),
                len(boot["verified_jobs"]))
    templates = load_templates(cfg / "templates")
    if not PROCUREMENT_SERVERS <= endpoints.keys():
        templates.pop("procure_package", None)
    server = build_server(engine, templates=templates, servers_cfg=servers, endpoints=endpoints)
    stop = asyncio.Event()
    runner = asyncio.create_task(engine.run_forever(stop), name="scheduler")
    try:
        if a.transport == "stdio":
            await server.run_stdio_async()
        else:
            await _serve_http(server, a.host, a.port, engine=engine, economics_dir=a.economics_dir)
    finally:
        stop.set()
        await asyncio.wait([runner], timeout=5)
        await engine.close()
        await asyncio.gather(*(endpoint.close() for endpoint in endpoints.values()))
        if mail is not None:
            mail.close()


async def _serve_http(server, host: str, port: int, *, engine: Engine | None = None,
                      economics_dir: str | None = None) -> None:
    """Serve Streamable HTTP (+ the Mission Control ``/api`` read API), behind static bearer auth when AMBER_TOKEN is set."""
    import uvicorn

    from amberd.auth import BearerAuth, token_from_env
    from amberd.rest import build_api, mount_api

    token = token_from_env(os.environ)
    app = server.streamable_http_app(host=host)
    if engine is not None:
        app = mount_api(app, build_api(engine, server, economics_dir=economics_dir))
    if token is None:
        log.warning("amberd HTTP auth disabled: AMBER_TOKEN is unset (local open mode)")
    else:
        app = BearerAuth(app, token)
        log.warning("amberd HTTP auth enabled: static bearer token required")
    await uvicorn.Server(uvicorn.Config(app, host=host, port=port, log_level="warning")).serve()


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(stream=sys.stderr, level=logging.WARNING, format="%(asctime)s %(name)s %(message)s")
    p = argparse.ArgumentParser(prog="amberd")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve")
    s.add_argument("--db", default="var/harness.db")
    s.add_argument("--blob-dir", help="Blob directory shared by the configured MCP servers")
    s.add_argument("--mail-db", default="var/mail.db")
    s.add_argument("--config", default="config")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8700)
    s.add_argument("--transport", choices=["http", "stdio"], default="http")
    s.add_argument("--economics-dir", default="var/economics", help="Directory of T-17 <run>/report.json files for /api/economics/report")
    s.add_argument("--retry-base-seconds", type=float, default=2.0)
    a = p.parse_args(argv)
    asyncio.run(serve(a))
    return 0


if __name__ == "__main__":
    sys.exit(main())
