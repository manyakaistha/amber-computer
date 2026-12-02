"""Exp5: cancel_job compensation semantics. (A) PO draft has no compensation -> cancel still reports it voided.
(B) crash/failure between the JOB_CANCELLED tx and the compensation act -> a repeated cancel never compensates."""
import asyncio, json, sqlite3, tempfile
from pathlib import Path
from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.engine import Engine
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.store import HarnessStore

def rows(db, q):
    c = sqlite3.connect(f"file:{db}?mode=ro", uri=True); c.row_factory = sqlite3.Row
    try: return [dict(r) for r in c.execute(q)]
    finally: c.close()

class FakeErp:  # same LedgeredConnector shape as McpErpConnector (outbound.py:69-92); in-memory system of record
    name = "erp"
    def __init__(self): self.pos = {}; self.calls = []
    async def act(self, action, args, *, idempotency_key, mode):
        self.calls.append((action, mode))
        if idempotency_key not in self.pos: self.pos[idempotency_key] = {"po_number": f"PO-{len(self.pos)+1}", "status": "DRAFT"}
        r = self.pos[idempotency_key]; return {"po_number": r["po_number"], "external_ref": r["po_number"]}
    async def lookup(self, action, *, idempotency_key):
        r = self.pos.get(idempotency_key); return None if r is None else {"po_number": r["po_number"], "external_ref": r["po_number"]}

class PoLikeHandler:  # mirrors outbound.py:424-432 DraftPurchaseOrder: erp/create_po_draft, mode=DRAFT, NO compensation argument
    node_type = "po.like"; version = "0"; side_effecting = True
    async def run(self, ctx, params):
        return await ctx.side_effect("erp", "create_po_draft", {"vendor_id": "V-B", "amount_usd": 1}, mode="DRAFT")

async def A():
    d = Path(tempfile.mkdtemp(prefix="w2-exp5a-")); erp = FakeErp()
    eng = Engine(HarnessStore(d / "harness.db"), handlers={**BUILTIN_HANDLERS, "po.like": PoLikeHandler()}, connectors={"erp": erp}, retry_base_seconds=0.01)
    try:
        await eng.start(); jid, _ = await eng.create_job(goal_text="a", client_request_id="A", goal_spec={"job_type": "x"})
        await eng.submit_plan(jid, {"nodes": [{"id": "po", "type": "po.like", "params": {}}], "edges": []}); await eng.run_until_quiescent(timeout=10)
        r = await eng.cancel_job(jid, reason="audit", requested_by="h")
        return {"cancel_result": r, "ledger": rows(d / "harness.db", "select mode,status,compensation from idempotency_ledger"), "erp_state": list(erp.pos.values()), "erp_calls": erp.calls}
    finally: await eng.close()

async def B():
    d = Path(tempfile.mkdtemp(prefix="w2-exp5b-")); mail = SandboxMail(d / "mail.db")
    eng = Engine(HarnessStore(d / "harness.db"), handlers=BUILTIN_HANDLERS, connectors={"email": mail}, retry_base_seconds=0.01)
    out = {}
    try:
        await eng.start(); jid, _ = await eng.create_job(goal_text="a", client_request_id="B", goal_spec={"job_type": "x"})
        await eng.submit_plan(jid, {"nodes": [{"id": "s", "type": "email.send", "params": {"to_addrs": ["a@v.sandbox.invalid"], "subject": "S", "body_text": "B", "mode": "DRAFT"}}], "edges": []})
        await eng.run_until_quiescent(timeout=10)
        real_act = mail.act
        async def boom(*a, **k): raise RuntimeError("simulated process death between cancel tx and compensation act")
        mail.act = boom
        try: await eng.cancel_job(jid, reason="audit", requested_by="h"); out["first_cancel"] = "returned"
        except RuntimeError as e: out["first_cancel"] = f"raised {e}"
        mail.act = real_act
        out["second_cancel"] = await eng.cancel_job(jid, reason="retry", requested_by="h")
        out["ledger"] = rows(d / "harness.db", "select mode,status from idempotency_ledger")
        out["mail"] = rows(d / "mail.db", "select subject,delivered from mail_messages")
        out["events"] = rows(d / "harness.db", "select event_type,count(*) n from event_log where event_type in ('JOB_CANCELLED','SIDE_EFFECT_COMPENSATED') group by 1")
    finally: await eng.close(); mail.close()
    return out

async def main(): print(json.dumps({"A_po_draft_cancel": await A(), "B_cancel_crash_window": await B()}, indent=1, default=str))
asyncio.run(main())
