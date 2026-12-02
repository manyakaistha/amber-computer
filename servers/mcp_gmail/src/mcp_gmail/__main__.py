"""``python -m mcp_gmail serve|sync``.

``serve``  MCP (Streamable HTTP) over the durable store. Never contacts Google.
``sync``   one pass of ``MailboxIngestor.sync_all`` using the REAL ``UrllibTransport`` (owner-gate use only; automated
           tests inject ``MockGmail``). Needs ``AMBER_GMAIL_TOKEN_KEY`` (Fernet key), ``AMBER_GMAIL_CLIENT_ID``,
           ``AMBER_GMAIL_REDIRECT_URI`` and optionally ``AMBER_GMAIL_CLIENT_SECRET`` / ``AMBER_GMAIL_CORRELATION_SECRET``.
Env fallback for the store path: ``AMBER_GMAIL_DB``. Logs go to stderr only.
"""
from __future__ import annotations

import argparse
import asyncio
import logging
import os
import sys

from mcp_gmail.oauth import OAuthConfig, OAuthFlow, TokenCipher
from mcp_gmail.server import build_server
from mcp_gmail.store import GmailStore
from mcp_gmail.sync import IngestConfig, MailboxIngestor
from mcp_gmail.transport import UrllibTransport


def _ingestor(store: GmailStore, transport: object) -> MailboxIngestor:
    cipher = TokenCipher(os.environ["AMBER_GMAIL_TOKEN_KEY"].encode())
    cfg = OAuthConfig(client_id=os.environ["AMBER_GMAIL_CLIENT_ID"], client_secret=os.environ.get("AMBER_GMAIL_CLIENT_SECRET"),
                      redirect_uri=os.environ["AMBER_GMAIL_REDIRECT_URI"])
    secret = os.environ.get("AMBER_GMAIL_CORRELATION_SECRET")
    flow = OAuthFlow(store, cfg, transport, cipher)  # type: ignore[arg-type]
    return MailboxIngestor(store, flow, transport, config=IngestConfig(correlation_secret=secret.encode() if secret else None))  # type: ignore[arg-type]


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(stream=sys.stderr, level=logging.WARNING, format="%(asctime)s %(name)s %(message)s")
    p = argparse.ArgumentParser(prog="mcp_gmail")
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("serve", "sync"):
        s = sub.add_parser(name)
        s.add_argument("--db", default=os.environ.get("AMBER_GMAIL_DB", "var/gmail.db"))
        if name == "serve":
            s.add_argument("--host", default="127.0.0.1")
            s.add_argument("--port", type=int, default=8731)
    a = p.parse_args(argv)
    store = GmailStore(a.db)
    try:
        ing = _ingestor(store, UrllibTransport())
        if a.cmd == "serve":
            asyncio.run(build_server(ing).run_streamable_http_async(host=a.host, port=a.port))
        else:
            for rep in ing.sync_all():
                logging.getLogger("mcp_gmail").warning("sync %s", rep)
    finally:
        store.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
