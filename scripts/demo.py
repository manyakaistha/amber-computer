#!/usr/bin/env python
"""One-command Amber Computer demo (blueprint section 14.1), same on Windows and POSIX.

    uv run --all-packages python scripts/demo.py [--fresh] [--finish] [--manual-rev-b] [--live] [--enable-lifecycle] [--sandbox-faults] [--ui dev|preview|none]
    make demo

Starts the nine MCP servers that exist for config/servers.yaml (doc-parser, bid-leveler, spec-compliance, schedule-risk,
email, erp, schedule, vault, vendor-intel; no mcp-notify server exists yet) and amberd against one blob directory, the
Mission Control UI (Vite), and a demo-control service (default 127.0.0.1:8710):

    GET  /demo/status          POST /demo/inject-rev-b      POST /demo/crash      POST /demo/resume
    POST /demo/arm-unknown-send?n=1   (only with --sandbox-faults) make the next n sends end in UNKNOWN_OUTCOME
    POST /demo/advance {"days": N}   advance the simulated engine clock (quote-wait deadlines, reminders, escalations)
    GET  /demo/proof?job=<id>        the judge-readable proof export for a job (JSON; markdown at /demo/proof.md?job=)

It then drives Job #1 (Alpha procurement: plan approval, RFQs, vendor replies, Rev B flips the recommendation, the award
ticket stays OPEN for the presenter; ``--finish`` approves it; ``--manual-rev-b`` stops before Rev B so the presenter
clicks "Inject Rev B") and Job #2 (chase late submittals), prints the URLs, and stays up until Ctrl+C. Teardown kills
every child process tree (amber_connectors_sdk.proc). Replay is deterministic unless ``--live`` passes AMBER_* through.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
from contextlib import ExitStack
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from amber_connectors_sdk.proc import hard_kill, kill_tree, terminate_tree  # noqa: E402
from amber_harness.clock import FileClock, advance_clock_file, iso  # noqa: E402
from amber_harness.proof_export import build_proof, render_markdown  # noqa: E402
import httpx2  # noqa: E402
from amberd import sandbox_faults  # noqa: E402
from mcp import Client  # noqa: E402
from mcp.client.streamable_http import streamable_http_client  # noqa: E402
from seed_alpha import SeedWorld, inject_rev_b, seed_job1, seed_job2  # noqa: E402
from test_wave2_procurement_e2e import receive  # noqa: E402

UI_DIR = ROOT / "apps/mission_control"


class DemoWorld(SeedWorld):
    """``SeedWorld`` that can start the sandbox mcp-erp with ``--enable-lifecycle`` (the PO issue/amend tools the
    ``amend_po`` job type needs). Off by default: the demo's tool surface is unchanged unless ``--enable-lifecycle`` is given."""

    enable_lifecycle = False
    sandbox_faults: Path | None = None  # --sandbox-faults: the JSON control file amberd's fault wrapper reads (AMBER_SANDBOX_FAULTS)

    def make_amberd(self):
        proc = super().make_amberd()
        if self.sandbox_faults is not None:
            proc.env = {**proc.env, "AMBER_SANDBOX_FAULTS": str(self.sandbox_faults)}
        return proc

    def start(self, proc):
        if self.enable_lifecycle and proc.module == "mcp_erp" and "--enable-lifecycle" not in proc.args:
            proc.args = [*proc.args, "--enable-lifecycle"]
        return super().start(proc)


def amberd_client(url: str, token: str) -> Client:
    """MCP client for amberd (which requires the bearer token) on a fresh transport."""
    http = httpx2.AsyncClient(headers={"Authorization": f"Bearer {token}"}, timeout=60)
    return Client(streamable_http_client(url, http_client=http))


def say(msg: str) -> None:
    print(msg, flush=True)


def mask(token: str) -> str:
    return token[:4] + "..." + token[-2:] if len(token) > 8 else "****"


def port_free(port: int) -> bool:
    with socket.socket() as s:
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 0)
        return s.connect_ex(("127.0.0.1", port)) != 0


def wait_port(port: int, proc: subprocess.Popen, what: str, timeout: float = 60) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"{what} exited with {proc.returncode}")
        if not port_free(port):
            return
        time.sleep(0.2)
    raise TimeoutError(f"{what} did not open port {port}")


class Demo:
    def __init__(self, world: SeedWorld, args, token: str):
        self.world, self.args, self.token = world, args, token
        self.lock = threading.Lock()
        self.phase = "starting"
        self.jobs: dict[str, str] = {}
        self.rev_b_injected = False
        self.crashes = 0
        self.amberd_url = ""

    @property
    def amberd_up(self) -> bool:
        p = self.world.amberd_proc
        return bool(p and p.proc and p.proc.poll() is None)

    def status(self) -> dict:
        faults = getattr(self.world, "sandbox_faults", None)
        return {"sandbox_faults": faults is not None,
                "armed_unknown_sends": sandbox_faults.armed(faults) if faults is not None else None,
                "phase": self.phase, "amberd": "up" if self.amberd_up else "down", "amberd_url": self.amberd_url,
                "job1": self.jobs.get("job1"), "job2": self.jobs.get("job2"), "manual_rev_b": self.args.manual_rev_b,
                "rev_b_injected": self.rev_b_injected, "crashes": self.crashes, "live_llm": self.args.live}

    # ---- actions (called from HTTP threads)
    def inject(self) -> tuple[int, dict]:
        with self.lock:
            if not self.amberd_up:
                return 409, {"error": "amberd is down; resume first"}
            if "job1" not in self.jobs:
                return 409, {"error": "job #1 is not ready yet"}
            job = self.jobs["job1"]

            async def go():
                async with amberd_client(self.amberd_url + "/mcp", self.token) as c:
                    return await receive(c, job, "V-B", "email_VB_revB.eml", rev="B")
            result = asyncio.run(go())
            self.rev_b_injected = True
            return 200, {"ok": True, "job_id": job, "result": result}

    def advance(self, body: dict) -> tuple[int, dict]:
        """Advance the simulated engine clock (amberd runs on a FileClock) by days/hours; amberd ticks within ~0.5s."""
        kw = {k: float(body[k]) for k in ("days", "hours", "minutes") if k in body}
        if not kw or any(v <= 0 for v in kw.values()):
            return 400, {"error": 'body must carry a positive "days", "hours" or "minutes"'}
        with self.lock:
            before = FileClock(self.world.clock_file).now()
            after = advance_clock_file(self.world.clock_file, **kw)
            return 200, {"ok": True, "advanced": kw, "engine_clock_before": iso(before), "engine_clock_after": iso(after)}

    def proof(self, job: str | None, markdown: bool = False) -> tuple[int, dict | str]:
        job = job or self.jobs.get("job1")
        if not job:
            return 409, {"error": "no job yet"}
        try:
            proof = build_proof(self.world.harness, job, mail_db=self.world.mail, erp_db=self.world.erp)
        except KeyError as exc:
            return 404, {"error": str(exc)}
        return 200, render_markdown(proof) if markdown else proof

    def arm_unknown(self, query: str) -> tuple[int, dict]:
        """SANDBOX-ONLY: the next n COMMIT sends are delivered by the sandbox mail server but end UNKNOWN_OUTCOME."""
        faults = getattr(self.world, "sandbox_faults", None)
        if faults is None:
            return 409, {"error": "sandbox faults are off: start the demo with --sandbox-faults"}
        try:
            n = int((parse_qs(query).get("n") or ["1"])[0])
        except ValueError:
            n = 0
        if not 1 <= n <= 100:
            return 400, {"error": "n must be an integer between 1 and 100"}
        return 200, {"ok": True, "armed_unknown_sends": sandbox_faults.arm(faults, n), "added": n}

    def crash(self) -> tuple[int, dict]:
        with self.lock:
            if not self.amberd_up:
                return 409, {"error": "amberd is already down"}
            proc = self.world.amberd_proc.proc
            pid = proc.pid
            hard_kill(pid)
            rc = proc.wait(10)
            self.crashes += 1
            return 200, {"ok": True, "killed_pid": pid, "returncode": rc}

    def resume(self) -> tuple[int, dict]:
        with self.lock:
            if self.amberd_up:
                return 409, {"error": "amberd is already up"}
            self.world.restart_amberd()
            return 200, {"ok": True, "pid": self.world.amberd_proc.proc.pid, "amberd_url": self.amberd_url}


def make_handler(demo: Demo):
    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):  # keep stdout quiet
            pass

        def _send(self, code: int, body: dict):
            data = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def _authed(self) -> bool:
            if self.headers.get("Authorization") == f"Bearer {demo.token}":
                return True
            self._send(401, {"error": "bearer token required"})
            return False

        def do_GET(self):
            path, _, query = self.path.partition("?")
            if path not in ("/demo/status", "/demo/proof", "/demo/proof.md"):
                self._send(404, {"error": "not found"})
            elif self._authed():
                if path == "/demo/status":
                    self._send(200, demo.status())
                    return
                job = (parse_qs(query).get("job") or [None])[0]
                code, body = demo.proof(job, markdown=path.endswith(".md"))
                if isinstance(body, str):
                    data = body.encode()
                    self.send_response(code)
                    self.send_header("Content-Type", "text/markdown; charset=utf-8")
                    self.send_header("Content-Length", str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                else:
                    self._send(code, body)

        def do_POST(self):
            routes = {"/demo/inject-rev-b": demo.inject, "/demo/crash": demo.crash, "/demo/resume": demo.resume}
            fn = routes.get(self.path.split("?")[0])
            if self.path.split("?")[0] == "/demo/advance":
                n = int(self.headers.get("Content-Length") or 0)
                try:
                    body = json.loads(self.rfile.read(n) or b"{}")
                except ValueError:
                    body = {}
                fn = lambda: demo.advance(body if isinstance(body, dict) else {})  # noqa: E731
            if self.path.split("?")[0] == "/demo/arm-unknown-send":
                fn = lambda: demo.arm_unknown(self.path.partition("?")[2])  # noqa: E731
            if fn is None:
                self._send(404, {"error": "not found"})
            elif self._authed():
                try:
                    code, body = fn()
                except Exception as exc:  # report to the presenter instead of dropping the connection
                    code, body = 500, {"error": f"{type(exc).__name__}: {exc}"[:300]}
                self._send(code, body)
    return H


def start_ui(args, token: str, amberd_url: str, data: Path, cleanup: ExitStack) -> None:
    node = shutil.which("node")
    if node is None:
        raise SystemExit("node is required for the Mission Control UI (or pass --ui none)")
    if not (UI_DIR / "node_modules").exists():
        npm = shutil.which("npm")
        if npm is None:
            raise SystemExit("npm is required to install Mission Control dependencies")
        say("installing Mission Control dependencies (npm ci)...")
        subprocess.run([npm, "ci"], cwd=UI_DIR, check=True)
    vite = str(UI_DIR / "node_modules/vite/bin/vite.js")
    env = {**os.environ, "VITE_AMBERD_URL": amberd_url, "VITE_DEMO_URL": f"http://127.0.0.1:{args.demo_port}",
           "VITE_AMBER_TOKEN": token}
    log = open(data / "ui.log", "ab")
    cleanup.callback(log.close)
    if args.ui == "preview":
        say("building Mission Control (vite build)...")
        subprocess.run([node, vite, "build"], cwd=UI_DIR, env=env, check=True, stdout=log, stderr=log)
    cmd = [node, vite, "preview" if args.ui == "preview" else "dev", "--host", "127.0.0.1",
           "--port", str(args.ui_port), "--strictPort"]
    proc = subprocess.Popen(cmd, cwd=UI_DIR, env=env, stdout=log, stderr=log)

    def stop():
        if proc.poll() is None:
            terminate_tree(proc)
            try:
                proc.wait(10)
            except subprocess.TimeoutExpired:
                kill_tree(proc)
    cleanup.callback(stop)
    wait_port(args.ui_port, proc, "vite")
    say(f"ui pid={proc.pid}")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dir", default=str(ROOT / "var/demo"), help="data dir (db, blobs, logs); default var/demo")
    ap.add_argument("--fresh", action="store_true", help="wipe the data dir first (required if it is not empty)")
    ap.add_argument("--token", default=os.environ.get("AMBER_TOKEN"), help="bearer token (default: $AMBER_TOKEN or random)")
    ap.add_argument("--finish", action="store_true", help="also approve the Rev B award ticket")
    ap.add_argument("--manual-rev-b", action="store_true", help="stop before Rev B; click Inject Rev B in the Demo panel")
    ap.add_argument("--live", action="store_true", help="live LLM: pass AMBER_* / provider env through (default: deterministic replay)")
    ap.add_argument("--ui", choices=("dev", "preview", "none"), default="dev", help="Vite dev server, build+preview, or no UI")
    ap.add_argument("--amberd-port", type=int, default=8700)
    ap.add_argument("--demo-port", type=int, default=8710)
    ap.add_argument("--ui-port", type=int, default=5173)
    ap.add_argument("--enable-lifecycle", action="store_true",
                    help="start the sandbox mcp-erp with --enable-lifecycle (PO issue/amend tools; needed by the amend_po job type)")
    ap.add_argument("--sandbox-faults", action="store_true",
                    help="SANDBOX ONLY: enable POST /demo/arm-unknown-send so the next outbound send(s) end UNKNOWN_OUTCOME "
                         "(mail is delivered, the answer is dropped; the reconcile ticket opens). Never combine with real mail.")
    ap.add_argument("--no-hold", action="store_true", help="tear down right after the scripted run")
    args = ap.parse_args()

    data = Path(args.dir).resolve()
    if data.exists() and any(data.iterdir()):
        if not args.fresh:
            raise SystemExit(f"{data} is not empty; pass --fresh to wipe it")
        shutil.rmtree(data)
    data.mkdir(parents=True, exist_ok=True)
    wanted = [("amberd", args.amberd_port), ("demo-control", args.demo_port)] + ([("ui", args.ui_port)] if args.ui != "none" else [])
    for name, port in wanted:
        if not port_free(port):
            raise SystemExit(f"port {port} ({name}) is already in use")

    if args.live:
        os.environ["AMBER_E2E_LIVE"] = "1"  # the specialist launcher is hermetic unless it opts in
    else:
        for key in [k for k in os.environ if k.startswith("AMBER_") or k == "ANTHROPIC_API_KEY"]:
            del os.environ[key]
    token = args.token or secrets.token_urlsafe(24)
    for sig in ("SIGTERM", "SIGBREAK"):
        if hasattr(signal, sig):
            signal.signal(getattr(signal, sig), lambda *_: (_ for _ in ()).throw(KeyboardInterrupt()))

    say(f"data dir: {data}\nmode: {'LIVE LLM' if args.live else 'deterministic replay'}   token: {mask(token)}")
    with ExitStack() as cleanup:
        try:
            world = DemoWorld(data, cleanup, token, amberd_port=args.amberd_port, economics_dir=data / "economics")
            world.enable_lifecycle = args.enable_lifecycle
            if args.sandbox_faults:
                world.sandbox_faults = data / "sandbox_faults.json"
                sandbox_faults.init_control_file(world.sandbox_faults)
                say("WARNING: --sandbox-faults is ON: POST /demo/arm-unknown-send can make sends end UNKNOWN_OUTCOME (sandbox mail only)")
            world.clock_file = data / "clock.json"  # amberd's engine clock: real time + the offset /demo/advance writes
            world.clock_file.write_text('{"offset_seconds": 0}')
            world.start_specialists()
            world.start_extra_servers()
            for name, url in sorted(world.urls.items()):
                say(f"  {name:20s} {url}")
            demo = Demo(world, args, token)
            demo.amberd_url = amberd_url = world.start_amberd().removesuffix("/mcp")
            say(f"amberd up at {amberd_url} (pid {world.amberd_proc.proc.pid})")

            server = ThreadingHTTPServer(("127.0.0.1", args.demo_port), make_handler(demo))
            server.daemon_threads = True
            threading.Thread(target=server.serve_forever, daemon=True).start()
            cleanup.callback(server.server_close)
            cleanup.callback(server.shutdown)
            if args.ui != "none":
                start_ui(args, token, amberd_url, data, cleanup)

            async def drive():
                async with amberd_client(amberd_url + "/mcp", token) as c:
                    demo.phase = "job1"
                    demo.jobs["job1"] = job1 = await seed_job1(c, world, finish=args.finish, manual_rev_b=True)
                    say(f"job #1 {job1}: plan approved, RFQs sent, vendor responses in")
                    if not args.manual_rev_b:
                        demo.phase = "rev-b"
                        await inject_rev_b(c, world, job1, finish=args.finish)
                        demo.rev_b_injected = True
                        say("job #1: Rev B landed, recommendation flipped, award ticket "
                            + ("approved" if args.finish else "OPEN for the presenter"))
                    demo.phase = "job2"
                    demo.jobs["job2"] = job2 = await seed_job2(c, world)
                    say(f"job #2 {job2}: late-submittal chase SUCCEEDED")
            asyncio.run(drive())
            demo.phase = "ready" if not args.manual_rev_b else "ready (waiting for Inject Rev B)"

            say("")
            if args.ui != "none":
                say(f"Mission Control: http://127.0.0.1:{args.ui_port}")
            say(f"amberd:          {amberd_url}   (REST {amberd_url}/api/jobs)")
            say(f"demo control:    http://127.0.0.1:{args.demo_port}/demo/status")
            say(f"token:           {mask(token)}  (bearer; AMBER_TOKEN)")
            if args.manual_rev_b:
                say("Rev B is NOT injected: click 'Inject Rev B' in Demo controls (or POST /demo/inject-rev-b).")
            if not args.no_hold:
                say("Ctrl+C to stop.")
                while True:
                    time.sleep(1)
        except KeyboardInterrupt:
            say("\nstopping...")
    free = {name: port_free(port) for name, port in wanted}
    say(f"teardown complete; ports free: {free}")
    return 0 if all(free.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
