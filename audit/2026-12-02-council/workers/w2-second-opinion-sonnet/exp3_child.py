"""Child process for exp3/exp4. argv: <dir> <scenario>. scenario in {email, specialist_slow, specialist_fast}.
Runs a one-node job on a persistent temp dir (so a parent can SIGKILL and restart it), then prints a JSON summary."""
import asyncio, json, os, sys, time
from pathlib import Path
from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.outbound import McpCall
from amber_harness.store import HarnessStore

d, scenario = Path(sys.argv[1]), sys.argv[2]

class FakeEndpoint:
    """Duck-typed stand-in for McpEndpoint (the real one has no durable writes either: see mcp_pool.py:137-158)."""
    server = "mcp-fake"; breaker_open = False
    def __init__(self, slow): self.slow = slow
    async def call(self, tool, args, *, parent_span_id=None):
        with open(d / "calls.log", "a") as f: f.write(f"call {time.time()}\n")
        if self.slow:
            (d / "in_call.marker").write_text("x")
            await asyncio.sleep(120)
        return {"status": "OK", "result": {"ok": True}, "citations": [], "warnings": []}

async def main():
    mail = SandboxMail(d / "mail.db")
    handlers = dict(BUILTIN_HANDLERS)
    if scenario.startswith("specialist"):
        mc = McpCall({"mcp-fake": FakeEndpoint(scenario == "specialist_slow")}); handlers[mc.node_type] = mc
    eng = Engine(HarnessStore(d / "harness.db"), handlers=handlers, connectors={"email": mail}, retry_base_seconds=0.05)
    boot = await eng.start()
    jid, _ = await eng.create_job(goal_text="a", client_request_id="exp3", goal_spec={"job_type": "x"})
    if scenario == "email":
        plan = {"nodes": [{"id": "send1", "type": "email.send", "params": {"to_addrs": ["a@v.sandbox.invalid"], "subject": "S", "body_text": "B"}}], "edges": []}
    else:
        plan = {"nodes": [{"id": "spec1", "type": "mcp.call", "params": {"server": "mcp-fake", "tool": "t", "args": {}}}], "edges": []}
    await eng.submit_plan(jid, plan, if_absent=True)
    await eng.run_until_quiescent(timeout=30)
    st = await eng.job_state(jid)
    print(json.dumps({"boot_reclaimed": boot["reclaimed"], "status": st["status"], "node_counts": st["node_counts"]}))
    await eng.close(); mail.close()
asyncio.run(main())
