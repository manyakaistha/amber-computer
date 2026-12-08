"""``mcp-erp`` MCP server: contract tools over :class:`ErpStore` (all through ``register_tool``).

There is deliberately no tool that issues a purchase order (``create_po_draft`` is DRAFT only; ``void_po`` is its
compensation), so an agent connected to this server cannot commit money.
"""
from __future__ import annotations

from typing import Any

from amber_connectors_sdk.tools import ToolOutcome, register_tool
from mcp.server import MCPServer
from mcp_types import ToolAnnotations

from mcp_erp.connector import ErpConnector
from mcp_erp.store import ErpStore

SERVER = "mcp-erp"
VERSION = "0.1.0"
INSTRUCTIONS = ("Sandbox ERP system of record: vendors, budget, RFQs, quotes, DRAFT purchase orders and the submittal "
                "log. Every write is idempotent on idempotency_key; POs are DRAFT only and need a hitl_approval_id.")
RO = ToolAnnotations(readOnlyHint=True, idempotentHint=True, destructiveHint=False, openWorldHint=False)
IDEMPOTENT = ToolAnnotations(readOnlyHint=False, idempotentHint=True, destructiveHint=False, openWorldHint=False)


def build_server(store: ErpStore) -> MCPServer:
    s = MCPServer(name=SERVER, version=VERSION, instructions=INSTRUCTIONS)

    connector = ErpConnector(store)

    async def list_vendors(a: dict[str, Any]) -> ToolOutcome:
        return ToolOutcome(result=await store.list_vendors(a.get("spec_section"), bool(a.get("prequalified_only", False))))

    async def get_budget(a: dict[str, Any]) -> ToolOutcome:
        return ToolOutcome(result=await store.get_budget(a["budget_code"]))

    async def create_rfq(a: dict[str, Any]) -> ToolOutcome:
        return ToolOutcome(result=await store.create_rfq(**a))

    async def record_quote(a: dict[str, Any]) -> ToolOutcome:
        return ToolOutcome(result=await store.record_quote(**a))

    async def create_po_draft(a: dict[str, Any]) -> ToolOutcome:
        return ToolOutcome(result=await store.create_po_draft(**a))

    async def void_po(a: dict[str, Any]) -> ToolOutcome:
        key = a["idempotency_key"]
        args = {name: value for name, value in a.items() if name != "idempotency_key"}
        result = await connector.act("void_po", args, idempotency_key=key, mode="DRAFT")
        return ToolOutcome(result={"po_number": result["po_number"], "status": result["status"]})

    async def lookup_effect(a: dict[str, Any]) -> ToolOutcome:
        result = await connector.lookup(a["action"], idempotency_key=a["idempotency_key"])
        if result is None:
            return ToolOutcome(result={"found": False})
        effect = {"found": True, "external_ref": result["external_ref"]}
        if a["action"] in {"create_po_draft", "void_po"}:
            effect["status"] = result["status"]
        return ToolOutcome(result=effect)

    async def list_submittals(a: dict[str, Any]) -> ToolOutcome:
        return ToolOutcome(result=await store.list_submittals(a.get("status_not_in"), a.get("due_before"),
                                                              a.get("spec_section")))

    async def list_project_parties(a: dict[str, Any]) -> ToolOutcome:
        return ToolOutcome(result=await store.list_project_parties())

    async def update_submittal(a: dict[str, Any]) -> ToolOutcome:
        return ToolOutcome(result=await store.update_submittal(**a))

    for name, fn, ann, desc in [
        ("list_vendors", list_vendors, RO, "Vendors in the ERP master, optionally filtered by prequalified spec section."),
        ("get_budget", get_budget, RO, "Budget line with committed and available dollars."),
        ("create_rfq", create_rfq, IDEMPOTENT, "Create an RFQ package inviting ERP vendors prequalified for the item. Idempotent."),
        ("record_quote", record_quote, IDEMPOTENT, "Record a vendor quote revision (artifact in the vault); supersedes an older rev."),
        ("create_po_draft", create_po_draft, IDEMPOTENT, "Create a DRAFT purchase order (never issues one). Needs hitl_approval_id."),
        ("lookup_effect", lookup_effect, RO, "Look up a recorded ERP effect by action and ledger key."),
        ("void_po", void_po, IDEMPOTENT, "Void a DRAFT purchase order (compensation for create_po_draft)."),
        ("list_submittals", list_submittals, RO, "Submittal log rows, filterable by status, due date and spec section."),
        ("list_project_parties", list_project_parties, RO, "Project directory of non-vendor parties (role, address)."),
        ("update_submittal", update_submittal, IDEMPOTENT, "Patch a submittal: DRAFT records the patch, COMMIT applies it."),
    ]:
        register_tool(s, server_name=SERVER, tool=name, fn=fn, description=desc, tool_version=VERSION, annotations=ann)
    return s
