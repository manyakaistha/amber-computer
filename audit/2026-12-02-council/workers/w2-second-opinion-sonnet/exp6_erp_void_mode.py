"""Exp6: engine.cancel_job calls connector.act(comp.action, ..., mode='COMMIT') (engine.py:145-147). Does the REAL McpErpConnector accept void_po in COMMIT mode?"""
import asyncio
from amber_harness.outbound import McpErpConnector
class Ep:
    server = "mcp-erp"
    async def call(self, tool, args, **k): raise AssertionError("endpoint must not be reached")
async def main():
    c = McpErpConnector(Ep())
    for action, mode in [("void_po", "COMMIT"), ("void_po", "DRAFT"), ("update_submittal", "DRAFT"), ("update_submittal", "COMMIT")]:
        try:
            await c.act(action, {}, idempotency_key="k", mode=mode); print(action, mode, "-> passed the guard (reached endpoint)")
        except AssertionError: print(action, mode, "-> passed the guard (reached endpoint)")
        except Exception as e: print(action, mode, "-> REFUSED:", type(e).__name__, e)
asyncio.run(main())
