"""Live localhost MCP audit using the two unmodified user requests."""
import asyncio
import json
import os
import sys

import httpx2
from mcp import ClientSession, types
from mcp.client.streamable_http import streamable_http_client


GOALS = (
    "For Project Alpha, collect delivery confirmations for every open purchase order due in the next 30 days, flag any without a confirmed ship date, and draft a status summary for the PM.",
    "Chase every submittal more than a week late, update the log as vendors reply, and tell me which ones put the schedule at risk",
)


def log(label, value):
    print(label, json.dumps(value, ensure_ascii=False, separators=(",", ":")), flush=True)


async def call(session, name, args):
    log(f"request {name}", args)
    response = await session.call_tool(name, args)
    log(f"response {name}", response.model_dump(mode="json", by_alias=True, exclude_unset=True))
    return response.structured_content or {}


async def main(port):
    url = f"http://127.0.0.1:{port}/mcp"
    async with httpx2.AsyncClient(headers={"Authorization": f"Bearer {os.environ['AMBER_TOKEN']}"}) as http:
        async with streamable_http_client(url, http_client=http) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                cursor = None
                while True:
                    page = await session.list_tools(params=types.PaginatedRequestParams(cursor=cursor) if cursor else None)
                    for tool in page.tools:
                        log(f"tool {tool.name}", tool.input_schema)
                    cursor = page.next_cursor
                    if cursor is None:
                        break
                await call(session, "list_capabilities", {})
                for number, goal in enumerate(GOALS, 1):
                    created = await call(session, "create_procurement_job", {
                        "client_request_id": f"audit-w1-goal-{number}",
                        "goal_text": goal,
                    })
                    job_id = created.get("result", {}).get("job_id")
                    if not job_id:
                        continue
                    await call(session, "steer_job", {
                        "job_id": job_id,
                        "instruction": goal,
                        "requested_by": "audit-w1",
                    })
                    await call(session, "get_job_state", {"job_id": job_id})


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1]))
