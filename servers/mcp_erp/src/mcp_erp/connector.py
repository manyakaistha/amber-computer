"""``LedgeredConnector`` adapter over the ERP store (engine-side: ``act`` then ``lookup`` on the SAME erp.db file).

``act`` maps ledger actions to store operations; ``external_ref`` is the ERP's own identifier:

    create_po_draft -> po_number      create_rfq -> rfq_id      record_quote -> quote_id
    void_po         -> po_number      update_submittal -> submittal_id

``lookup`` answers "did this key already take effect?" from the provider's own records (``purchase_orders``
``UNIQUE(idempotency_key)`` for POs, ``erp_idempotency`` for the rest), which is what the ledger calls before any
re-send of a PREPARED entry.
"""
from __future__ import annotations

from typing import Any

from amber_connectors_sdk.protocols import Mode

from mcp_erp.store import ErpStore

REF_FIELD = {"create_po_draft": "po_number", "void_po": "po_number", "create_rfq": "rfq_id", "record_quote": "quote_id",
             "update_submittal": "submittal_id"}


class ErpConnector:
    name = "erp"

    def __init__(self, store: ErpStore) -> None:
        self.store = store

    async def act(self, action: str, args: dict[str, Any], *, idempotency_key: str, mode: Mode) -> dict[str, Any]:
        s, k = self.store, idempotency_key
        if action == "create_po_draft":  # DRAFT only: ``mode`` cannot upgrade it, there is no issue operation
            out = await s.create_po_draft(idempotency_key=k, **args)
        elif action == "create_rfq":
            out = await s.create_rfq(idempotency_key=k, **args)
        elif action == "record_quote":
            out = await s.record_quote(idempotency_key=k, **args)
        elif action == "void_po":
            out = await s.void_po(idempotency_key=k, **args)
        elif action == "update_submittal":
            out = await s.update_submittal(idempotency_key=k, mode=mode, **args)
        else:
            raise ValueError(f"ErpConnector cannot perform {action!r}")
        return {**out, "external_ref": out[REF_FIELD[action]]}

    async def lookup(self, action: str, *, idempotency_key: str) -> dict[str, Any] | None:
        if action not in REF_FIELD:
            raise ValueError(f"ErpConnector cannot look up {action!r}")
        out = await self.store.lookup_by_key(action, idempotency_key)
        if out is None:
            return None
        return {**out, "external_ref": out[REF_FIELD[action]]}

    def close(self) -> None:
        self.store.close()
