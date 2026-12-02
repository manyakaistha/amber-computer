"""Dispatch receipts (R-28): the only thing that lets an external effect reach a connector.

    approve (APPROVED ticket, never EDITED)  ->  mint one receipt per ``proposed_diff.effects[*]``
    ledger.side_effect, first dispatch         ->  claim a receipt in the SAME tx that inserts PREPARED
    PREPARED re-run, lookup hit                ->  reconciliation: records what already happened, no receipt
    PREPARED re-run, lookup miss               ->  re-validate the receipt this key already consumed

A receipt is bound to ``request_hash`` (= the ledger hash of connector/action/args/mode, i.e. the exact packet
the approver saw), the approver, the evidence revision (digest of the approval node's recorded reads) and an
expiry (R-60). It is valid only while its ticket is still APPROVED and the job is not CANCELLED. A claimed
receipt carries ``consumed_idem_key`` (UNIQUE), so one effect can never consume two receipts nor one receipt two effects.
"""
from __future__ import annotations

import sqlite3
from typing import Any

from amber_harness.events import NOW_SQL, canonical, sha256_hex

RECEIPT_TTL_HOURS = 24


def effect_hash(connector: str, action: str, args: dict[str, Any], mode: str) -> str:
    """The ledger ``request_hash``: also the hash of a packet effect."""
    return sha256_hex(canonical({"connector": connector, "action": action, "args": args, "mode": mode}))


def effect_record(connector: str, action: str, args: dict[str, Any], mode: str, **display: Any) -> dict[str, Any]:
    """One canonical gated effect as shown to (and bound by) the approver."""
    return {"connector": connector, "action": action, "mode": mode, "args": args,
            "request_hash": effect_hash(connector, action, args, mode), **display}


def packet_hash(effects: list[dict[str, Any]]) -> str:
    return sha256_hex(canonical(effects))


def evidence_revision(c: sqlite3.Connection, job_id: str, node_id: str) -> str:
    """Digest of what the approval node had read when the approver decided (graph-derived evidence versions)."""
    reads = [list(r) for r in c.execute(
        "SELECT read_kind, read_key, version_ref FROM node_reads WHERE job_id=? AND node_id=? ORDER BY 1,2,3",
        (job_id, node_id))]
    return sha256_hex(canonical(reads))


def mint(c: sqlite3.Connection, *, hitl_id: str, job_id: str, node_id: str, proposed_diff: Any, approver: str) -> list[str]:
    """Mint one receipt per effect of an APPROVED ticket. Callers never mint for EDITED/REJECTED (R-59)."""
    effects = proposed_diff.get("effects") if isinstance(proposed_diff, dict) else None
    if not effects:
        return []
    pkt, rev = packet_hash(effects), evidence_revision(c, job_id, node_id)
    minted: list[str] = []
    for e in effects:
        h = effect_hash(e["connector"], e["action"], e["args"], e["mode"])
        if h in minted:
            continue
        c.execute(
            "INSERT INTO dispatch_receipts(receipt_id,job_id,hitl_id,approval_node_id,request_hash,packet_hash,"
            "evidence_revision,approver,expires_at) VALUES (?,?,?,?,?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now',?))",
            (f"rcpt_{sha256_hex(hitl_id + h)[:24]}", job_id, hitl_id, node_id, h, pkt, rev, approver,
             f"+{RECEIPT_TTL_HOURS} hours"))
        minted.append(h)
    return minted


def _valid(c: sqlite3.Connection, r: sqlite3.Row, *, check_expiry: bool) -> str | None:
    """None when the receipt still authorizes, else the reason it does not."""
    t = c.execute("SELECT status FROM hitl_requests WHERE hitl_id=?", (r["hitl_id"],)).fetchone()
    if t is None or t["status"] != "APPROVED":
        return f"approval {r['hitl_id']} is {t['status'] if t else 'missing'}, not APPROVED"
    if evidence_revision(c, r["job_id"], r["approval_node_id"]) != r["evidence_revision"]:
        return f"evidence changed since {r['hitl_id']} was approved"
    if check_expiry and c.execute(f"SELECT ? <= {NOW_SQL}", (r["expires_at"],)).fetchone()[0]:
        return f"approval {r['hitl_id']} expired at {r['expires_at']}"
    return None


def authorize(c: sqlite3.Connection, *, job_id: str, key: str, request_hash: str, claim: bool) -> str | None:
    """Gate one dispatch inside the caller's transaction. ``claim=True`` consumes an ACTIVE receipt for
    ``request_hash`` (call it AFTER the PREPARED row exists: the receipt references the ledger key);
    ``claim=False`` re-validates the receipt this key consumed earlier. Returns None when authorized, else the reason."""
    if c.execute("SELECT status FROM jobs WHERE job_id=?", (job_id,)).fetchone()["status"] == "CANCELLED":
        return "job is CANCELLED"
    if not claim:
        r = c.execute("SELECT * FROM dispatch_receipts WHERE consumed_idem_key=?", (key,)).fetchone()
        return "no receipt was consumed for this effect" if r is None else _valid(c, r, check_expiry=False)
    reason = "no approved ticket carries this exact effect (no receipt)"
    for r in c.execute("SELECT * FROM dispatch_receipts WHERE job_id=? AND request_hash=? AND status='ACTIVE'"
                       " ORDER BY minted_at DESC, receipt_id", (job_id, request_hash)).fetchall():
        reason = _valid(c, r, check_expiry=True) or ""
        if not reason:
            c.execute("UPDATE dispatch_receipts SET status='CONSUMED', consumed_idem_key=?, consumed_at=" + NOW_SQL
                      + " WHERE receipt_id=? AND status='ACTIVE'", (key, r["receipt_id"]))
            return None
    return reason
