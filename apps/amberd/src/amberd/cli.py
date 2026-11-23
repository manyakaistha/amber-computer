"""amberd: the one process that owns harness.db (inbound MCP server + scheduler).

    amberd serve --db var/harness.db --mail-db var/mail.db --config config --port 8700
    amberd serve --transport stdio ...      # Claude Desktop

All logging goes to stderr (E-47: stdout belongs to the stdio transport).
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import sys
from pathlib import Path

from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.store import HarnessStore
from amber_harness.telemetry import Pricing
from amber_harness.templates import load_templates

from amberd.server import build_server, load_servers_cfg

log = logging.getLogger("amberd")


async def serve(a: argparse.Namespace) -> None:
    cfg = Path(a.config)
    store = HarnessStore(a.db)
    mail = SandboxMail(a.mail_db)
    engine = Engine(store, handlers=BUILTIN_HANDLERS, connectors={"email": mail},
                    pricing=Pricing.load(cfg / "pricing.yaml"), retry_base_seconds=a.retry_base_seconds)
    boot = await engine.start()
    log.warning("amberd up: owner=%s reclaimed=%d verified_jobs=%d", engine.owner, len(boot["reclaimed"]),
                len(boot["verified_jobs"]))
    server = build_server(engine, templates=load_templates(cfg / "templates"),
                          servers_cfg=load_servers_cfg(cfg / "servers.yaml"))
    stop = asyncio.Event()
    runner = asyncio.create_task(engine.run_forever(stop), name="scheduler")
    try:
        if a.transport == "stdio":
            await server.run_stdio_async()
        else:
            await server.run_streamable_http_async(host=a.host, port=a.port)
    finally:
        stop.set()
        await asyncio.wait([runner], timeout=5)
        await engine.close()
        mail.close()


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(stream=sys.stderr, level=logging.WARNING, format="%(asctime)s %(name)s %(message)s")
    p = argparse.ArgumentParser(prog="amberd")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("serve")
    s.add_argument("--db", default="var/harness.db")
    s.add_argument("--mail-db", default="var/mail.db")
    s.add_argument("--config", default="config")
    s.add_argument("--host", default="127.0.0.1")
    s.add_argument("--port", type=int, default=8700)
    s.add_argument("--transport", choices=["http", "stdio"], default="http")
    s.add_argument("--retry-base-seconds", type=float, default=2.0)
    a = p.parse_args(argv)
    asyncio.run(serve(a))
    return 0


if __name__ == "__main__":
    sys.exit(main())
