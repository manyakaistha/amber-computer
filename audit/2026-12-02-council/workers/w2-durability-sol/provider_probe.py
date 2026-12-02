"""Exercise real vault MCP and the seeded ERP provider in isolated stores."""
import asyncio
import tempfile
from pathlib import Path

import uvicorn

from amber_connectors_sdk.tools import ToolFailure
from amber_harness.engine import Engine
from amber_harness.mcp_pool import McpEndpoint
from amber_harness.outbound import McpCall
from amber_harness.store import HarnessStore
from mcp_erp.seed import seed_database
from mcp_erp.store import ErpStore
from mcp_vault.server import build_server
from mcp_vault.store import VaultStore


async def vault_probe(root):
    vault = VaultStore(root / "vault.db", blob_dir=root / "blobs")
    endpoint = McpEndpoint("mcp-vault", "http://127.0.0.1:19073/mcp", timeout_s=4)
    handler = McpCall({endpoint.server: endpoint})
    engine = Engine(HarnessStore(root / "harness.db"), handlers={handler.node_type: handler})
    host = uvicorn.Server(uvicorn.Config(build_server(vault).streamable_http_app(), host="127.0.0.1",
                                        port=19073, access_log=False, timeout_graceful_shutdown=3))
    task = asyncio.create_task(host.serve())
    try:
        for _ in range(100):
            if host.started:
                break
            await asyncio.sleep(0.02)
        assert host.started
        for index in range(2):
            jid, _ = await engine.create_job(goal_text="vault probe", client_request_id=f"vault-{index}", goal_spec={})
            await engine.submit_plan(jid, {"nodes": [{"id": "put", "type": handler.node_type, "params": {
                "server": endpoint.server, "tool": "vault_put", "args": {
                    "content_b64": "cHJvYmU=", "mime_type": "text/plain", "logical_name": "vault-probe"}}}]})
            await engine.run_until_quiescent()
            assert (await engine.job_state(jid))["status"] == "SUCCEEDED"
        ver = await vault.versions("vault-probe")
        ledger, spans, side_events = await engine.store.read(lambda c: tuple(c.execute(f"SELECT COUNT(*) FROM {table}{where}").fetchone()[0]
            for table, where in (("idempotency_ledger", ""), ("telemetry_spans", " WHERE span_kind='MCP_CALL'"),
                                 ("event_log", " WHERE event_type LIKE 'SIDE_EFFECT_%'"))))
        print("vault: jobs succeeded=2 index revisions=", len(ver["versions"]),
              "ledger=", ledger, "MCP_CALL spans=", spans, "SIDE_EFFECT events=", side_events)
        assert (len(ver["versions"]), ledger, spans, side_events) == (1, 0, 2, 0)
    finally:
        await endpoint.close()
        await engine.close()
        host.should_exit = True
        await asyncio.wait_for(task, timeout=6)
        vault.close()


async def quote_probe(root):
    path = root / "erp.db"
    seed_database(path)
    erp = ErpStore(path, blob_dir=root / "blobs")
    try:
        ids = []
        for key in ("1", "2"):
            request = {"idempotency_key": key * 64, "erp_item_id": "EQ-26-2300-002", "vendor_ids": ["V-B"],
                       "bid_due_at": "2026-12-03T09:00:00Z"}
            effect = await erp.create_rfq(**request)
            assert (await erp.create_rfq(**request)) == {**effect, "created": False}
            assert (await erp.lookup_by_key("create_rfq", key * 64))["rfq_id"] == effect["rfq_id"]
            ids.append(effect["rfq_id"])
        aid, _ = erp.blobs.put_bytes(b"synthetic quote")
        first = await erp.record_quote(idempotency_key="3" * 64, rfq_id=ids[0], vendor_id="V-B", rev="A", artifact_id=aid)
        try:
            await erp.record_quote(idempotency_key="4" * 64, rfq_id=ids[1], vendor_id="V-B", rev="A", artifact_id=aid)
        except ToolFailure as exc:
            print("quote: distinct RFQs=", ids, "first quote=", first["quote_id"], "second error=", str(exc))
            assert exc.code == "CONFLICT" and "quotes.quote_id" in str(exc)
        else:
            raise AssertionError("quote unexpectedly accepted for second RFQ")
        assert await erp.lookup_by_key("record_quote", "4" * 64) is None
    finally:
        erp.close()


async def main():
    with tempfile.TemporaryDirectory(prefix="w2-provider-") as temp:
        root = Path(temp)
        await vault_probe(root)
        await quote_probe(root)


if __name__ == "__main__":
    asyncio.run(main())
