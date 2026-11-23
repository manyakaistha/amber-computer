"""The shared registration surface enforces E-46 (async only) and advertises the exact contracts."""
from __future__ import annotations

import pytest
from amber_connectors_sdk.tools import ToolOutcome, contract_output_schema, register_tool
from amber_schemas.validate import registry, validate_boundary
from mcp import Client
from mcp.server import MCPServer


def test_sync_handler_is_refused():
    s = MCPServer(name="x")

    def sync_tool(args):  # noqa: ANN001
        return ToolOutcome(result={})
    with pytest.raises(TypeError, match="async"):
        register_tool(s, server_name="amber-computer", tool="list_capabilities", fn=sync_tool, description="d")


def test_unknown_tool_is_refused():
    s = MCPServer(name="x")

    async def fn(args):  # noqa: ANN001
        return ToolOutcome(result={})
    with pytest.raises(Exception, match="x-tool-registry"):
        register_tool(s, server_name="amber-computer", tool="create_job", fn=fn, description="d")


def test_output_schema_for_every_registry_tool_builds():
    for server, tools in registry().items():
        for tool in tools:
            sch = contract_output_schema(server, tool)
            assert sch["properties"]["result"]["$ref"].startswith("#/$defs/")


@pytest.mark.anyio
async def test_handler_result_that_breaks_out_contract_becomes_typed_error():
    s = MCPServer(name="amber-computer")

    async def broken(args):  # noqa: ANN001
        return ToolOutcome(result={"job_templates": "not-a-list", "servers": []})
    register_tool(s, server_name="amber-computer", tool="list_capabilities", fn=broken, description="d")
    async with Client(s) as c:
        r = await c.call_tool("list_capabilities", {})
    assert r.is_error and r.structured_content["error"]["code"] == "SCHEMA_VALIDATION_FAILED"
    validate_boundary("amber-computer", "list_capabilities", r.structured_content)
