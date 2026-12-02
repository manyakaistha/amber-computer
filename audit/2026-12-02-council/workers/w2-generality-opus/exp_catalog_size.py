"""Measure how big a planner-facing catalog of the contract registry would be (chars, ~tokens)."""
import json
from amber_schemas.validate import registry, tool_def_names, _ref_closure

full, compact = {}, {}
for server, tools in registry().items():
    if server == "amber-computer":
        continue
    for tool in tools:
        tin, tout = tool_def_names(server, tool)
        closure = _ref_closure(tin)
        full[f"{server}.{tool}"] = {"in": closure}
        props = closure[tin].get("properties", {})
        compact[f"{server}.{tool}"] = {"req": closure[tin].get("required", []), "args": sorted(props)}
for name, obj in (("full_in_schemas", full), ("compact_arg_names", compact)):
    s = json.dumps(obj, separators=(",", ":"))
    print(f"{name}: ops={len(obj)} chars={len(s)} approx_tokens={len(s)//4}")
for k in ("mcp-schedule.get_schedule", "mcp-schedule.need_date", "mcp-erp.update_submittal", "mcp-erp.list_submittals",
          "mcp-schedule-risk.impact_on_successors", "mcp-email.list_inbound", "mcp-schedule.propose_update"):
    print(k, json.dumps(compact[k]))
