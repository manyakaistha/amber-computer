"""Test helper: authorize effects through the REAL approval path (a ticket carrying ``proposed_diff.effects`` resolved
APPROVED, which mints the dispatch receipts) for tests that drive ``ledger.side_effect`` or hand-built plans directly."""
from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

from amber_harness import core
from amber_harness.events import emit
from amber_harness.nodes import email_effect
from amber_harness.receipts import effect_record

__all__ = ["approve_effects", "approve_one", "email_effect", "effect_record", "receipt_rows"]


async def approve_effects(eng: Any, job_id: str, effects: list[dict[str, Any]], *, key: str = "t",
                          node_id: str = "test_gate", resolved_by: str = "script:test") -> dict[str, Any]:
    ticket = core.new_ticket(job_id, node_id, 1, trigger_type="IRREVERSIBLE_ACTION", severity="HIGH",
                             title=f"Approve {key}", question="Approve these effects?",
                             options=[{"option_id": "approve", "label": "Approve", "effect": "go"}],
                             proposed_diff={"effects": effects}, key=key)
    await eng.store.tx(lambda c: emit(
        c, job_id, "HITL_OPENED", node_id=node_id, payload={"hitl_id": ticket["id"]},
        proj=[{"t": "hitl", "status": "OPEN", **ticket}]))
    return await eng.resolve_hitl(hitl_id=ticket["id"], decision_nonce=ticket["nonce"], decision="approve",
                                  option_id="approve", resolved_by=resolved_by)


async def approve_one(eng: Any, job_id: str, connector: str, action: str, args: dict[str, Any], mode: str = "COMMIT",
                      **kw: Any) -> dict[str, Any]:
    kw.setdefault("key", effect_record(connector, action, args, mode)["request_hash"][:16])
    return await approve_effects(eng, job_id, [effect_record(connector, action, args, mode)], **kw)


def receipt_rows(db: Path) -> list[tuple]:
    c = sqlite3.connect(db)
    try:
        return c.execute("SELECT status, consumed_idem_key IS NOT NULL, approver FROM dispatch_receipts"
                         " ORDER BY receipt_id").fetchall()
    finally:
        c.close()
