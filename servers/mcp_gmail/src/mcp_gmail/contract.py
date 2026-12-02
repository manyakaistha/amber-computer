"""PROPOSED additions to ``packages/amber_schemas/.../tools.schema.json`` for the ``mcp-gmail`` tools.

``register_tool`` requires every tool to exist in the frozen ``x-tool-registry``. That file is coordinator-owned, so
this module carries the exact defs + registry entry as data. ``apply(schema)`` returns a copy of a tools schema with
them merged (used by the eval to run the real ``register_tool`` path before the coordinator merges the proposal, and
by ``scripts``-style tooling to print the diff). After the proposal is merged into ``tools.schema.json`` and the models
are regenerated, ``apply`` is a no-op and this module can be deleted.
"""
from __future__ import annotations

import copy
from typing import Any

SERVER = "mcp-gmail"
_S = {"type": "string"}
_I = {"type": "integer"}
_CIDS = {"$ref": "#/$defs/cids"}


def _obj(required: list[str], props: dict[str, Any]) -> dict[str, Any]:
    return {"type": "object", "additionalProperties": False, "required": required, "properties": props}


_SUMMARY = _obj(
    ["mailbox_id", "provider_message_id", "direction", "from_addr", "subject", "received_at", "disposition", "raw_artifact_id",
     "attachment_count"],
    {"mailbox_id": _S, "provider_message_id": _S, "message_id": _S, "thread_id": _S,
     "direction": {"enum": ["INBOUND", "OUTBOUND"]}, "from_addr": _S, "subject": _S, "received_at": _S,
     "disposition": {"enum": ["CORRELATED", "QUARANTINED", "BUFFERED", "OUTBOUND", "ASSIGNED"]}, "job_id": _S, "reason": _S,
     "raw_artifact_id": {"type": "string", "pattern": "^sha256:[0-9a-f]{64}$"}, "attachment_count": _I,
     "ingested_seq": _I})

_ATT = _obj(["part_id", "filename", "artifact_id", "mime_type", "size", "extract_status"],
            {"part_id": _S, "filename": _S, "artifact_id": {"type": "string", "pattern": "^sha256:[0-9a-f]{64}$"},
             "mime_type": _S, "size": _I, "extract_status": _S, "mime_mismatch": {"type": "boolean"}})

_ALERT = _obj(["code", "detail", "created_at"], {"code": _S, "detail": _S, "created_at": _S})

_Q = _obj(["quarantine_id", "mailbox_id", "provider_message_id", "project_id", "reason", "reasons", "status", "from_addr",
           "subject", "received_at"],
          {"quarantine_id": _I, "mailbox_id": _S, "provider_message_id": _S, "project_id": _S, "reason": _S,
           "reasons": {"type": "array", "items": _S}, "candidates": {"type": "array", "items": _S},
           "status": {"enum": ["OPEN", "ASSIGNED", "DISMISSED"]}, "assigned_job_id": _S, "from_addr": _S, "subject": _S,
           "received_at": _S})

DEFS: dict[str, Any] = {
    "gmail_message_summary": _SUMMARY,
    "gmail_sync_status_in": _obj([], {"mailbox_id": _S, "project_id": _S}),
    "gmail_sync_status_out": _obj(["mailboxes"], {"mailboxes": {"type": "array", "items": _obj(
        ["mailbox_id", "mailbox_address", "project_id", "status", "scopes", "message_count", "quarantine_open", "buffered",
         "pending_events", "alerts"],
        {"mailbox_id": _S, "mailbox_address": _S, "project_id": _S, "status": {"enum": ["CONNECTED", "AUTH_EXPIRED", "SYNC_ERROR", "PAUSED"]},
         "scopes": {"type": "array", "items": _S}, "source": {"enum": ["MCP", "REST"]}, "endpoint": _S, "toolsets": {"type": "array", "items": _S}, "history_id": _S, "sync_phase": _S, "last_sync_at": _S, "last_error": _S,
         "message_count": _I, "quarantine_open": _I, "buffered": _I, "pending_events": _I,
         "alerts": {"type": "array", "items": _ALERT}})}}),
    "gmail_list_messages_in": _obj([], {"project_id": _S, "mailbox_id": _S, "job_id": _S, "thread_id": _S,
                                         "disposition": {"enum": ["CORRELATED", "QUARANTINED", "BUFFERED", "OUTBOUND", "ASSIGNED"]},
                                         "since_cursor": _S, "limit": _I}),
    "gmail_list_messages_out": _obj(["messages", "next_cursor"], {"messages": {"type": "array", "items": {"$ref": "#/$defs/gmail_message_summary"}},
                                                                   "next_cursor": {"type": ["string", "null"]}}),
    "gmail_get_message_in": _obj(["mailbox_id", "provider_message_id"],
                                 {"mailbox_id": _S, "provider_message_id": _S,
                                  "span": _obj(["char_start", "char_end"], {"char_start": {"type": "integer", "minimum": 0},
                                                                            "char_end": {"type": "integer", "minimum": 0}})}),
    "gmail_get_message_out": _obj(["message", "body", "attachments", "citation_ids"], {
        "message": {"$ref": "#/$defs/gmail_message_summary"}, "to_addrs": {"type": "array", "items": _S},
        "in_reply_to": _S, "references": {"type": "array", "items": _S},
        "body": _obj(["trust", "text", "source", "length"], {"trust": {"const": "UNTRUSTED_EXTERNAL"}, "text": _S, "source": _S, "length": _I}),
        "attachments": {"type": "array", "items": _ATT}, "citation_ids": _CIDS}),
    "gmail_list_quarantine_in": _obj([], {"project_id": _S, "status": {"enum": ["OPEN", "ASSIGNED", "DISMISSED"]}, "limit": _I}),
    "gmail_list_quarantine_out": _obj(["items"], {"items": {"type": "array", "items": _Q}}),
    "gmail_assign_quarantine_in": _obj(["quarantine_id", "action", "reviewer"],
                                       {"quarantine_id": _I, "action": {"enum": ["ASSIGN", "DISMISS"]}, "job_id": _S, "reviewer": _S}),
    "gmail_assign_quarantine_out": _obj(["quarantine_id", "status"], {"quarantine_id": _I, "status": {"enum": ["ASSIGNED", "DISMISSED"]}, "job_id": _S}),
    "gmail_project_history_in": _obj(["project_id"], {"project_id": _S, "job_id": _S, "since_cursor": _S, "limit": _I}),
    "gmail_project_history_out": _obj(["project_id", "messages", "quarantined_open", "next_cursor"], {
        "project_id": _S, "messages": {"type": "array", "items": _obj(["summary", "untrusted_excerpt"], {
            "summary": {"$ref": "#/$defs/gmail_message_summary"}, "untrusted_excerpt": _S})},
        "quarantined_open": _I, "next_cursor": {"type": ["string", "null"]}}),
}

REGISTRY: dict[str, Any] = {t: {"in": f"#/$defs/{t}_in", "out": f"#/$defs/{t}_out"} for t in
                            ("gmail_sync_status", "gmail_list_messages", "gmail_get_message", "gmail_list_quarantine",
                             "gmail_assign_quarantine", "gmail_project_history")}


def apply(schema: dict[str, Any]) -> dict[str, Any]:
    """A deep copy of ``schema`` with the proposed defs and registry entry merged (idempotent)."""
    s = copy.deepcopy(schema)
    s["$defs"].update({k: v for k, v in DEFS.items() if k not in s["$defs"]})
    s["x-tool-registry"].setdefault(SERVER, REGISTRY)
    return s


def install() -> Any:
    """Make ``amber_schemas.validate`` / ``amber_connectors_sdk.tools`` see the proposal in THIS process (tests only).
    Returns an ``undo()`` callable that restores the frozen schema view."""
    from amber_connectors_sdk import tools as sdk_tools
    from amber_schemas import validate

    orig = validate.tools_schema
    orig_sdk = getattr(sdk_tools, "tools_schema", None)
    patched = apply(orig())

    def _clear() -> None:
        for fn in (validate._def_validator, sdk_tools.contract_input_schema, sdk_tools.contract_output_schema,
                   sdk_tools.typed_envelope_model):
            fn.cache_clear()

    def undo() -> None:
        validate.tools_schema = orig  # type: ignore[assignment]
        if orig_sdk is not None:
            sdk_tools.tools_schema = orig_sdk  # type: ignore[attr-defined]
        _clear()

    validate.tools_schema = lambda: patched  # type: ignore[assignment]
    if orig_sdk is not None:
        sdk_tools.tools_schema = validate.tools_schema  # type: ignore[attr-defined]
    _clear()
    return undo
