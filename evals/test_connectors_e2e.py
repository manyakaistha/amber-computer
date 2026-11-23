"""Wave 2 / brief 3 e2e: a REAL ``mcp.Client`` over Streamable HTTP against a SUBPROCESS of each connector server.

For each of the six servers (mcp-erp, mcp-email, mcp-vault, mcp-schedule, mcp-schedule-risk, mcp-vendor-intel):
  * ephemeral free port (never the fixed 87xx ports), every DB and the blob dir under pytest ``tmp_path``;
  * advertised ``inputSchema`` / ``outputSchema`` == ``contract_input_schema`` / ``contract_output_schema``;
  * EVERY response (OK and ERROR) carries ``structuredContent`` that passes ``validate_boundary`` with
    ``unexpected_nulls == []`` and whose text block is the same JSON;
  * state lives in the DB files, so SIGKILL + restart keeps every row.
Oracle comparisons live in ``evals/test_t09_schedule_*.py`` / ``test_t08_vendors_*.py``, not here.
"""
from __future__ import annotations

import json
import os
import signal
import socket
import sqlite3
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

import pytest
from amber_connectors_sdk.tools import contract_input_schema, contract_output_schema
from amber_schemas.testing import unexpected_nulls
from amber_schemas.validate import registry, validate_boundary
from mcp import Client

ROOT = Path(__file__).resolve().parents[1]
pytestmark = [pytest.mark.e2e, pytest.mark.anyio]
KEY = [f"{i:064x}" for i in range(1, 40)]


class ServerProc:
    """One ``python -m <module> serve`` subprocess on an ephemeral port (retries if the probed port is stolen)."""

    def __init__(self, module: str, tmp: Path, args: list[str], env: dict[str, str] | None = None):
        self.module, self.tmp, self.args, self.env = module, tmp, args, env or {}
        self.proc: subprocess.Popen | None = None
        self.port = 0
        self.log = None

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.port}/mcp"

    def start(self) -> None:
        for _attempt in range(4):
            with socket.socket() as s:
                s.bind(("127.0.0.1", 0))
                self.port = s.getsockname()[1]
            self.log = open(self.tmp / f"{self.module}.log", "ab")
            self.proc = subprocess.Popen(
                [sys.executable, "-m", self.module, "serve", *self.args, "--port", str(self.port)],
                stdout=self.log, stderr=self.log, env={**os.environ, **self.env}, cwd=str(self.tmp))
            deadline = time.time() + 25
            while time.time() < deadline:
                if self.proc.poll() is not None:
                    break  # died (port stolen?) -> retry on a new port
                try:
                    socket.create_connection(("127.0.0.1", self.port), timeout=0.2).close()
                    return
                except OSError:
                    time.sleep(0.1)
            if self.proc.poll() is None:
                self.proc.kill()
            tail = (self.tmp / f"{self.module}.log").read_text()[-1500:]
            if "address already in use" not in tail.lower() and self.proc.poll() is None:
                raise TimeoutError(f"{self.module} did not come up:\n{tail}")
        raise RuntimeError(f"{self.module} failed to start:\n{(self.tmp / f'{self.module}.log').read_text()[-2000:]}")

    def kill9(self) -> None:
        assert self.proc is not None
        self.proc.send_signal(signal.SIGKILL)
        assert self.proc.wait(10) == -signal.SIGKILL

    def stop(self) -> None:
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(10)
            except subprocess.TimeoutExpired:
                self.proc.kill()
        if self.log:
            self.log.close()


async def call(c: Client, server: str, tool: str, args: dict[str, Any], *, error: str | None = None) -> dict[str, Any]:
    r = await c.call_tool(tool, args, read_timeout_seconds=30)
    sc = r.structured_content
    assert sc is not None, (tool, r.content)
    validate_boundary(server, tool, sc)
    assert unexpected_nulls(sc) == [], (tool, unexpected_nulls(sc))
    assert json.loads(r.content[0].text) == sc
    assert r.is_error == (sc["status"] == "ERROR")
    if error:
        assert sc["status"] == "ERROR" and sc["error"]["code"] == error, sc
    else:
        assert sc["status"] != "ERROR", sc
    return sc


async def assert_contract_schemas(c: Client, server: str) -> None:
    tools = {t.name: t for t in (await c.list_tools()).tools}
    assert set(tools) == set(registry()[server]), (server, sorted(tools))
    for name, t in tools.items():
        assert t.input_schema == contract_input_schema(server, name), (server, name)
        assert t.output_schema == contract_output_schema(server, name), (server, name)
        assert t.output_schema["properties"]["result"] == {"$ref": f"#/$defs/{name}_out"}


def rows(db: Path, sql: str, *a: Any) -> list[tuple]:
    c = sqlite3.connect(db)
    try:
        return c.execute(sql, a).fetchall()
    finally:
        c.close()


# =============================================================================================== mcp-erp
async def test_erp_over_http_survives_sigkill(tmp_path):
    db, blobs = tmp_path / "erp.db", tmp_path / "blobs"
    srv = ServerProc("mcp_erp", tmp_path, ["--db", str(db), "--blob-dir", str(blobs)])
    srv.start()
    po = {"idempotency_key": KEY[0], "vendor_id": "V-B", "erp_item_id": "EQ-26-2300-002", "budget_code": "26-2300-002",
          "amount_usd": 1_294_350, "terms": {"basis": "SYNTHETIC"}, "hitl_approval_id": "hitl_award_001"}
    try:
        async with Client(srv.url) as c:
            await assert_contract_schemas(c, "mcp-erp")
            v = (await call(c, "mcp-erp", "list_vendors", {"spec_section": "26 23 00"}))["result"]["vendors"]
            assert [x["vendor_id"] for x in v] == ["V-A", "V-B", "V-C", "V-D"] and all(x["rfq_email"] for x in v)
            first = (await call(c, "mcp-erp", "create_po_draft", po))["result"]
            again = (await call(c, "mcp-erp", "create_po_draft", po))["result"]
            assert first["created"] is True and again == {**first, "created": False}
            await call(c, "mcp-erp", "create_po_draft", {**po, "idempotency_key": KEY[1], "vendor_id": "V-X"}, error="NOT_FOUND")
            assert (await call(c, "mcp-erp", "get_budget", {"budget_code": "26-2300-002"}))["result"]["committed_usd"] == 0
        srv.kill9()
        srv.start()  # restart on the same files: seed must not wipe the PO
        async with Client(srv.url) as c:
            replay = (await call(c, "mcp-erp", "create_po_draft", po))["result"]
            assert replay == {**first, "created": False}
            voided = (await call(c, "mcp-erp", "void_po", {"idempotency_key": KEY[2], "po_number": first["po_number"],
                                                          "reason": "award superseded"}))["result"]
            assert voided == {"po_number": first["po_number"], "status": "VOID"}
            sub = (await call(c, "mcp-erp", "list_submittals", {"status_not_in": ["APPROVED", "APPROVED_AS_NOTED"],
                                                               "due_before": "2027-02-22"}))["result"]["submittals"]
            assert len(sub) == 9
            await call(c, "mcp-erp", "get_budget", {"budget_code": "nope"}, error="NOT_FOUND")
    finally:
        srv.stop()
    assert rows(db, "SELECT po_number, status, COUNT(*) FROM purchase_orders") == [(first["po_number"], "VOID", 1)]
