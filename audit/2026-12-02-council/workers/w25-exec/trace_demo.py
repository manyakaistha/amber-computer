"""Run the unmodified demo entry point and trace its inbound MCP calls."""
import json
from pathlib import Path
import runpy
import shlex
import sys

from mcp import Client

original = Client.call_tool


def log(label, value):
    print(label, json.dumps(value, ensure_ascii=False, separators=(",", ":"), default=str), flush=True)


async def traced_call(self, name, arguments=None, *args, **kwargs):
    log("MCP request", {"tool": name, "arguments": arguments})
    response = await original(self, name, arguments, *args, **kwargs)
    log("MCP response", response.model_dump(mode="json", by_alias=True, exclude_unset=True))
    return response


def command_hook(event, detail):
    if event == "subprocess.Popen":
        _, argv, cwd, _ = detail
        log("EXEC", {"argv": shlex.join(argv), "cwd": cwd})


Client.call_tool = traced_call
sys.addaudithook(command_hook)
script = Path("scripts/demo.py").resolve()
sys.argv[0] = str(script)
runpy.run_path(str(script), run_name="__main__")
