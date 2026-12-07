"""Idempotent side-effect ledger (blueprint 4.3; protocol proven by tools/proto_idempotent_send.py).

    key = sha256(job_id | node_id | action | canonical_json(args))
    tx: INSERT ledger PREPARED + SIDE_EFFECT_PREPARED          (durable BEFORE acting)
    connector.act(args, idempotency_key=key, mode)               (provider dedupes on key)
    tx: UPDATE ledger COMMITTED + SIDE_EFFECT_COMMITTED

    on (re)run: COMMITTED -> stored response, no call
                PREPARED  -> connector.lookup(key) first; found -> COMMITTED (via reconcile); else act()
                FAILED    -> the provider permanently refused this request: raise, never re-send (#6)
                same key, different request_hash -> refuse (programming error; never re-send)

Dispatch gate (R-28): a first dispatch (no ledger row) must claim a single-use receipt minted from an APPROVED ticket
(``receipts.py``) in the SAME tx that inserts PREPARED, so an unauthorized effect leaves no ledger row and a cancel can
never interleave between authorization and PREPARED. A PREPARED row whose lookup HITS is reconciliation (it records
something already done: no receipt). A lookup MISS is a first dispatch again and re-validates the receipt this key consumed.
"""
from __future__ import annotations

import json
from typing import Any

from amber_connectors_sdk.protocols import LedgeredConnector

from amber_harness import chaos, receipts
from amber_harness.clock import iso
from amber_harness.core import EngineError
from amber_harness.events import DuplicateEvent, canonical, emit, sha256_hex


class PermanentRefusal(EngineError):
    """The provider rejected an effect and the ledger recorded it as terminal."""


class DispatchRefused(PermanentRefusal):
    """No valid single-use receipt authorizes this effect (never retried: a retry cannot make it approved)."""

    def __init__(self, connector: str, action: str, reason: str):
        super().__init__("CONFLICT", f"dispatch refused for {connector}/{action}: {reason}")


class ReceiptExpired(DispatchRefused):
    """The approval authorizing this effect is valid except that it expired before the effect was dispatched: the
    caller re-opens a re-rendered approval ticket (never a failure, never a silent skip)."""

    def __init__(self, connector: str, action: str, reason: str, *, approval_node_id: str, hitl_id: str):
        super().__init__(connector, action, reason)
        self.approval_node_id, self.hitl_id = approval_node_id, hitl_id


def idem_key(job_id: str, node_id: str, action: str, args: dict[str, Any]) -> str:
    return sha256_hex(f"{job_id}|{node_id}|{action}|{canonical(args)}")


def request_hash(connector: str, action: str, args: dict[str, Any], mode: str) -> str:
    return receipts.effect_hash(connector, action, args, mode)


def _prepare(c: Any, *, key: str, job_id: str, node_id: str, connector: str, action: str, request_hash: str,
             mode: str, compensation: dict[str, Any] | None, now: str | None = None) -> tuple[str, dict[str, Any] | None]:
    r = c.execute("SELECT status, request_hash, response_json FROM idempotency_ledger WHERE idem_key=?", (key,)).fetchone()
    if r is not None:
        if r["request_hash"] != request_hash:
            raise EngineError("INTERNAL", f"idempotency key {key[:12]} reused with a different request")
        if r["status"] in ("COMMITTED", "COMPENSATED"):
            return "COMMITTED", json.loads(r["response_json"]) if r["response_json"] else {}
        if r["status"] == "FAILED":  # terminal: the provider permanently refused this exact request (#6)
            return "FAILED", json.loads(r["response_json"]) if r["response_json"] else {}
        return "RECONCILE", None
    c.execute("INSERT INTO idempotency_ledger(idem_key,job_id,node_id,connector,action,request_hash,mode,status,compensation)"
              " VALUES (?,?,?,?,?,?,?,'PREPARED',?)",
              (key, job_id, node_id, connector, action, request_hash, mode,
               canonical(compensation) if compensation is not None else None))
    emit(c, job_id, "SIDE_EFFECT_PREPARED", node_id=node_id,
         payload={"key": key, "connector": connector, "action": action, "mode": mode}, dedupe_key=f"prepare:{key}")
    if (why := receipts.authorize(c, job_id=job_id, key=key, request_hash=request_hash, claim=True, node_id=node_id,
                                  now=now)) is not None:
        if (r := receipts.expired_receipt(c, job_id=job_id, node_id=node_id, request_hash=request_hash, now=now)) is not None:
            raise ReceiptExpired(connector, action, why, approval_node_id=r["approval_node_id"], hitl_id=r["hitl_id"])
        raise DispatchRefused(connector, action, why)  # rolls back the PREPARED row and its event: nothing was recorded
    return "NEW", None


def _revalidate(c: Any, *, key: str, job_id: str, connector: str, action: str, now: str | None = None) -> None:
    if (why := receipts.authorize(c, job_id=job_id, key=key, request_hash="", claim=False, node_id="", now=now)) is not None:
        raise DispatchRefused(connector, action, why)


def _revalidate_recovered(c: Any, *, key: str, job_id: str, node_id: str, connector: str, action: str,
                          request_hash: str, now: str | None = None) -> None:
    """Lookup MISS on a PREPARED row = first dispatch again: the receipt it consumed must not have expired meanwhile.
    An expired one re-opens a re-rendered approval (``ReceiptExpired``), exactly as an expired unclaimed receipt does."""
    why, expired = receipts.reauthorize(c, job_id=job_id, key=key, node_id=node_id, request_hash=request_hash, now=now)
    if why is None:
        return
    if expired is not None:
        raise ReceiptExpired(connector, action, why, approval_node_id=expired["approval_node_id"], hitl_id=expired["hitl_id"])
    raise DispatchRefused(connector, action, why)


def _fail(c: Any, *, key: str, error: dict[str, Any]) -> None:
    """Permanent (non-retryable) refusal: terminal FAILED row, so a re-run never re-sends (#6)."""
    c.execute("UPDATE idempotency_ledger SET status='FAILED', response_json=? WHERE idem_key=? AND status='PREPARED'",
              (canonical({"error": error}), key))


def _commit(c: Any, *, key: str, job_id: str, node_id: str, response: dict[str, Any], via: str) -> None:
    c.execute("UPDATE idempotency_ledger SET status='COMMITTED', external_ref=?, response_json=?,"
              " committed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE idem_key=? AND status='PREPARED'",
              (response.get("external_ref"), canonical(response), key))
    try:
        emit(c, job_id, "SIDE_EFFECT_COMMITTED", node_id=node_id,
             payload={"key": key, "external_ref": response.get("external_ref"), "via": via}, dedupe_key=f"commit:{key}")
    except DuplicateEvent:
        pass


async def side_effect(engine: Any, *, job_id: str, node_id: str, connector: str, action: str, args: dict[str, Any],
                      mode: str = "COMMIT", compensation: dict[str, Any] | None = None,
                      parent_span_id: str | None = None) -> dict[str, Any]:
    if mode not in ("DRAFT", "COMMIT"):
        raise EngineError("INVALID_INPUT", f"mode must be DRAFT or COMMIT, got {mode}")
    conn: LedgeredConnector = engine.connectors.get(connector)
    if conn is None:
        raise EngineError("UPSTREAM_ERROR", f"no connector named {connector!r}")
    key = idem_key(job_id, node_id, action, args)
    rhash = request_hash(connector, action, args, mode)
    state, stored = await engine.store.tx(lambda c: _prepare(
        c, key=key, job_id=job_id, node_id=node_id, connector=connector, action=action, request_hash=rhash,
        mode=mode, compensation=compensation, now=iso(engine.clock.now())))
    if state == "COMMITTED":
        return dict(stored or {})
    if state == "FAILED":
        err = (stored or {}).get("error", {})
        raise PermanentRefusal(err.get("code", "UPSTREAM_ERROR"),
                               f"{connector}/{action} was refused earlier: {err.get('message', '')}")
    async with engine.spans.span(job_id, "CONNECTOR", f"{connector}/{action}", node_id=node_id,
                                 parent_span_id=parent_span_id, attrs={"idem_key": key, "mode": mode}) as sp:
        if state == "RECONCILE":
            found = await conn.lookup(action, idempotency_key=key)
            if found is not None:
                sp.attrs["via"] = "reconcile"
                await engine.store.tx(lambda c: _commit(c, key=key, job_id=job_id, node_id=node_id, response=found,
                                                       via="reconcile"))
                return found
            # lookup miss: nothing was delivered, so this is a first dispatch and must still be authorized, expiry included
            await engine.store.tx(lambda c: _revalidate_recovered(
                c, key=key, job_id=job_id, node_id=node_id, connector=connector, action=action, request_hash=rhash,
                now=iso(engine.clock.now())))
        chaos.maybe_kill("after_prepare", node_id)
        # Cancel vs dispatch (#31 item 3): the dispatch is registered in flight BEFORE the last receipt look and stays so
        # until the ledger row is COMMITTED/FAILED. engine.cancel_job waits for in-flight dispatches of its job (and new
        # ones are refused once a cancel is pending), so a cancel can never land between the final revalidation and
        # connector.act: the effect either never starts (cancel first) or finishes consistently before the cancel commits.
        async with engine.dispatching(job_id, connector, action):
            await engine.store.tx(lambda c: _revalidate(c, key=key, job_id=job_id, connector=connector, action=action,
                                                        now=iso(engine.clock.now())))
            try:
                resp = await conn.act(action, args, idempotency_key=key, mode=mode)
            except EngineError as e:
                if e.retryable:
                    raise  # PREPARED stays: the retry reconciles with the SAME key
                await engine.store.tx(lambda c: _fail(c, key=key, error={"code": e.code, "message": e.message}))
                raise PermanentRefusal(e.code, e.message) from e
            chaos.maybe_kill("after_send", node_id)
            sp.attrs["via"] = "act"
            await engine.store.tx(lambda c: _commit(c, key=key, job_id=job_id, node_id=node_id, response=resp, via="act"))
            return resp
