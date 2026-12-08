#!/usr/bin/env python
"""Answer Tern's assistant through the Claude CLI (Claude Pool) for the film, without changing the app.

Tern's assistant accepts `codex` or an OpenAI-compatible router (`AMBER_ASSISTANT_PROVIDER=router`,
`AMBER_LLM_PROVIDERS=openai`, `AMBER_OPENAI_BASE_URL`). This bridge is that OpenAI-compatible endpoint:
each POST /v1/chat/completions is fulfilled by one `claude -p` call through the project's own hardened provider
(`amber_specialist_common.cli_providers.ClaudeCodeStructuredLLM`: no tools, no MCP, no settings, empty cwd,
--json-schema, never --bare). Model: Sonnet by default (Haiku allowed; Opus is refused).

Only Tern's assistant prompt is answered. Any other caller (for example the harness planner, which shares
AMBER_LLM_PROVIDERS) gets HTTP 400, so the agent keeps its deterministic offline behaviour.

    uv run --all-packages python video/claude_bridge.py --port 8791 --selftest
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ALLOWED = ("claude-sonnet-5-5", "claude-haiku-5-5", "sonnet", "haiku")
DEFAULT_MODEL = "claude-sonnet-5-5"


# Token usage of every real call the bridge answered on this take. record.py reads it for the "Models & cost" end card.
USAGE: dict = {"model": None, "calls": 0, "input_tokens": 0, "output_tokens": 0, "cache_read_tokens": 0,
               "cache_write_tokens": 0}
_USAGE_LOCK = threading.Lock()


def usage_summary() -> dict:
    """Calls, tokens and the LIST-PRICE cost imputed from config/pricing.yaml (the CLI runs on a subscription, so this is
    not a bill). cost_usd is None when no call was answered or the model is not priced."""
    with _USAGE_LOCK:
        u = dict(USAGE)
    cost = None
    if u["calls"] and u["model"]:
        try:
            from amber_specialist_common.llm import LlmUsage, Pricing
            cost = Pricing.default().cost_usd(LlmUsage(
                calls=u["calls"], input_tokens=u["input_tokens"], output_tokens=u["output_tokens"],
                cache_read_tokens=u["cache_read_tokens"], cache_write_tokens=u["cache_write_tokens"],
                models=[u["model"]]))
        except Exception:  # pricing file missing: report the tokens, not a made-up number
            cost = None
    return {**u, "cost_usd": cost, "cost_basis": "list-price imputed from config/pricing.yaml; subscription CLI, not billed"}


POOL_VARS = ("ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "CLAUDE_CONFIG_DIR")


def _llm(model: str, keep_auth: bool, pool: dict | None = None):
    """The project's hardened claude -p provider. With `keep_auth`, the Claude Pool settings (proxy URL, token,
    config dir) captured in `pool` are given to the claude child only, never to the rest of the stack."""
    from amber_specialist_common import cli_providers as cp
    pool = {k: v for k, v in (pool or {k: os.environ.get(k) for k in POOL_VARS}).items() if v}
    if keep_auth and pool:
        orig = cp._child_env
        cp._child_env = lambda extra=None: orig({**pool, **(extra or {})})
    return cp.ClaudeCodeStructuredLLM(model=model, timeout_s=80)


def tern_system_prompt() -> str:
    from amberd.assistant_providers import SYSTEM
    return SYSTEM


def make_handler(llm, model: str, log):
    system_ok = tern_system_prompt()

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, code: int, body: dict) -> None:
            data = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_POST(self):
            if not self.path.rstrip("/").endswith("/chat/completions"):
                return self._send(404, {"error": {"message": "not found"}})
            n = int(self.headers.get("Content-Length") or 0)
            try:
                req = json.loads(self.rfile.read(n))
                msgs = req["messages"]
                system = "\n".join(m["content"] for m in msgs if m.get("role") == "system")
                rest = [m for m in msgs if m.get("role") != "system"]
                schema = req["response_format"]["json_schema"]["schema"]
            except (ValueError, KeyError, TypeError) as exc:
                return self._send(400, {"error": {"message": f"bad request: {exc}"}})
            if system.strip() != system_ok.strip():
                log("refused a non-assistant request (kept offline)")
                return self._send(400, {"error": {"message": "this bridge only answers Tern's assistant"}})
            t = time.time()
            try:
                result = asyncio.run(llm.complete(system=system, messages=rest, schema=schema))
            except Exception as exc:  # LlmUnavailable / LlmRateLimited
                log(f"claude call failed after {time.time() - t:.1f}s: {type(exc).__name__}: {str(exc)[:200]}")
                return self._send(503, {"error": {"message": str(exc)[:300]}})
            u = result.usage
            with _USAGE_LOCK:
                USAGE["model"] = model
                USAGE["calls"] += 1
                for k, a in (("input_tokens", "input_tokens"), ("output_tokens", "output_tokens"),
                             ("cache_read_tokens", "cache_read_tokens"), ("cache_write_tokens", "cache_write_tokens")):
                    USAGE[k] += int(getattr(u, a, 0) or 0)
            log(f"answered with {model} in {time.time() - t:.1f}s")
            self._send(200, {"id": f"bridge-{int(t * 1000)}", "object": "chat.completion", "model": model,
                             "choices": [{"index": 0, "finish_reason": "stop",
                                          "message": {"role": "assistant", "content": json.dumps(result.data)}}],
                             "usage": {"prompt_tokens": getattr(u, "input_tokens", 0),
                                       "completion_tokens": getattr(u, "output_tokens", 0)}})
    return H


def start(port: int = 8791, model: str = DEFAULT_MODEL, keep_auth: bool = True, log=print,
          pool: dict | None = None) -> str:
    if model not in ALLOWED:
        raise SystemExit(f"model {model!r} is not allowed here (use Sonnet or Haiku, never Opus)")
    llm = _llm(model, keep_auth, pool)
    server = ThreadingHTTPServer(("127.0.0.1", port), make_handler(llm, model, log))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{port}/v1"


def selftest(model: str, keep_auth: bool, pool: dict | None = None) -> dict:
    """One tiny real call, so a take fails fast (before recording) when the Claude CLI cannot answer."""
    llm = _llm(model, keep_auth, pool)
    t = time.time()
    r = asyncio.run(llm.complete(system="Reply with JSON only.", messages=[{"role": "user", "content": "Say ok=true"}],
                                 schema={"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"],
                                         "additionalProperties": False}))
    return {"ok": r.data.get("ok") is True, "seconds": round(time.time() - t, 1), "model": model}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", type=int, default=8791)
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--no-keep-auth", action="store_true", help="strip ANTHROPIC_AUTH_TOKEN like the stock provider")
    ap.add_argument("--selftest", action="store_true")
    args = ap.parse_args()
    if args.selftest:
        print(json.dumps(selftest(args.model, not args.no_keep_auth)))
        return 0
    print(start(args.port, args.model, not args.no_keep_auth), flush=True)
    while True:
        time.sleep(3600)


if __name__ == "__main__":
    sys.exit(main())
