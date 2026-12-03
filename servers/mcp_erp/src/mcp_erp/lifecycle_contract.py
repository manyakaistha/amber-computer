"""PROPOSED additions to ``packages/amber_schemas/.../tools.schema.json`` for the E6 ``mcp-erp`` PO lifecycle tools.

``register_tool`` needs every tool in the frozen ``x-tool-registry`` (coordinator-owned), so this module carries the exact
defs + registry entries as data. ``apply(schema)`` returns a copy of a tools schema with them merged (idempotent: a
no-op once they are in the contract, after which this module can be deleted). ``install()`` makes this process see the
merged schema (tests only).

Money matches the existing contract: ``amount_usd`` is the integer-dollar ``money`` def. ``acked_amount`` is a decimal
STRING (a supplier acknowledgment may carry cents; the ERP compares it as a Decimal and never rounds).
"""
from __future__ import annotations

import copy
from typing import Any

SERVER = "mcp-erp"
_S = {"type": "string"}
_I = {"type": "integer"}
_B = {"type": "boolean"}
_MONEY = {"$ref": "#/$defs/money"}
_KEY = {"type": "string", "pattern": "^[0-9a-f]{64}$", "description": "sha256(job|node|action|args) from the ledger"}
_DATE = {"type": "string", "pattern": "^\\d{4}-\\d{2}-\\d{2}$"}
_OBJ_LIST = {"type": "array", "items": {"type": "object"}}


def _obj(required: list[str], props: dict[str, Any]) -> dict[str, Any]:
    return {"type": "object", "additionalProperties": False, "required": required, "properties": props}


DEFS: dict[str, Any] = {
    "issue_po_in": _obj(
        ["idempotency_key", "po_number", "version", "hitl_approval_id", "ordered_qty", "as_of_date"],
        {"idempotency_key": _KEY, "po_number": _S, "version": {"type": "integer", "minimum": 1}, "hitl_approval_id": _S,
         "ordered_qty": {"type": "integer", "minimum": 1}, "as_of_date": _DATE, "order_by_date": _DATE,
         "required_on_site": _DATE, "lead_time_days": {"type": "integer", "minimum": 0}}),
    "issue_po_out": _obj(["po_number", "status", "version", "amount_usd", "ordered_qty", "created"],
                         {"po_number": _S, "status": {"const": "ISSUED"}, "version": _I, "amount_usd": _MONEY,
                          "ordered_qty": _I, "created": _B}),
    "record_supplier_ack_in": _obj(
        ["idempotency_key", "po_number", "acked_version", "acked_amount", "acked_qty", "acked_delivery_date"],
        {"idempotency_key": _KEY, "po_number": _S, "acked_version": {"type": "integer", "minimum": 1}, "acked_amount": _S,
         "acked_qty": {"type": "integer", "minimum": 1}, "acked_delivery_date": _DATE, "citation": {"type": "object"}}),
    "record_supplier_ack_out": _obj(["po_number", "ack_id", "status", "discrepancies", "version", "created"],
                                    {"po_number": _S, "ack_id": _I, "status": {"enum": ["ACCEPTED", "DISCREPANT"]},
                                     "discrepancies": _OBJ_LIST, "version": _I, "created": _B}),
    "amend_po_in": _obj(["idempotency_key", "po_number", "expected_version", "reason"],
                        {"idempotency_key": _KEY, "po_number": _S, "expected_version": {"type": "integer", "minimum": 1},
                         "reason": _S, "amount_usd": _MONEY, "terms": {"type": "object"}}),
    "amend_po_out": _obj(["po_number", "version", "superseded_version", "amount_usd", "status", "approvals_invalidated", "created"],
                         {"po_number": _S, "version": _I, "superseded_version": _I, "amount_usd": _MONEY,
                          "status": {"enum": ["DRAFT", "PENDING_APPROVAL"]}, "approvals_invalidated": _B, "created": _B}),
    "record_delivery_in": _obj(["idempotency_key", "po_number", "received_qty", "received_on"],
                               {"idempotency_key": _KEY, "po_number": _S, "received_qty": {"type": "integer", "minimum": 1},
                                "received_on": _DATE, "damaged_qty": {"type": "integer", "minimum": 0}, "note": _S,
                                "citation": {"type": "object"}}),
    "record_delivery_out": _obj(
        ["po_number", "delivery_id", "version", "ordered_qty", "received_qty", "damaged_qty", "good_qty", "shortage_qty", "state",
         "delivery_status", "open_exceptions", "created"],
        {"po_number": _S, "delivery_id": _I, "version": _I, "ordered_qty": _I, "received_qty": _I, "damaged_qty": _I,
         "good_qty": _I, "shortage_qty": _I,
         "state": {"enum": ["PARTIALLY_DELIVERED", "DELIVERED", "DELIVERED_WITH_EXCEPTIONS"]},
         "delivery_status": {"enum": ["PARTIAL", "COMPLETE", "COMPLETE_WITH_EXCEPTIONS"]},
         "open_exceptions": _OBJ_LIST, "created": _B}),
    "resolve_po_exception_in": _obj(["idempotency_key", "exception_id", "resolution"],
                                    {"idempotency_key": _KEY, "exception_id": {"type": "integer", "minimum": 1}, "resolution": _S}),
    "resolve_po_exception_out": _obj(["po_number", "exception_id", "status", "state"],
                                     {"po_number": _S, "exception_id": _I, "status": {"const": "RESOLVED"}, "state": _S}),
    "get_po_in": _obj(["po_number"], {"po_number": _S}),
    # null-valued fields are omitted by the server (envelopes carry no unexpected nulls)
    "get_po_out": _obj(
        ["po_number", "status", "amount_usd", "vendor_id", "budget_code", "state", "versions", "acks", "deliveries",
         "open_exceptions"],
        {"po_number": _S, "status": {"enum": ["DRAFT", "PENDING_APPROVAL", "ISSUED", "VOID"]}, "amount_usd": _MONEY,
         "vendor_id": _S, "budget_code": _S,
         "state": {"enum": ["DRAFTED", "AMENDMENT_PENDING", "ISSUED", "ACCEPTED", "PARTIALLY_DELIVERED", "DELIVERED",
                            "DELIVERED_WITH_EXCEPTIONS", "VOID"]},
         "shortage_qty": _I, "ordered_qty": _I, "received_qty": _I, "good_qty": _I, "issued": {"type": "object"},
         "versions": _OBJ_LIST, "acks": _OBJ_LIST, "deliveries": _OBJ_LIST, "open_exceptions": _OBJ_LIST}),
}

REGISTRY: dict[str, Any] = {t: {"in": f"#/$defs/{t}_in", "out": f"#/$defs/{t}_out"}
                            for t in ("issue_po", "record_supplier_ack", "amend_po", "record_delivery", "resolve_po_exception",
                                      "get_po")}


def apply(schema: dict[str, Any]) -> dict[str, Any]:
    """A deep copy of ``schema`` with the proposed defs and registry entries merged (idempotent)."""
    s = copy.deepcopy(schema)
    s["$defs"].update({k: v for k, v in DEFS.items() if k not in s["$defs"]})
    reg = s["x-tool-registry"].setdefault(SERVER, {})
    for tool, entry in REGISTRY.items():
        reg.setdefault(tool, entry)
    return s


def install() -> Any:
    """Make ``amber_schemas.validate`` / ``amber_connectors_sdk.tools`` see the proposal in THIS process (tests only).
    Returns an ``undo()`` callable."""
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
