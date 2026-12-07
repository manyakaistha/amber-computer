"""R-07: what a finished job actually delivered (job status SUCCEEDED means every node finished, not that the user's
goal is closed). ``COMPLETED_WITH_HANDOFF`` = the job ended in a DRAFT that a person must still issue."""
from __future__ import annotations

import json
import sqlite3
from typing import Any


def _label(row: sqlite3.Row) -> str:
    args = json.loads(row["response_json"] or "{}")
    ref = row["external_ref"] or args.get("external_ref") or ""
    return f"{row['connector']}/{row['action']} by {row['node_id']}" + (f" ({ref})" if ref else "")


def completion(c: sqlite3.Connection, job_id: str) -> dict[str, Any]:
    """``{"outcome": COMPLETED|COMPLETED_WITH_HANDOFF|None, "met": [...], "handed_off": [...]}`` from the ledger."""
    status = c.execute("SELECT status FROM jobs WHERE job_id=?", (job_id,)).fetchone()[0]
    met: list[str] = []
    handed: list[str] = []
    for r in c.execute("SELECT connector, action, node_id, mode, external_ref, response_json FROM idempotency_ledger"
                       " WHERE job_id=? AND status='COMMITTED' ORDER BY committed_at, node_id", (job_id,)):
        (handed if r["mode"] == "DRAFT" else met).append(_label(r) if r["mode"] != "DRAFT" else _label(r) + ": draft, issue handed off")
    outcome = None
    if status == "SUCCEEDED":
        outcome = "COMPLETED_WITH_HANDOFF" if handed else "COMPLETED"
    return {"outcome": outcome, "met": met, "handed_off": handed}
