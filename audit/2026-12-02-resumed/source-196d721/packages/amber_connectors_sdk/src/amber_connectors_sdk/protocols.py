"""Connector Protocols (FROZEN shared surface for Wave 2; change only via coordinator).

The harness ledger talks to every side-effecting system through ``LedgeredConnector``:

* ``act`` performs the action carrying the ledger's ``idempotency_key``; the provider MUST dedupe
  on that key (a second call with the same key returns the original result, never a 2nd effect);
* ``lookup`` answers "did an action with this key already happen?" and is called by the ledger
  **before any re-send** of a PREPARED entry after a crash (reconcile).

Each returns a JSON-able dict that includes ``external_ref`` (Message-ID, PO number, ...).
Domain-specific methods (``send_email``, ``create_po_draft``, ...) mirror the ``*_in``/``*_out``
defs of ``tools.schema.json`` so the MCP servers in ``servers/`` are thin wrappers.
"""
from __future__ import annotations

from typing import Any, Literal, Protocol, runtime_checkable

Mode = Literal["DRAFT", "COMMIT"]


class ConnectorUnavailable(RuntimeError):
    """Transient provider failure (503/timeout). The ledger retries with the SAME key."""

    def __init__(self, message: str = "connector unavailable", retry_after_ms: int | None = None):
        super().__init__(message)
        self.retry_after_ms = retry_after_ms


@runtime_checkable
class LedgeredConnector(Protocol):
    name: str

    async def act(self, action: str, args: dict[str, Any], *, idempotency_key: str, mode: Mode) -> dict[str, Any]:
        """Perform ``action`` once per key. Returns a dict containing ``external_ref``."""
        ...

    async def lookup(self, action: str, *, idempotency_key: str) -> dict[str, Any] | None:
        """Return the stored result for ``idempotency_key`` (with ``external_ref``) or ``None``."""
        ...


@runtime_checkable
class EmailConnector(LedgeredConnector, Protocol):
    """``mcp-email``: send_email / lookup_send / list_inbound (tools.schema.json)."""

    async def send_email(self, *, idempotency_key: str, to_addrs: list[str], subject: str, body_text: str,
                         mode: Mode, thread_id: str | None = None, in_reply_to: str | None = None,
                         attachment_artifact_ids: list[str] | None = None) -> dict[str, Any]: ...

    async def lookup_send(self, *, idempotency_key: str) -> dict[str, Any]: ...
